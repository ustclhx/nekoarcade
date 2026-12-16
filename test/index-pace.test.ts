// 收录节奏（saas总管 12-04）：中文版全部不收录；详情页只放开 index-batches.json 列过的，英日成对；每页都明确写 noindex；放开那天就是 lastmod（12-07）；放开的页标题、描述不超长（12-08）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const pages = join(import.meta.dirname, '../sites/nekoarcade.com/pages');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const meta = (f: string) => JSON.parse(readFileSync(f, 'utf8').split('---')[1]!) as { noindex?: boolean };
const batches = JSON.parse(readFileSync(join(import.meta.dirname, '../catalog/index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[]; approved?: string }[] };
const released = new Set(batches.batches.flatMap((b) => b.ids));

test('每页都明确写了 noindex（省略会沿用引擎里的旧值）', () => {
  for (const f of walk(pages)) assert.equal(typeof meta(f).noindex, 'boolean', `${f} 没写 noindex：改 gen/build.ts 的 write，不要手改页面`);
});
test('中文版全部不收录', () => {
  for (const f of walk(join(pages, 'zh'))) assert.equal(meta(f).noindex, true, f);
  assert.equal(meta(join(pages, 'zh.md')).noindex, true);
});
test('英日详情页只放开批次里列过的，且成对', () => {
  for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')])
    for (const f of readdirSync(dir)) assert.equal(meta(join(dir, f)).noindex, !released.has(f.replace(/\.md$/, '')), `${dir}/${f}：放开收录要写进 catalog/index-batches.json`);
});
// 主人单独批准的批次写 approved（谁在哪天批准），可以只有 1 款（12-16 主人批准 item 329 Aftershock 单页上线）；没写的仍然 2～4 款
test('批次：日期递增、一款只放开一次；第一批之后每批 2～4 款，主人单独批准（写了 approved）的可以 1 款', () => {
  const seen = new Set<string>();
  batches.batches.forEach((b, i) => {
    if (i > 0) {
      assert.ok(b.date > batches.batches[i - 1]!.date, b.date);
      if (b.approved !== undefined) {
        assert.ok(typeof b.approved === 'string' && b.approved.includes(b.date), `${b.date} 的 approved 要写明谁批准、哪天批准（带上 ${b.date}）`);
        assert.ok(b.ids.length >= 1 && b.ids.length <= 4, `${b.date} 是主人单独批准的批次，放开了 ${b.ids.length} 款，要 1～4 款`);
      } else assert.ok(b.ids.length >= 2 && b.ids.length <= 4, `${b.date} 放开了 ${b.ids.length} 款，要 2～4 款；只放 1 款要主人单独批准，并在这一批写 approved（谁在哪天批准）`);
    }
    for (const id of b.ids) { assert.ok(!seen.has(id), `${id} 放开了两次`); seen.add(id); }
  });
});
test('放开的英日详情页，内容更新日期（站点地图 lastmod）是放开那天', () => {
  for (const b of batches.batches)
    for (const id of b.ids)
      for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')]) {
        const m = meta(join(dir, `${id}.md`)) as { content?: { modified?: string } };
        assert.equal(m.content?.modified, b.date, `${dir}/${id}.md：放开日要写进 content.modified，改 gen/build.ts 的 write`);
      }
});
test('放开的英日详情页，标题不超过 60、描述不超过 160（按引擎体检的算法：字符串 length，标题先去首尾空白；超了搜索结果里会被截断）', () => {
  for (const id of released)
    for (const dir of [join(pages, 'games'), join(pages, 'ja', 'games')]) {
      const m = meta(join(dir, `${id}.md`)) as { title?: string; description?: string };
      const t = (m.title ?? '').trim().length, d = (m.description ?? '').length;
      assert.ok(t <= 60, `${dir}/${id}.md 标题 ${t}：改 gen/reviews/${id}.json 的 detail.title`);
      assert.ok(d <= 160, `${dir}/${id}.md 描述 ${d}：改 gen/reviews/${id}.json 的 detail.description`);
    }
});
