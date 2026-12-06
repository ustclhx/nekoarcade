// 在引擎预览里把这个站所有页面渲染一遍（含结构化数据），再看站点地图和 llms.txt，搜给定的词，打印每个词在哪些地方出现。
// 用法：node sites/nekoarcade.com/gen/tools/scan-preview.ts 词1 词2 …（如 settle-test zz-deprecated-test-do-not-use）
import { call } from '../../../../../gefeisites-sites/scripts/lib/mcp.ts';
const words = process.argv.slice(2);
if (!words.length) throw new Error('要给至少一个搜索词');
const site = 'nekoarcade.com';
const s = await call<{ pages: { path: string }[] }>('get_site', { site });
const hits: Record<string, string[]> = Object.fromEntries(words.map((w) => [w, []]));
let n = 0;
for (const p of s.pages) {
  const r = await call<{ html: string }>('preview', { site, path: p.path, full: true });
  n++;
  for (const w of words) if (r.html.toLowerCase().includes(w.toLowerCase())) hits[w].push(p.path);
}
// 站点地图和 llms.txt：预览只渲染页面，这两个按线上规则由引擎生成；草稿阶段用页面清单代替站点地图核对
const extra: string[] = [];
for (const path of ['/sitemap.xml', '/llms.txt', '/robots.txt']) {
  try {
    const r = await call<{ html?: string }>('preview', { site, path });
    for (const w of words) if ((r.html ?? '').toLowerCase().includes(w.toLowerCase())) hits[w].push(path);
    extra.push(`${path}：已查`);
  } catch (e) {
    extra.push(`${path}：预览不给（${(e as Error).message.slice(0, 60)}）`);
  }
}
console.log(`渲染了 ${n} 个页面（含每页的结构化数据）`);
for (const x of extra) console.log(x);
for (const w of words) console.log(`「${w}」：${hits[w].length ? `出现在 ${hits[w].join('、')}` : '一处都没有'}`);
