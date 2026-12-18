// 搜索引擎看得到的部分只许在增长官同意后改（dev-flow「已有搜索流量的页面」；事项 156 增长官 12-18 确认：只调内链和导览）。
// 对照表 test/fixtures/seo-freeze.json 是事项 156 改动前 main 的生成结果，站点地图的 lastmod 和多语言互指取自当时线上的 sitemap.xml。
// llms.txt 由引擎按可收录页的标题、描述生成，hreflang 按同一路径的各语言页生成，这里比对它们的来源。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { seoSnapshot, type SeoSnapshot } from '../sites/nekoarcade.com/gen/seo-freeze.ts';

const site = join(import.meta.dirname, '../sites/nekoarcade.com');
const pagesDir = join(site, 'pages');
const expected = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/seo-freeze.json'), 'utf8')) as SeoSnapshot;
const actual = seoSnapshot(pagesDir);
const HOW = '这些只能在增长官同意后改：同意了就运行 node sites/nekoarcade.com/gen/seo-freeze.ts --write 重写对照表，并在合并请求说明里写明增长官的结论；没同意就把改动撤回';

test('网址集合和 main 一致（不新增、不删页面）', () => {
  const extra = Object.keys(actual.pages).filter((p) => !expected.pages[p]);
  const missing = Object.keys(expected.pages).filter((p) => !actual.pages[p]);
  assert.deepEqual({ extra, missing }, { extra: [], missing: [] }, `页面网址变了（extra 是新增的，missing 是没了的）。${HOW}`);
});

test('每页的标题、描述、H1、规范链接、收录状态和 main 一致', () => {
  for (const [path, want] of Object.entries(expected.pages)) {
    const got = actual.pages[path];
    if (!got) continue;
    for (const k of Object.keys(want) as (keyof typeof want)[])
      assert.equal(got[k], want[k], `${path} 的 ${k} 从「${want[k]}」变成了「${got[k]}」。${HOW}`);
  }
});

test('站点地图（可收录的网址、lastmod、多语言互指）和 main 一致', () => {
  for (const [path, got] of Object.entries(actual.sitemap))
    assert.ok(got.lastmod, `${path} 可收录却没写 content.modified：引擎会把这一页内容最后变动的那天当 lastmod，推送当天就变了。可收录的列表页和说明页在 gen/src/<语言>/ 的 content.modified 写死日期，详情页由 gen/build.ts 按放开日写`);
  const extra = Object.keys(actual.sitemap).filter((p) => !expected.sitemap[p]);
  const missing = Object.keys(expected.sitemap).filter((p) => !actual.sitemap[p]);
  assert.deepEqual({ extra, missing }, { extra: [], missing: [] }, `站点地图里的网址变了（extra 是新进的，missing 是掉出去的）。${HOW}`);
  for (const [path, want] of Object.entries(expected.sitemap)) {
    const got = actual.sitemap[path];
    if (!got) continue;
    assert.equal(got.lastmod, want.lastmod, `${path} 的站点地图 lastmod 从 ${want.lastmod} 变成了 ${got.lastmod}（来自这一页的 content.modified）。${HOW}`);
    assert.deepEqual(got.alternates, want.alternates, `${path} 的多语言互指变了。${HOW}`);
  }
});

test('「ダウンロード不要」只出现在 /ja 首页（招牌数量行、正文）和 /ja/claude-games，不进详情页', () => {
  const allowed = /^\/ja(\/page\/\d+)?$|^\/ja\/claude-games(\/page\/\d+)?$/;
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const hits = walk(pagesDir).filter((f) => readFileSync(f, 'utf8').includes('ダウンロード不要')).map((f) => `/${relative(pagesDir, f).replace(/\.md$/, '').replace(/\/index$/, '')}`.replace(/^\/index$/, '/'));
  const wrong = hits.filter((p) => !allowed.test(p));
  assert.deepEqual(wrong, [], `这些页面出现了「ダウンロード不要」：只许写在 /ja 招牌数量行（gen/ui.json 的 ja.count_games）、/ja 正文和 /ja/claude-games 正文，别处换别的说法`);
  assert.ok(hits.includes('/ja') && hits.includes('/ja/claude-games'), '/ja 和 /ja/claude-games 应该写着「ダウンロード不要」（事项 156）');
});

test('样式仍内联：主题不引外部样式表和字体', () => {
  for (const f of readdirSync(join(site, 'theme'), { recursive: true }) as string[]) {
    if (!/\.(html|css)$/.test(f)) continue;
    const text = readFileSync(join(site, 'theme', f), 'utf8');
    assert.doesNotMatch(text, /<link[^>]+rel=["']?stylesheet|@import|fonts\.googleapis|fonts\.gstatic/, `theme/${f} 引了外部样式或字体：样式写进 theme/style.css（引擎内联），字体用自托管素材`);
  }
});
