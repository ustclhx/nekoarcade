// 搜索引擎看得到的部分只许在增长官同意后改（dev-flow「已有搜索流量的页面」；事项 156 增长官 12-18 确认：只调内链和导览）。
// 用引擎自己的渲染函数把 pages/ 渲染成网页、sitemap.xml、llms.txt（sites/nekoarcade.com/gen/render.ts），和 test/fixtures/seo-freeze/ 比：
//   pages.json  每页网页里的 Title、描述、robots、canonical、hreflang、H1（事项 156 改动前 main a36df87 的渲染结果）
//   sitemap.xml 改动前线上的 sitemap.xml 原文（含 90 条 lastmod），要逐字节一样
//   llms.txt    改动前 main 的渲染结果（和当时线上一致），要逐字节一样
// 引擎代码在私有仓库，CI 没有读取权限时这几项跳过；固定日期的指纹约束在生成脚本里（gen/build.ts），CI 照样跑。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { engineAvailable, engineDir, fixtureDir, renderSite, seoOf, type PageSeo } from '../sites/nekoarcade.com/gen/render.ts';

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(join(import.meta.dirname, '../sites/nekoarcade.com')) : undefined;
const fixture = (f: string) => readFileSync(join(fixtureDir, f), 'utf8');
const HOW = '这些只能在增长官同意后改：同意了就运行 node sites/nekoarcade.com/gen/render.ts --write 重写 test/fixtures/seo-freeze/，并在合并请求说明里写明增长官的结论；没同意就把改动撤回';

test('网址集合和 main 一致（不新增、不删页面）', { skip }, () => {
  const expected = JSON.parse(fixture('pages.json')) as Record<string, PageSeo>;
  const extra = [...rendered!.html.keys()].filter((p) => !expected[p]);
  const missing = Object.keys(expected).filter((p) => !rendered!.html.has(p));
  assert.deepEqual({ extra, missing }, { extra: [], missing: [] }, `页面网址变了（extra 是新增的，missing 是没了的）。${HOW}`);
});

test('每页网页里的 Title、描述、robots（收录状态）、canonical、hreflang、H1 和 main 一致', { skip }, () => {
  const expected = JSON.parse(fixture('pages.json')) as Record<string, PageSeo>;
  for (const [path, want] of Object.entries(expected)) {
    const html = rendered!.html.get(path);
    if (!html) continue;
    const got = seoOf(html);
    for (const k of Object.keys(want) as (keyof PageSeo)[])
      assert.deepEqual(got[k], want[k], `${path} 网页里的 ${k} 从 ${JSON.stringify(want[k])} 变成了 ${JSON.stringify(got[k])}。${HOW}`);
  }
});

const firstDiff = (a: string, b: string, sep: string) => {
  const x = a.split(sep), y = b.split(sep);
  const i = x.findIndex((v, j) => v !== y[j]);
  return i < 0 ? `长度不同（${x.length} 段 → ${y.length} 段）` : `第一处不同：\n  原来 ${x[i]}\n  现在 ${y[i] ?? '（没有）'}`;
};

test('sitemap.xml 和改动前线上的逐字节一致（网址、lastmod、多语言互指）', { skip }, () => {
  const want = fixture('sitemap.xml');
  assert.ok(rendered!.sitemap === want, `sitemap.xml 变了。${firstDiff(want, rendered!.sitemap, '</url>')}\nlastmod 来自每页的 content.modified：可收录的列表页、说明页在 gen/pinned-dates.json 写死，详情页按放开日（catalog/index-batches.json）。${HOW}`);
});

test('llms.txt 和 main 逐字节一致', { skip }, () => {
  const want = fixture('llms.txt');
  assert.ok(rendered!.llms === want, `llms.txt 变了（它由可收录页的标题和描述生成）。${firstDiff(want, rendered!.llms, '\n')}\n${HOW}`);
});

test('「ダウンロード不要」只在 /ja 招牌数量行和正文各一次、/ja/claude-games 正文一次', { skip }, () => {
  const PHRASE = 'ダウンロード不要';
  const count = (s: string) => s.split(PHRASE).length - 1;
  const hits = Object.fromEntries([...rendered!.html].filter(([, h]) => h.includes(PHRASE)).map(([p, h]) => [p, count(h)]));
  assert.deepEqual(hits, { '/ja': 2, '/ja/claude-games': 1 }, `出现「${PHRASE}」的网页和次数不对：只许 /ja 招牌数量行（gen/ui.json 的 ja.sign_note，只写进首页第一页）和 /ja 正文各一次、/ja/claude-games 正文一次；翻页、详情页、模板里都不许有`);
  const ja = rendered!.html.get('/ja')!;
  const sign = /<div class="sign-count[^"]*">([^<]*)<\/div>/.exec(ja)?.[1] ?? '';
  const prose = (h: string) => /<div class="prose">([\s\S]*?)<\/div>/.exec(h)?.[1] ?? '';
  assert.equal(count(sign), 1, '/ja 招牌数量行应写着「ダウンロード不要」');
  assert.equal(count(prose(ja)), 1, '/ja 正文应写着一次「ダウンロード不要」');
  assert.equal(count(prose(rendered!.html.get('/ja/claude-games')!)), 1, '/ja/claude-games 正文应写着一次「ダウンロード不要」');
});

test('样式仍内联：网页不引外部样式表，字体和样式里的地址只用站内素材', { skip }, () => {
  for (const [path, html] of rendered!.html) {
    assert.doesNotMatch(html, /<link\b[^>]*rel="?stylesheet/i, `${path} 引了外部样式表：样式写进 theme/style.css（引擎内联）`);
    for (const [, css] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      assert.doesNotMatch(css!, /@import/i, `${path} 的样式里有 @import：不许从外部加载样式`);
      for (const [, raw] of css!.matchAll(/url\(([^)]*)\)/gi)) {
        const u = raw!.trim().replace(/^["']|["']$/g, '');
        assert.ok(/^\/_a\//.test(u) || /^data:/.test(u), `${path} 的样式里引用了 ${u}：字体和图片只用站内素材（/_a/…，用 asset_put 上传），不许引其他域名`);
      }
    }
    for (const tag of html.match(/<link\b[^>]*\bas="font"[^>]*>/gi) ?? [])
      assert.match(tag, /href="\/_a\//, `${path} 预加载了站外字体 ${tag}：字体只用站内素材 /_a/…`);
  }
});
