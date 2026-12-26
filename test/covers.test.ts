// 有短评（做了详情页）、作者有公开封面的游戏，封面必须已存进本站素材（gen/covers.json），否则列表和详情页显示占位图（12-09 审查发现漏导 12 款）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const gen = join(import.meta.dirname, '../sites/nekoarcade.com/gen');
const covers = JSON.parse(readFileSync(join(gen, 'covers.json'), 'utf8')) as Record<string, { src: string; from: string; w?: number; h?: number }>;
const reviewed = new Set(readdirSync(join(gen, 'reviews')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

test('做了详情页、有 cover_url 的游戏，封面已导进 gen/covers.json、来源一致、src 是本站 /_a/ 地址', () => {
  for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl'])
    for (const l of readFileSync(join(import.meta.dirname, '../catalog', f), 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const g = JSON.parse(l) as { id: string; cover_url?: string };
      if (!reviewed.has(g.id) || !g.cover_url) continue;
      assert.equal(covers[g.id]?.from, g.cover_url, `${g.id} 的封面没导或已过期：跑 npm run covers（要连得上引擎），再 npm run build`);
      assert.match(covers[g.id]!.src, /^\/_a\/cover-[a-z0-9-]+\.[0-9a-f]{10}\.(png|jpg|webp|gif|avif|svg)$/, `${g.id} 的封面 src 不是本站素材地址（/_a/…）：跑 npm run covers 重导，再 npm run build`);
    }
});

// 网页上声明的封面宽高要等于素材的真实尺寸（事项 404 审查：1200×675 的封面写成了 630×500）。
// 素材原件存一份在 catalog/plays/<en|ja>/<id>/cover.jpg：素材地址里的 10 位编号是文件 sha256 的开头，对得上才是线上那张，再读文件头里的宽高
function jpegSize(b: Buffer): [number, number] {
  assert.equal(b.readUInt16BE(0), 0xffd8, '封面原件要是 JPG');
  for (let p = 2; p < b.length; p += 2 + b.readUInt16BE(p + 2)) {
    const m = b[p + 1]!;
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(p + 7), b.readUInt16BE(p + 5)];
  }
  throw new Error('JPG 里读不到宽高');
}
type Covers = Record<string, { src: string; w?: number; h?: number }>;
type Reviews = Record<string, { added: string; detail?: unknown }>;
const reviews = Object.fromEntries([...reviewed].map((id) => [id, JSON.parse(readFileSync(join(gen, 'reviews', `${id}.json`), 'utf8'))])) as Reviews;
// 哪些必须登记按收录批次的放开日算（不看短评的 added）；以前已放开的照旧，不登记就按 630×500 输出
const mustHaveSize = (JSON.parse(readFileSync(join(import.meta.dirname, '../catalog/index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[] }[] }).batches.filter((b) => b.date >= '2026-12-24').flatMap((b) => b.ids);
function sizeErrors(all: Covers, list: Reviews): string[] {
  const errors: string[] = [];
  for (const id of mustHaveSize) if (!all[id]?.src || !all[id].w || !all[id].h) errors.push(`${id}：2026-12-24 起放开的详情页，gen/covers.json 要有封面登记和真实宽高 w、h，不写网页会没有封面或声明成 630×500`);
  for (const id of Object.keys(list)) {
    const c = all[id];
    if (!c || (!c.w && !c.h)) continue;
    const file = ['en', 'ja'].map((l) => join(import.meta.dirname, '../catalog/plays', l, id, 'cover.jpg')).find((f) => existsSync(f));
    if (!file) { errors.push(`${id} 写了封面宽高：把传成素材的那张原件存到 catalog/plays/<en|ja>/${id}/cover.jpg`); continue; }
    const b = readFileSync(file), [w, h] = jpegSize(b);
    if (!c.src.includes(`.${createHash('sha256').update(b).digest('hex').slice(0, 10)}.`)) errors.push(`${file} 不是 ${c.src} 那张：换成传上去的原件`);
    if (c.w !== w || c.h !== h) errors.push(`${id}：gen/covers.json 写的 ${c.w}×${c.h} 和图片真实宽高 ${w}×${h} 不一致`);
  }
  return errors;
}
test('封面声明的宽高（covers.json 的 w、h）和素材真实尺寸一致；2026-12-24 起放开的详情页都要登记', () => {
  for (const id of ['highvale', 'shuto-edenfall']) assert.ok(mustHaveSize.includes(id), id);
  assert.deepEqual(sizeErrors(covers, reviews), []);
});
test('封面检查拦得住：整条登记被删、added 改早又没写宽高、宽高写错', () => {
  const { highvale, ...gone } = covers;
  const { w, h, ...noSize } = highvale!;
  const early = { ...reviews, highvale: { ...reviews.highvale!, added: '2026-12-23' } };
  for (const [name, all, list, want] of [
    ['整条登记被删', gone, reviews, /highvale：2026-12-24 起放开/],
    ['added 改早又没写宽高', { ...covers, highvale: noSize }, early, /highvale：2026-12-24 起放开/],
    ['宽高写错', { ...covers, highvale: { ...highvale!, w: w! + 1 } }, reviews, new RegExp(`写的 ${w! + 1}×${h} 和图片真实宽高 ${w}×${h} 不一致`)],
  ] as [string, Covers, Reviews, RegExp][]) {
    const errors = sizeErrors(all, list);
    assert.equal(errors.length, 1, name);
    assert.match(errors[0]!, want, name);
  }
});
