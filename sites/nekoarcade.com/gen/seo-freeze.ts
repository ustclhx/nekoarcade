// 搜索引擎看得到的部分：每页的标题、描述、H1、规范链接、收录状态，加上站点地图（网址、lastmod、多语言互指）。
// test/seo-freeze.test.ts 拿它和 test/fixtures/seo-freeze.json 比，一项不同就报错。
// 增长官同意改某页的标题、描述、H1、网址、收录或 lastmod 之后，才运行
//   node sites/nekoarcade.com/gen/seo-freeze.ts --write
// 重写对照表，并在合并请求说明里写明增长官的结论。
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pagePath, parsePage } from '../../../../gefeisites-sites/scripts/lib/layout.ts';

export interface PageSeo { title: string; description: string; h1: string; canonical: string | null; noindex: boolean }
export interface SitemapEntry { lastmod: string | null; alternates: Record<string, string> }
export interface SeoSnapshot { pages: Record<string, PageSeo>; sitemap: Record<string, SitemapEntry> }

const LANG_PREFIX = { en: '', ja: '/ja' } as const; // 中文全站不收录，不进站点地图
const localOf = (path: string) => {
  for (const [lang, p] of Object.entries(LANG_PREFIX)) {
    if (!p) continue;
    if (path === p) return { lang, local: '/' };
    if (path.startsWith(`${p}/`)) return { lang, local: path.slice(p.length) };
  }
  if (path === '/zh' || path.startsWith('/zh/')) return { lang: 'zh', local: path.slice(3) || '/' };
  return { lang: 'en', local: path };
};
const withPrefix = (lang: keyof typeof LANG_PREFIX, local: string) => (LANG_PREFIX[lang] + (local === '/' ? '' : local)) || '/';

export function seoSnapshot(pagesDir: string): SeoSnapshot {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const pages: Record<string, PageSeo> = {};
  const modified: Record<string, string | null> = {};
  for (const f of walk(pagesDir).filter((f) => f.endsWith('.md')).sort()) {
    const path = pagePath(relative(pagesDir, f));
    const { meta } = parsePage(readFileSync(f, 'utf8'));
    const c = (meta.content ?? {}) as Record<string, unknown>;
    const h1 = c.h1_head !== undefined ? `${c.h1_head}${c.h1_tail ?? ''}` : String(c.h1 ?? '');
    pages[path] = { title: String(meta.title), description: String(meta.description), h1, canonical: (c.canonical as string | undefined) ?? null, noindex: meta.noindex === true };
    modified[path] = (c.modified as string | undefined) ?? null;
  }
  const sitemap: Record<string, SitemapEntry> = {};
  for (const [path, p] of Object.entries(pages)) {
    if (p.noindex) continue;
    const { local } = localOf(path);
    const alternates: Record<string, string> = {};
    for (const lang of Object.keys(LANG_PREFIX) as (keyof typeof LANG_PREFIX)[]) {
      const other = withPrefix(lang, local);
      if (pages[other] && !pages[other].noindex) alternates[lang] = other;
    }
    if (alternates.en) alternates['x-default'] = alternates.en;
    sitemap[path] = { lastmod: modified[path] ?? null, alternates };
  }
  return { pages, sitemap };
}

if (process.argv.includes('--write')) {
  const site = join(import.meta.dirname, '..');
  const out = join(site, '..', '..', 'test', 'fixtures', 'seo-freeze.json');
  writeFileSync(out, `${JSON.stringify(seoSnapshot(join(site, 'pages')), null, 2)}\n`);
  console.log(`已重写 ${relative(process.cwd(), out)}`);
}
