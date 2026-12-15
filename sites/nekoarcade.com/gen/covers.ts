// 把作者公开的封面图存成本站素材（不盗链别人的服务器，加载也稳）：node sites/nekoarcade.com/gen/covers.ts
// 封面里的标题在左侧时，covers.json 里给那一项加 "pos": "left"，卡片按左边取景，不裁掉标题。
// 只处理 reviews.json 里有、covers.json 里还没有的；结果写进 gen/covers.json（id → { src, from }），build.ts 优先用它。
// 作者换了封面（catalog 里 cover_url 变了）会重新传。
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { call } from '../../../../gefeisites-sites/scripts/lib/mcp.ts';

const here = dirname(new URL(import.meta.url).pathname);
const root = join(here, '..', '..', '..');
const reviews = Object.fromEntries(readdirSync(join(here, 'reviews')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), 1]));
const file = join(here, 'covers.json');
const covers = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, { src: string; from: string; pos?: string }>;
const plays = new Map<string, { cover_url?: string; title: string; author: string }>();
for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl']) {
  const p = join(root, 'catalog', f);
  if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split('\n')) if (l.trim()) { const g = JSON.parse(l); plays.set(g.id, g); }
}
let n = 0;
for (const id of Object.keys(reviews)) {
  const g = plays.get(id);
  const from = g?.cover_url ?? '';
  if (!from || (covers[id]?.from === from && /^\/_a\/cover-[a-z0-9-]+\.[0-9a-f]{10}\.(png|jpg|webp|gif|avif|svg)$/.test(covers[id]!.src))) continue;
  const ext = (/\.(png|jpe?g|webp|gif|avif|svg)(\?|$)/i.exec(from)?.[1] ?? 'png').toLowerCase().replace('jpeg', 'jpg');
  try {
    const r = await call<{ url: string }>('asset_put', { site: 'nekoarcade.com', url: from, name: `cover-${id}.${ext}`, note: `作者公开的封面：${g!.title}（${g!.author}），来源 ${from}` });
    covers[id] = { ...covers[id], src: r.url, from };
    n++;
    console.log(`已存 ${id}`);
  } catch (e) {
    console.error(`没存上 ${id}：${(e as Error).message.slice(0, 160)}`);
  }
}
writeFileSync(file, `${JSON.stringify(covers, null, 2)}\n`);
console.log(`新存 ${n} 张，共 ${Object.keys(covers).length} 张`);
