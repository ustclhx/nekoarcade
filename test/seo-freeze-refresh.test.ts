// 冻结检查自己的回归用例（事项 156 审查第三轮）：
//   1. 刷新对照表（render.ts --write）和冻结检查用同一个 sitemapProblem：没写日期的页用引擎快照给的自动日期，缺了或无效就拒绝、对照表不动；
//      写了日期的页、网址、多语言互指逐字节比
//      刷新时把引擎快照确认过的自动日期网址留档（auto-dated.json），冻结检查先比名单：删了固定日期却没按快照刷新，必须报错
//   2. 网页标签按 HTML 标准解析：注释里的样式表不算，rel='style&#115;heet' 这类字符引用要解码后再查
// 第 1 组要引擎代码（同 seo-freeze.test.ts），在临时目录里复制一份站点改，不碰仓库文件；第 2 组不要引擎
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CHECKS, assertInlineStyles } from './seo-freeze-checks.ts';
import { engineAvailable, engineDir, fixtureDir, renderSite, sitemapProblem, writeFixtures, type Rendered } from '../sites/nekoarcade.com/gen/render.ts';

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const PAGE = '<url><loc>https://nekoarcade.com/how-we-rate</loc>';

// 模拟增长官同意后改了 /how-we-rate（事项 351 起 /contact 已改成 12-18，这里换一页仍是 12-15 的）、又把它的固定日期拿掉：本机渲染不出它的 lastmod；引擎快照记着内容变动时间 2026-12-19
let local: Rendered, snapshot: Rendered;
if (engineAvailable) {
  const site = join(mkdtempSync(join(tmpdir(), 'neko-site-')), 'site');
  cpSync(join(import.meta.dirname, '../sites/nekoarcade.com'), site, { recursive: true });
  const contact = join(site, 'pages/how-we-rate.md');
  writeFileSync(contact, readFileSync(contact, 'utf8').replace(/,\n\s*"modified": "2026-12-15"/, ''));
  local = await renderSite(site);
  snapshot = await renderSite(site, { contentUpdatedAt: Date.UTC(2026, 11, 19, 9) });
}

// 现有对照表复制到临时目录，刷新只写这里
const fixtureCopy = () => {
  const dir = mkdtempSync(join(tmpdir(), 'neko-fixture-'));
  cpSync(fixtureDir, dir, { recursive: true });
  return dir;
};
const snapshotOf = (dir: string) => Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));

test('前提：/how-we-rate 没写日期，本机渲染的站点地图里它没有 lastmod，引擎快照里是 2026-12-19', { skip }, () => {
  assert.deepEqual(local.undated, ['/how-we-rate']);
  assert.ok(local.sitemap.includes(`${PAGE}<xhtml:link`));
  assert.ok(snapshot.sitemap.includes(`${PAGE}<lastmod>2026-12-19</lastmod>`));
});

test('有效的引擎快照站点地图：刷新成功，刷新后的对照表七项冻结检查全过', { skip }, () => {
  const dir = fixtureCopy();
  writeFixtures(local, dir, snapshot.sitemap);
  const fixture = (f: string) => readFileSync(join(dir, f), 'utf8');
  assert.ok(fixture('sitemap.xml').includes(`${PAGE}<lastmod>2026-12-19</lastmod>`));
  assert.deepEqual(JSON.parse(fixture('auto-dated.json')), ['/how-we-rate']);
  for (const [name, check] of CHECKS) assert.doesNotThrow(() => check(local, fixture), name);
});

test('删掉固定日期、保留旧对照表：冻结检查报错（旧日期 2026-12-15 不能当成引擎给的自动日期）；按有效快照刷新后七项全过', { skip }, () => {
  const dir = fixtureCopy();
  const fixture = (f: string) => readFileSync(join(dir, f), 'utf8');
  assert.ok(fixture('sitemap.xml').includes(`${PAGE}<lastmod>2026-12-15</lastmod>`));
  assert.deepEqual(JSON.parse(fixture('auto-dated.json')), []);
  const sitemapCheck = CHECKS.find(([name]) => name.startsWith('sitemap.xml'))![1];
  assert.throws(() => sitemapCheck(local, fixture), /从固定日期转成了自动日期[\s\S]*\/how-we-rate[\s\S]*--sitemap/);
  writeFixtures(local, dir, snapshot.sitemap);
  for (const [name, check] of CHECKS) assert.doesNotThrow(() => check(local, fixture), name);
});

test('缺日期或日期无效的站点地图：刷新被拒绝，对照表原样；冻结检查也不认', { skip }, () => {
  const bad = {
    '不给文件（本机渲染，/how-we-rate 缺 lastmod）': undefined,
    '给的是本机渲染的站点地图': local.sitemap,
    '/how-we-rate 的 lastmod 是空的': snapshot.sitemap.replace('<lastmod>2026-12-19</lastmod>', '<lastmod></lastmod>'),
    '/how-we-rate 的 lastmod 不是真实日期': snapshot.sitemap.replace('<lastmod>2026-12-19</lastmod>', '<lastmod>2026-13-45</lastmod>'),
    '/how-we-rate 的 lastmod 不是日期': snapshot.sitemap.replace('<lastmod>2026-12-19</lastmod>', '<lastmod>yesterday</lastmod>'),
  };
  for (const [why, xml] of Object.entries(bad)) {
    const dir = fixtureCopy();
    const before = snapshotOf(dir);
    assert.throws(() => writeFixtures(local, dir, xml), /\/how-we-rate/, why);
    assert.deepEqual(snapshotOf(dir), before, `${why}：被拒绝时对照表不能有改动`);
    if (xml !== undefined) assert.ok(sitemapProblem(local, xml, ['/how-we-rate']) !== null, why);
  }
  assert.ok(sitemapProblem(local, local.sitemap, ['/how-we-rate']) !== null, '缺日期的站点地图写进对照表时，冻结检查要报错');
});

test('改了固定日期、增删网址或改多语言互指：刷新和冻结检查都报错', { skip }, () => {
  const good = snapshot.sitemap;
  const first = /<url>[\s\S]*?<\/url>/.exec(good)![0];
  const variants = {
    '改了固定日期（/best）': good.replace(/(<loc>https:\/\/nekoarcade\.com\/best<\/loc><lastmod>)[^<]+/, '$12020-01-01'),
    '多了一个网址': good.replace('</urlset>', '<url><loc>https://nekoarcade.com/extra</loc><lastmod>2026-12-19</lastmod></url></urlset>'),
    '少了一个网址': good.replace(first, ''),
    '少了 /how-we-rate 这个没写日期的网址': good.replace(/<url><loc>https:\/\/nekoarcade\.com\/how-we-rate<\/loc>[\s\S]*?<\/url>/, ''),
    '改了多语言互指': good.replace('hreflang="ja"', 'hreflang="jp"'),
  };
  for (const [why, xml] of Object.entries(variants)) {
    assert.ok(xml !== good, `${why}：改动没生效，用例写错了`);
    assert.ok(sitemapProblem(local, xml, ['/how-we-rate']) !== null, why);
    const dir = fixtureCopy();
    const before = snapshotOf(dir);
    assert.throws(() => writeFixtures(local, dir, xml), why);
    assert.deepEqual(snapshotOf(dir), before, `${why}：被拒绝时对照表不能有改动`);
  }
});

test('标签按 HTML 标准解析：注释里的样式表不算，字符引用写的 stylesheet 要拦住', () => {
  const page = (head: string) => `<!doctype html><html><head><title>t</title>${head}</head><body><h1>x</h1></body></html>`;
  assert.doesNotThrow(() => assertInlineStyles('/a', page('<!-- <link rel="stylesheet" href="https://cdn.example.com/a.css"> -->')));
  assert.throws(() => assertInlineStyles('/b', page(`<link rel='style&#115;heet' href='https://cdn.example.com/b.css'>`)), /引了样式表 https:\/\/cdn\.example\.com\/b\.css/);
  assert.throws(() => assertInlineStyles('/c', page('<link rel=preload as=font href=https://fonts.example.com/c.woff2>')), /站外字体/);
  assert.throws(() => assertInlineStyles('/d', page('<style>@import url(https://cdn.example.com/d.css)</style>')), /@import/);
});
