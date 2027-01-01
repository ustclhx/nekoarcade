// 有短评（做了详情页）、作者有公开封面的游戏，封面必须已存进本站素材（gen/covers.json），否则列表和详情页显示占位图（12-09 审查发现漏导 12 款）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';
import { JSDOM } from 'jsdom';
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
  for (const id of ['highvale', 'shuto-edenfall', 'astra-arcade', 'tordam', 'blind-crest', 'dice-party-royale', 'ridgeline-mtb', 'diceparty-pool']) assert.ok(mustHaveSize.includes(id), id);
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

// 卡片图（covers.json 的 card）同样核对（事项 418 审查：700×556 的卡片图写成了 630×500）：原件存成 catalog/plays/<en|ja>/<id>/card.jpg。
// 2026-12-26 起放开的必须登记 card、card_w、card_h；以前的不登记，照旧输出 630×500
type Card = { card?: string; card_w?: number; card_h?: number };
const cards = covers as Record<string, Card>;
const needCard = (JSON.parse(readFileSync(join(import.meta.dirname, '../catalog/index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[] }[] }).batches.filter((b) => b.date >= '2026-12-26').flatMap((b) => b.ids);
function cardErrors(all: Record<string, Card>): string[] {
  const errors: string[] = [];
  for (const id of new Set([...needCard, ...Object.keys(all).filter((k) => all[k]!.card_w || all[k]!.card_h)])) {
    const c = all[id];
    if (!c?.card || !c.card_w || !c.card_h) { errors.push(`${id}：gen/covers.json 要有 card 和卡片图真实宽高 card_w、card_h`); continue; }
    const file = ['en', 'ja'].map((l) => join(import.meta.dirname, '../catalog/plays', l, id, 'card.jpg')).find((f) => existsSync(f));
    if (!file) { errors.push(`${id}：把传成素材的卡片图原件存到 catalog/plays/<en|ja>/${id}/card.jpg`); continue; }
    const b = readFileSync(file), [w, h] = jpegSize(b);
    if (c.card !== `/_a/card-${id}.${createHash('sha256').update(b).digest('hex').slice(0, 10)}.jpg`) errors.push(`${id}：gen/covers.json 的 card ${c.card} 不是 ${file} 那张`);
    if (c.card_w !== w || c.card_h !== h) errors.push(`${id}：gen/covers.json 写的卡片图 ${c.card_w}×${c.card_h} 和真实宽高 ${w}×${h} 不一致`);
  }
  return errors;
}
test('卡片图：地址里的哈希和宽高都和原件一致；2026-12-26 起放开的都要登记', () => {
  for (const id of ['shuto-edenfall', 'astra-arcade', 'tordam', 'blind-crest', 'dice-party-royale', 'ridgeline-mtb', 'diceparty-pool']) assert.ok(needCard.includes(id), id);
  assert.deepEqual(cardErrors(cards), []);
});
test('卡片图检查拦得住：地址换成不存在的哈希、宽高写错、没登记宽高', () => {
  const c = cards['shuto-edenfall']!;
  for (const [bad, want] of [
    [{ ...c, card: '/_a/card-shuto-edenfall.0000000000.jpg' }, /不是 .*card\.jpg 那张/],
    [{ ...c, card_w: 630, card_h: 500 }, /写的卡片图 630×500 和真实宽高 700×556 不一致/],
    [{ card: c.card! }, /要有 card 和卡片图真实宽高/],
  ] as [Card, RegExp][]) {
    const errors = cardErrors({ ...cards, 'shuto-edenfall': bad });
    assert.equal(errors.length, 1);
    assert.match(errors[0]!, want);
  }
});
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
test('渲染后每一页的卡片：登记了卡片宽高的输出登记值，没登记的旧卡照旧 630×500', { skip }, async () => {
  const size = new Map(Object.values(cards).filter((c) => c.card && c.card_w && c.card_h).map((c) => [c.card!, [String(c.card_w), String(c.card_h)]]));
  let known = 0, old = 0;
  for (const [path, html] of (await renderSite(join(gen, '..'))).html) {
    if (!html.includes('card-shot')) continue;
    for (const img of new JSDOM(html).window.document.querySelectorAll('.card-shot img')) {
      const want = size.get(img.getAttribute('src')!);
      if (want) known++; else old++;
      assert.deepEqual([img.getAttribute('width'), img.getAttribute('height')], want ?? ['630', '500'], `${path} 的 ${img.getAttribute('src')}：改 theme/partials/card.html`);
    }
  }
  assert.ok(known >= 11 && old > 1000, `登记过的 ${known} 张、旧卡 ${old} 张，检查可能没扫到`);
});
