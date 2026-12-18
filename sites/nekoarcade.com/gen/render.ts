// 用 GeFeiSites 引擎自己的渲染函数，在本机把 pages/ 渲染成访客和搜索引擎看到的网页、sitemap.xml、llms.txt。
// test/seo-freeze.test.ts 拿它和对照表比；刷新对照表（node sites/nekoarcade.com/gen/render.ts --write）也走这里。
// 引擎代码在私有仓库 ustclhx/GeFeiSites：放在本仓库同级目录 ../GeFeiSites，或用环境变量 GEFEISITES_ENGINE 指过去。
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { marked } from 'marked';
import { pagePath, parsePage } from '../../../../gefeisites-sites/scripts/lib/layout.ts';

const repo = resolve(import.meta.dirname, '../../..');
const engineGiven = resolve(process.env.GEFEISITES_ENGINE ?? join(repo, '..', 'GeFeiSites'));
export const engineAvailable = existsSync(join(engineGiven, 'src/core/render.ts'));
// 加载钩子按模块网址前缀认引擎代码：先解析成真实路径（macOS 的 /tmp 是 /private/tmp 的别名）
export const engineDir = engineAvailable ? realpathSync(engineGiven) : engineGiven;

// undated：进站点地图却没写 content.modified / content.published 的页。本机没有引擎记的内容变动时间，这些页的 lastmod 渲染不出来
export interface Rendered { html: Map<string, string>; sitemap: string; llms: string; undated: string[] }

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
  const all = await Promise.all(files('pages', /\.md$/).map(async (f) => {
    const { meta, body } = parsePage(text(`pages/${f}`));
    return { path: pagePath(f), game_id: '', ...meta, body, html: await marked.parse(body), published_at: 0, updated_at: 0 } as { path: string; status?: string; noindex?: boolean; content?: Record<string, unknown> } & Record<string, unknown>;
  }));
  // 和引擎发布时收页面的条件一样（GeFeiSites src/core/publish.ts）：停止发布（off）的不收，草稿只收首页
  const pages = all.filter((p) => p.status !== 'off' && (p.status === 'ready' || (p.path === '/' && p.status === 'draft')));
  pages.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)); // 引擎按网址排序（快照取页面时 ORDER BY path）
  const templates = Object.fromEntries(files('theme', /\.html$/).map((f) => [f, text(`theme/${f}`)]));
  const css = text('theme/style.css');
  const js = text('theme/script.js');
  const games = existsSync(join(siteDir, 'games/games.json')) ? Object.fromEntries((JSON.parse(text('games/games.json')) as { id?: string }[]).filter((g) => g.id).map((g) => [g.id, g])) : {};
  const snap = { v: 1, builtAt: 0, site: { id: 'local', domain: 'nekoarcade.com', ...site }, templates, css, cssGzip: gzipSync(css).length, cssHash: 'local', js, jsHash: 'local', pages, games };
  const html = new Map<string, string>();
  for (const p of pages) html.set(p.path, renderPage(snap, p));
  const sitemap: string = sitemapXml(snap);
  const listed = new Set([...sitemap.matchAll(/<loc>https:\/\/nekoarcade\.com([^<]*)<\/loc>/g)].map((m) => m[1] || '/'));
  const undated = pages.filter((p) => listed.has(p.path) && !p.content?.modified && !p.content?.published).map((p) => p.path);
  return { html, sitemap, llms: llmsTxt(snap), undated };
}

// 搜索引擎从网页 <head> 和 H1 读到的东西
export interface PageSeo { title: string[]; description: string[]; robots: string[]; canonical: string[]; hreflang: string[]; h1: string[] }
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!);
// HTML 标签和属性：属性值认双引号、单引号、不带引号三种写法，属性名不分大小写
export interface Tag { name: string; attrs: Record<string, string> }
export function tagsOf(html: string, names: string[]): Tag[] {
  const out: Tag[] = [];
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/g)) {
    const name = m[1]!.toLowerCase();
    if (!names.includes(name)) continue;
    const attrs: Record<string, string> = {};
    for (const a of m[2]!.matchAll(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) attrs[a[1]!.toLowerCase()] = unescape(a[2] ?? a[3] ?? a[4] ?? '');
    out.push({ name, attrs });
  }
  return out;
}
const relHas = (t: Tag, v: string) => (t.attrs.rel ?? '').toLowerCase().split(/\s+/).includes(v);
const textOf = (s: string) => unescape(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
export function seoOf(html: string): PageSeo {
  const head = html.split('</head>')[0]!;
  const metas = tagsOf(html, ['meta']), links = tagsOf(html, ['link']);
  const named = (n: string) => metas.filter((t) => (t.attrs.name ?? '').toLowerCase() === n).map((t) => t.attrs.content ?? '');
  return {
    title: [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => textOf(m[1]!)),
    description: named('description'),
    robots: [...named('robots'), ...named('googlebot')],
    canonical: links.filter((t) => relHas(t, 'canonical')).map((t) => t.attrs.href ?? ''),
    hreflang: links.filter((t) => relHas(t, 'alternate') && t.attrs.hreflang).map((t) => `${t.attrs.hreflang} ${t.attrs.href ?? ''}`),
    h1: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => textOf(m[1]!)),
  };
}

export const fixtureDir = join(repo, 'test/fixtures/seo-freeze');
if (process.argv[1] === import.meta.filename && process.argv.includes('--write')) {
  const r = await renderSite(join(repo, 'sites/nekoarcade.com'));
  // 站点地图：每页都写了日期时本机渲染就是真实结果；有页没写日期，lastmod 要用引擎记的内容变动时间，本机算不出来，
  // 必须拿引擎给的真实 sitemap.xml（--sitemap <文件>），并且除了这些页的 lastmod 以外要和本机渲染一致
  let sitemap = r.sitemap;
  const at = process.argv.indexOf('--sitemap');
  if (at > 0) {
    sitemap = readFileSync(process.argv[at + 1]!, 'utf8');
    const loose = (x: string) => x.replace(/<url><loc>https:\/\/nekoarcade\.com([^<]*)<\/loc>(<lastmod>[^<]*<\/lastmod>)?/g, (all, p: string) => (r.undated.includes(p || '/') ? `<url><loc>https://nekoarcade.com${p}</loc>` : all));
    if (loose(sitemap) !== loose(r.sitemap)) throw new Error(`${process.argv[at + 1]} 和本机渲染的站点地图对不上（只许没写日期的页的 lastmod 不同）：确认它是推送这一版草稿后取的`);
  } else if (r.undated.length) {
    throw new Error(`这些页进站点地图却没写 content.modified，本机算不出它们的 lastmod，不能重写 sitemap.xml 对照表：${r.undated.join('、')}\n` +
      '做法：先把这一版推成引擎草稿，用引擎 MCP 的 preview（path 传 /sitemap.xml）取草稿的站点地图存成文件；或发布后下载 https://nekoarcade.com/sitemap.xml。' +
      '再运行 node sites/nekoarcade.com/gen/render.ts --write --sitemap <文件>。也可以在 gen/pinned-dates.json 给这些页写死日期。');
  }
  mkdirSync(fixtureDir, { recursive: true });
  writeFileSync(join(fixtureDir, 'pages.json'), `${JSON.stringify(Object.fromEntries([...r.html].sort(([a], [b]) => a.localeCompare(b)).map(([p, h]) => [p, seoOf(h)])), null, 2)}\n`);
  writeFileSync(join(fixtureDir, 'sitemap.xml'), sitemap);
  writeFileSync(join(fixtureDir, 'llms.txt'), r.llms);
  console.log(`已用 ${engineDir} 重写 test/fixtures/seo-freeze/（pages.json、sitemap.xml、llms.txt）`);
}
