// 有短评（做了详情页）、作者有公开封面的游戏，封面必须已存进本站素材（gen/covers.json），否则列表和详情页显示占位图（12-09 审查发现漏导 12 款）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const gen = join(import.meta.dirname, '../sites/nekoarcade.com/gen');
const covers = JSON.parse(readFileSync(join(gen, 'covers.json'), 'utf8')) as Record<string, { from: string }>;
const reviewed = new Set(readdirSync(join(gen, 'reviews')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));

test('做了详情页、有 cover_url 的游戏，封面已导进 gen/covers.json 且来源一致', () => {
  for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl'])
    for (const l of readFileSync(join(import.meta.dirname, '../catalog', f), 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const g = JSON.parse(l) as { id: string; cover_url?: string };
      if (!reviewed.has(g.id) || !g.cover_url) continue;
      assert.equal(covers[g.id]?.from, g.cover_url, `${g.id} 的封面没导或已过期：跑 npm run covers（要连得上引擎），再 npm run build`);
    }
});
