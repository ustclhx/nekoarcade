// 生成 test/cover-alt.test.ts 不装引擎时用的网页样例：引擎渲染的英文、日文首页，去掉内联样式、结构化数据和外部脚本，卡片只留前 4 张。
// 主题的首页工具条、页头收藏抽屉模板改了就重新生成：设好 GEFEISITES_ENGINE 后运行 node test/fixtures/cover-alt/make.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { renderSite } from '../../../sites/nekoarcade.com/gen/render.ts';

export function trim(html: string) {
  const dom = new JSDOM(html);
  const d = dom.window.document;
  d.querySelectorAll('style, script[type="application/ld+json"], script[src]').forEach((e) => e.remove());
  d.querySelectorAll('.grid .card').forEach((c, i) => { if (i >= 4) c.remove(); });
  return dom.serialize();
}
if (process.argv[1] === import.meta.filename) {
  const r = await renderSite(join(import.meta.dirname, '../../../sites/nekoarcade.com'));
  for (const [p, f] of [['/', 'en.html'], ['/ja', 'ja.html']]) writeFileSync(join(import.meta.dirname, f!), trim(r.html.get(p!)!));
}
