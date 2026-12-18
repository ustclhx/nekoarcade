// 冻结检查本身：拿本机渲染结果（gen/render.ts 的 renderSite）和一份对照表比。
// test/seo-freeze.test.ts 拿真实对照表 test/fixtures/seo-freeze/ 跑；test/seo-freeze-refresh.test.ts 拿刷新出来的临时对照表跑同一套
import assert from 'node:assert/strict';
import { PAGED, pagedParts } from './paged-parts.ts';
import { seoOf, sitemapProblem, tagsOf, type PageSeo, type Rendered } from '../sites/nekoarcade.com/gen/render.ts';

const HOW = '这些只能在增长官同意后改：同意了就运行 node sites/nekoarcade.com/gen/render.ts --write 重写 test/fixtures/seo-freeze/，并在合并请求说明里写明增长官的结论；没同意就把改动撤回';

const firstDiff = (a: string, b: string, sep: string) => {
  const x = a.split(sep), y = b.split(sep);
  const i = x.findIndex((v, j) => v !== y[j]);
  return i < 0 ? `长度不同（${x.length} 段 → ${y.length} 段）` : `第一处不同：\n  原来 ${x[i]}\n  现在 ${y[i] ?? '（没有）'}`;
};

type Check = (r: Rendered, fixture: (file: string) => string) => void;
export const CHECKS: [string, Check][] = [
  ['网址集合和 main 一致（不新增、不删页面）', (r, fixture) => {
    const expected = JSON.parse(fixture('pages.json')) as Record<string, PageSeo>;
    const extra = [...r.html.keys()].filter((p) => !expected[p]);
    const missing = Object.keys(expected).filter((p) => !r.html.has(p));
    assert.deepEqual({ extra, missing }, { extra: [], missing: [] }, `页面网址变了（extra 是新增的，missing 是没了的）。${HOW}`);
  }],

  ['每页网页里的 Title、描述、robots（收录状态）、canonical、hreflang、H1 和 main 一致', (r, fixture) => {
    const expected = JSON.parse(fixture('pages.json')) as Record<string, PageSeo>;
    for (const [path, want] of Object.entries(expected)) {
      const html = r.html.get(path);
      if (!html) continue;
      const got = seoOf(html);
      for (const k of Object.keys(want) as (keyof PageSeo)[])
        assert.deepEqual(got[k], want[k], `${path} 网页里的 ${k} 从 ${JSON.stringify(want[k])} 变成了 ${JSON.stringify(got[k])}。${HOW}`);
    }
  }],

  // 和刷新对照表（render.ts --write）用同一个 sitemapProblem：先比自动日期网址名单（auto-dated.json），再比 XML——写了日期的页逐字节比；没写日期的页 lastmod 用对照表里引擎快照给的自动日期，必须是有效日期
  ['sitemap.xml 和改动前线上的一致（网址、lastmod、多语言互指逐字节；没写日期的页用引擎快照给的日期）', (r, fixture) => {
    const problem = sitemapProblem(r, fixture('sitemap.xml'), JSON.parse(fixture('auto-dated.json')) as string[]);
    assert.equal(problem, null, `sitemap.xml 对不上对照表：${problem}\nlastmod 来自每页的 content.modified：可收录的列表页、说明页在 gen/pinned-dates.json 写死，详情页按放开日（catalog/index-batches.json）。${HOW}`);
  }],

  ['llms.txt 和 main 逐字节一致', (r, fixture) => {
    const want = fixture('llms.txt');
    assert.ok(r.llms === want, `llms.txt 变了（它由可收录页的标题和描述生成）。${firstDiff(want, r.llms, '\n')}\n${HOW}`);
  }],

  ['「ダウンロード不要」只在 /ja 招牌数量行和正文各一次、/ja/claude-games 正文一次', (r) => {
    const PHRASE = 'ダウンロード不要';
    const count = (s: string) => s.split(PHRASE).length - 1;
    const hits = Object.fromEntries([...r.html].filter(([, h]) => h.includes(PHRASE)).map(([p, h]) => [p, count(h)]));
    assert.deepEqual(hits, { '/ja': 2, '/ja/claude-games': 1 }, `出现「${PHRASE}」的网页和次数不对：只许 /ja 招牌数量行（gen/ui.json 的 ja.sign_note，只写进首页第一页）和 /ja 正文各一次、/ja/claude-games 正文一次；翻页、详情页、模板里都不许有`);
    const ja = r.html.get('/ja')!;
    const sign = /<div class="sign-count[^"]*">([^<]*)<\/div>/.exec(ja)?.[1] ?? '';
    const prose = (h: string) => /<div class="prose">([\s\S]*?)<\/div>/.exec(h)?.[1] ?? '';
    assert.equal(count(sign), 1, '/ja 招牌数量行应写着「ダウンロード不要」');
    assert.equal(count(prose(ja)), 1, '/ja 正文应写着一次「ダウンロード不要」');
    assert.equal(count(prose(r.html.get('/ja/claude-games')!)), 1, '/ja/claude-games 正文应写着一次「ダウンロード不要」');
  }],

  ['样式仍内联：网页不引外部样式表，字体和样式里的地址只用站内素材', (r) => {
    for (const [path, html] of r.html) assertInlineStyles(path, html);
  }],

  ['三语 /new、/claude-games 第 2、3 页的正文、常见问题和结构化数据和 main 一致（只有首页的翻页不带正文和问答）', (r, fixture) => {
    const want = JSON.parse(fixture('paged.json')) as Record<string, ReturnType<typeof pagedParts>>;
    for (const path of PAGED) {
      const got = pagedParts(r.html.get(path) ?? '');
      for (const k of ['prose', 'faq', 'jsonld'] as const)
        assert.deepEqual(got[k], want[path]![k], `${path} 的 ${k} 和 main 不一样：翻页照旧带列表原来的正文和常见问题（gen/build.ts 只对首页的翻页去掉）；第一页正文改过而翻页要保持原文的，原文放 gen/paged/<语言>/<路径>.md`);
    }
  }],
];

// 一张网页的样式检查（标签按 HTML 标准解析：注释里的不算，属性值里的字符引用先解码）
export function assertInlineStyles(path: string, html: string) {
  const tags = tagsOf(html);
  const links = tags.filter((t) => t.name === 'link');
  const rel = (t: { attrs: Record<string, string> }) => (t.attrs.rel ?? '').toLowerCase().split(/\s+/);
  for (const t of links.filter((t) => rel(t).includes('stylesheet'))) assert.fail(`${path} 引了样式表 ${t.attrs.href}：样式写进 theme/style.css（引擎内联），不许外链`);
  for (const { text: css } of tags.filter((t) => t.name === 'style')) {
    assert.doesNotMatch(css, /@import/i, `${path} 的样式里有 @import：不许从外部加载样式`);
    for (const [, raw] of css.matchAll(/url\(([^)]*)\)/gi)) {
      const u = raw!.trim().replace(/^["']|["']$/g, '');
      assert.ok(/^\/_a\//.test(u) || /^data:/.test(u), `${path} 的样式里引用了 ${u}：字体和图片只用站内素材（/_a/…，用 asset_put 上传），不许引其他域名`);
    }
  }
  for (const t of links.filter((t) => (t.attrs.as ?? '').toLowerCase() === 'font' || /\.(woff2?|ttf|otf)(\?|$)/i.test(t.attrs.href ?? '')))
    assert.ok(/^\/_a\//.test(t.attrs.href ?? ''), `${path} 加载了站外字体 ${t.attrs.href}：字体只用站内素材 /_a/…`);
}
