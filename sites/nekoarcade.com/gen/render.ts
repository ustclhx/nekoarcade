// 用 GeFeiSites 引擎自己的渲染函数，在本机把 pages/ 渲染成访客和搜索引擎看到的网页、sitemap.xml、llms.txt。
// test/seo-freeze.test.ts 拿它和对照表比；刷新对照表（node sites/nekoarcade.com/gen/render.ts --write）也走这里。
// 引擎代码在私有仓库 ustclhx/GeFeiSites：放在本仓库同级目录 ../GeFeiSites，或用环境变量 GEFEISITES_ENGINE 指过去。
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { marked } from 'marked';
import { pagePath, parsePage } from '../../../../gefeisites-sites/scripts/lib/layout.ts';

const repo = resolve(import.meta.dirname, '../../..');
export const engineDir = resolve(process.env.GEFEISITES_ENGINE ?? join(repo, '..', 'GeFeiSites'));
export const engineAvailable = existsSync(join(engineDir, 'src/core/render.ts'));

export interface Rendered { html: Map<string, string>; sitemap: string; llms: string }

let engine: { renderPage: Function; sitemapXml: Function; llmsTxt: Function } | undefined;
async function loadEngine() {
  if (engine) return engine;
  const src = pathToFileURL(join(engineDir, 'src')).href;
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'cloudflare:workers') return next('data:text/javascript,export class DurableObject {}', context);
      if (specifier === 'marked' && context.parentURL?.startsWith(src)) return next(import.meta.resolve('marked'), context);
      if (context.parentURL?.startsWith(src) && /^\.{1,2}\//.test(specifier) && !/\.\w+$/.test(specifier)) {
        for (const ext of ['.ts', '.tsx', '/index.ts']) {
          const u = new URL(specifier + ext, context.parentURL);
          if (existsSync(u)) return next(u.href, context);
        }
      }
      return next(specifier, context);
    },
    load(url, context, next) {
      if (url.startsWith(src) && /\.tsx?$/.test(url)) {
        const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText;
        return { format: 'module', source, shortCircuit: true };
      }
      return next(url, context);
    },
  });
  engine = await import(pathToFileURL(join(engineDir, 'src/core/render.ts')).href);
  return engine!;
}

export async function renderSite(siteDir: string): Promise<Rendered> {
  if (!engineAvailable) throw new Error(`找不到引擎代码 ${engineDir}/src/core/render.ts：把 ustclhx/GeFeiSites 克隆到本仓库同级目录，或设 GEFEISITES_ENGINE`);
  const { renderPage, sitemapXml, llmsTxt } = await loadEngine();
  const text = (f: string) => readFileSync(join(siteDir, f), 'utf8');
  const site = JSON.parse(text('site.json'));
  const files = (dir: string, ext: RegExp) => (readdirSync(join(siteDir, dir), { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => ext.test(f)).sort();
  const pages = await Promise.all(files('pages', /\.md$/).map(async (f) => {
    const { meta, body } = parsePage(text(`pages/${f}`));
    return { path: pagePath(f), game_id: '', ...meta, body, html: await marked.parse(body), published_at: 0, updated_at: 0 };
  }));
  pages.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)); // 引擎按网址排序（快照取页面时 ORDER BY path）
  const templates = Object.fromEntries(files('theme', /\.html$/).map((f) => [f, text(`theme/${f}`)]));
  const css = text('theme/style.css');
  const js = text('theme/script.js');
  const games = existsSync(join(siteDir, 'games/games.json')) ? Object.fromEntries((JSON.parse(text('games/games.json')) as { id?: string }[]).filter((g) => g.id).map((g) => [g.id, g])) : {};
  const snap = { v: 1, builtAt: 0, site: { id: 'local', domain: 'nekoarcade.com', ...site }, templates, css, cssGzip: gzipSync(css).length, cssHash: 'local', js, jsHash: 'local', pages, games };
  const html = new Map<string, string>();
  for (const p of pages) html.set(p.path, renderPage(snap, p));
  return { html, sitemap: sitemapXml(snap), llms: llmsTxt(snap) };
}

// 搜索引擎从网页 <head> 和 H1 读到的东西
export interface PageSeo { title: string[]; description: string[]; robots: string[]; canonical: string[]; hreflang: string[]; h1: string[] }
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!);
const attr = (tag: string, k: string) => { const m = new RegExp(`\\b${k}="([^"]*)"`).exec(tag); return m ? unescape(m[1]!) : null; };
const textOf = (s: string) => unescape(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
export function seoOf(html: string): PageSeo {
  const head = html.split('</head>')[0]!;
  const tags = head.match(/<(?:link|meta)\b[^>]*>/g) ?? [];
  return {
    title: [...head.matchAll(/<title>([\s\S]*?)<\/title>/g)].map((m) => textOf(m[1]!)),
    description: tags.filter((t) => attr(t, 'name') === 'description').map((t) => attr(t, 'content')!),
    robots: tags.filter((t) => attr(t, 'name') === 'robots').map((t) => attr(t, 'content')!),
    canonical: tags.filter((t) => attr(t, 'rel') === 'canonical').map((t) => attr(t, 'href')!),
    hreflang: tags.filter((t) => attr(t, 'rel') === 'alternate' && attr(t, 'hreflang')).map((t) => `${attr(t, 'hreflang')} ${attr(t, 'href')}`),
    h1: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => textOf(m[1]!)),
  };
}

export const fixtureDir = join(repo, 'test/fixtures/seo-freeze');
if (process.argv[1] === import.meta.filename && process.argv.includes('--write')) {
  const r = await renderSite(join(repo, 'sites/nekoarcade.com'));
  mkdirSync(fixtureDir, { recursive: true });
  writeFileSync(join(fixtureDir, 'pages.json'), `${JSON.stringify(Object.fromEntries([...r.html].sort(([a], [b]) => a.localeCompare(b)).map(([p, h]) => [p, seoOf(h)])), null, 2)}\n`);
  writeFileSync(join(fixtureDir, 'sitemap.xml'), r.sitemap);
  writeFileSync(join(fixtureDir, 'llms.txt'), r.llms);
  console.log(`已用 ${engineDir} 重写 test/fixtures/seo-freeze/（pages.json、sitemap.xml、llms.txt）`);
}
