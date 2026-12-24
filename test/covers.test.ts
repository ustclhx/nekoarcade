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
test('封面声明的宽高（covers.json 的 w、h）和素材真实尺寸一致；2026-12-24 起收录的详情页都要写', () => {
  for (const id of reviewed) {
    const r = JSON.parse(readFileSync(join(gen, 'reviews', `${id}.json`), 'utf8')) as { added: string; detail?: unknown };
    const c = covers[id];
    if (!c) continue;
    if (r.detail && r.added >= '2026-12-24') assert.ok(c.w && c.h, `${id}：gen/covers.json 要写封面的真实宽高 w、h，不写网页会声明成 630×500`);
    if (!c.w && !c.h) continue;
    const file = ['en', 'ja'].map((l) => join(import.meta.dirname, '../catalog/plays', l, id, 'cover.jpg')).find((f) => existsSync(f));
    assert.ok(file, `${id} 写了封面宽高：把传成素材的那张原件存到 catalog/plays/<en|ja>/${id}/cover.jpg`);
    const b = readFileSync(file);
    assert.ok(c.src.includes(`.${createHash('sha256').update(b).digest('hex').slice(0, 10)}.`), `${file} 不是 ${c.src} 那张：换成传上去的原件`);
    assert.deepEqual([c.w, c.h], jpegSize(b), `${id}：gen/covers.json 的 w、h 和图片真实宽高不一致`);
  }
});
