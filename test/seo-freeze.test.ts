// 搜索引擎看得到的部分只许在增长官同意后改（dev-flow「已有搜索流量的页面」；事项 156 增长官 12-18 确认：只调内链和导览）。
// 用引擎自己的渲染函数把 pages/ 渲染成网页、sitemap.xml、llms.txt（sites/nekoarcade.com/gen/render.ts），和 test/fixtures/seo-freeze/ 比：
//   pages.json  每页网页里的 Title、描述、robots、canonical、hreflang、H1（事项 156 改动前 main a36df87 的渲染结果）
//   sitemap.xml 改动前线上的 sitemap.xml 原文（含 90 条 lastmod），要逐字节一样
//   llms.txt    改动前 main 的渲染结果（和当时线上一致），要逐字节一样
//   auto-dated.json 刷新时经引擎快照确认、lastmod 用自动日期的网址名单（事项 156 为空）；先比名单再比 sitemap.xml
// 检查内容在 test/seo-freeze-checks.ts。引擎代码在私有仓库，CI 没有读取权限时这几项跳过；固定日期的指纹约束在生成脚本里（gen/build.ts），CI 照样跑。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CHECKS } from './seo-freeze-checks.ts';
import { engineAvailable, engineDir, fixtureDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(join(import.meta.dirname, '../sites/nekoarcade.com')) : undefined;
const fixture = (f: string) => readFileSync(join(fixtureDir, f), 'utf8');

for (const [name, check] of CHECKS) test(name, { skip }, () => check(rendered!, fixture));
