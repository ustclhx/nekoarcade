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
import { parse } from 'parse5';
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
        const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), { fileName: new URL(url).pathname, compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText;
        return { format: 'module', source, shortCircuit: true };
      }
      return next(url, context);
    },
  });
  engine = await import(pathToFileURL(join(engineDir, 'src/core/render.ts')).href);
  return engine!;
}

// contentUpdatedAt：模拟引擎快照里每页记的内容变动时间（毫秒）；本机不知道，默认 0，没写日期的页就没有 lastmod
export async function renderSite(siteDir: string, { contentUpdatedAt = 0 } = {}): Promise<Rendered> {
  if (!engineAvailable) throw new Error(`找不到引擎代码 ${engineDir}/src/core/render.ts：把 ustclhx/GeFeiSites 克隆到本仓库同级目录，或设 GEFEISITES_ENGINE`);
  const { renderPage, sitemapXml, llmsTxt } = await loadEngine();
  const text = (f: string) => readFileSync(join(siteDir, f), 'utf8');
  const site = JSON.parse(text('site.json'));
  const files = (dir: string, ext: RegExp) => (readdirSync(join(siteDir, dir), { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => ext.test(f)).sort();
  const all = await Promise.all(files('pages', /\.md$/).map(async (f) => {
    const { meta, body } = parsePage(text(`pages/${f}`));
    return { path: pagePath(f), game_id: '', ...meta, body, html: await marked.parse(body), published_at: 0, updated_at: contentUpdatedAt, content_updated_at: contentUpdatedAt } as { path: string; status?: string; noindex?: boolean; content?: Record<string, unknown> } & Record<string, unknown>;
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
// 网页按 HTML 标准解析（parse5）：注释里的不算元素，属性值里的字符引用（&#115; 之类）先解码，属性名不分大小写。
// 按不执行脚本解析，<noscript> 里的标签也算进来（宁可多查）
type Node = { nodeName: string; tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: Node[]; content?: Node; value?: string };
export interface Tag { name: string; attrs: Record<string, string>; text: string; inHead: boolean }
function walk(n: Node, inHead: boolean, out: Tag[]) {
  const head = inHead || n.tagName === 'head';
  if (n.tagName) out.push({ name: n.tagName, attrs: Object.fromEntries((n.attrs ?? []).map((a) => [a.name, a.value])), text: textIn(n), inHead: head });
  for (const c of n.childNodes ?? []) walk(c, head, out);
  if (n.content) walk(n.content, head, out);
}
const textIn = (n: Node): string => n.nodeName === '#text' ? n.value ?? '' : (n.childNodes ?? []).map(textIn).join('');
export function tagsOf(html: string, names?: string[]): Tag[] {
  const out: Tag[] = [];
  walk(parse(html, { scriptingEnabled: false }) as unknown as Node, false, out);
  return names ? out.filter((t) => names.includes(t.name)) : out;
}
const relHas = (t: Tag, v: string) => (t.attrs.rel ?? '').toLowerCase().split(/\s+/).includes(v);
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
export function seoOf(html: string): PageSeo {
  const tags = tagsOf(html);
  const metas = tags.filter((t) => t.name === 'meta'), links = tags.filter((t) => t.name === 'link');
  const named = (n: string) => metas.filter((t) => (t.attrs.name ?? '').toLowerCase() === n).map((t) => t.attrs.content ?? '');
  return {
    title: tags.filter((t) => t.name === 'title' && t.inHead).map((t) => squash(t.text)),
    description: named('description'),
    robots: [...named('robots'), ...named('googlebot')],
    canonical: links.filter((t) => relHas(t, 'canonical')).map((t) => t.attrs.href ?? ''),
    hreflang: links.filter((t) => relHas(t, 'alternate') && t.attrs.hreflang).map((t) => `${t.attrs.hreflang} ${t.attrs.href ?? ''}`),
    h1: tags.filter((t) => t.name === 'h1').map((t) => squash(t.text)),
  };
}

// 站点地图对照表：刷新（--write）和冻结检查（test/seo-freeze.test.ts）都用这一个函数判断 sitemap.xml 对不对。
// 写了日期的页（content.modified / published）lastmod 本机就能算出来，连同网址、多语言互指要和本机渲染逐字节一样；
// 没写日期的页（r.undated），lastmod 是引擎记的内容变动时间，本机算不出来，只能取引擎快照（草稿预览或线上的 sitemap.xml）给的，
// 而且必须有、必须是真实日期（YYYY-MM-DD，引擎自动日期只写到日）。
// autoDated 是对照表留档的自动日期网址名单（auto-dated.json，刷新时按引擎快照确认过的）：先比名单，
// 某页刚删掉固定日期、对照表里还是旧的固定日期时，名单对不上就报错，不会把旧日期当成引擎给的自动日期放过。不对返回原因，对返回 null
const HOW_DATES = '做法：先把这一版推成引擎草稿，用引擎 MCP 的 preview（path 传 /sitemap.xml）取草稿的站点地图存成文件；或发布后下载 https://nekoarcade.com/sitemap.xml。' +
  '再运行 node sites/nekoarcade.com/gen/render.ts --write --sitemap <文件>。也可以在 gen/pinned-dates.json 给这些页写死日期。';
const URL_RE = /<url><loc>https:\/\/nekoarcade\.com([^<]*)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?/g;
const realDay = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; };
export function sitemapProblem(r: Rendered, xml: string, autoDated: string[]): string | null {
  const undated = new Set(r.undated), listed = new Set(autoDated);
  const joined = r.undated.filter((p) => !listed.has(p)), left = autoDated.filter((p) => !undated.has(p));
  if (joined.length) return `这些页从固定日期转成了自动日期（没写 content.modified），对照表里还是旧日期，没经过引擎快照确认：${joined.join('、')}\n${HOW_DATES}`;
  if (left.length) return `这些页在对照表里记为自动日期，现在又写了固定日期：${left.join('、')}\n站点地图 lastmod 会变，可收录页先过增长官，再运行 node sites/nekoarcade.com/gen/render.ts --write 刷新对照表`;
  const auto = new Map<string, string | undefined>();
  const strip = (x: string, keep: boolean) => x.replace(URL_RE, (all, p: string, lastmod?: string) => {
    if (!undated.has(p || '/')) return all;
    if (keep) auto.set(p || '/', lastmod);
    return `<url><loc>https://nekoarcade.com${p}</loc>`;
  });
  const got = strip(xml, true), want = strip(r.sitemap, false);
  if (got !== want) {
    const x = want.split('</url>'), y = got.split('</url>');
    const i = x.findIndex((v, j) => v !== y[j]);
    return `网址、写了日期的页的 lastmod 或多语言互指和本机渲染对不上，${i < 0 ? `条数不同（${x.length - 1} → ${y.length - 1}）` : `第一处不同：\n  本机渲染 ${x[i]}\n  这份     ${y[i] ?? '（没有）'}`}`;
  }
  const bad = r.undated.filter((p) => !realDay(auto.get(p) ?? '')).map((p) => `${p}（${auto.get(p) ?? '没有 lastmod'}）`);
  if (bad.length) return `这些页没写日期，lastmod 要用引擎快照给的自动日期，但这份里缺了或不是有效日期：${bad.join('、')}`;
  return null;
}

// 重写对照表。sitemap 是引擎快照给的 sitemap.xml 原文；不给就用本机渲染（只在每页都写了日期时能过）。
// 先用 sitemapProblem 校验（名单就是这次没写日期的页，由这份快照确认），不过就报错，对照表一个文件都不动；过了连名单 auto-dated.json 一起写
export function writeFixtures(r: Rendered, dir: string, sitemap = r.sitemap) {
  const problem = sitemapProblem(r, sitemap, r.undated);
  if (problem) throw new Error(`不能重写站点地图对照表：${problem}\n${r.undated.length ? HOW_DATES : '确认这份站点地图是推送这一版草稿后取的'}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'pages.json'), `${JSON.stringify(Object.fromEntries([...r.html].sort(([a], [b]) => a.localeCompare(b)).map(([p, h]) => [p, seoOf(h)])), null, 2)}\n`);
  writeFileSync(join(dir, 'sitemap.xml'), sitemap);
  writeFileSync(join(dir, 'llms.txt'), r.llms);
  writeFileSync(join(dir, 'auto-dated.json'), `${JSON.stringify([...r.undated].sort(), null, 2)}\n`);
}

export const fixtureDir = join(repo, 'test/fixtures/seo-freeze');
if (process.argv[1] === import.meta.filename && process.argv.includes('--write')) {
  const r = await renderSite(join(repo, 'sites/nekoarcade.com'));
  const at = process.argv.indexOf('--sitemap');
  writeFixtures(r, fixtureDir, at > 0 ? readFileSync(process.argv[at + 1]!, 'utf8') : undefined);
  console.log(`已用 ${engineDir} 重写 test/fixtures/seo-freeze/（pages.json、sitemap.xml、llms.txt、auto-dated.json）`);
}
