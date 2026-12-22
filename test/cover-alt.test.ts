// 游戏封面图都要有替代文字（Bing 网址检查报首页 47 张图缺 alt）：卡片、「更多游戏」侧栏、详情页封面，模板渲染的和主题脚本画的都一样，
// 写 gen/ui.json 的 cover_alt（{t} 换成游戏名）。纯装饰的图标、占位图仍是 alt=""。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { engineAvailable, engineDir, renderSite, tagsOf } from '../sites/nekoarcade.com/gen/render.ts';

const site = join(import.meta.dirname, '..', 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(join(site, f), 'utf8');
const covers = JSON.parse(read('gen/covers.json')) as Record<string, { src: string; card?: string }>;
const coverSrc = new Set(Object.values(covers).flatMap((c) => [c.src, c.card].filter(Boolean) as string[]));
const ui = JSON.parse(read('gen/ui.json')) as Record<string, Record<string, string>>;

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('渲染后的每一页：游戏封面图（卡片、更多游戏、详情页封面）的 alt 都不为空', { skip }, () => {
  const bad: string[] = [];
  let seen = 0;
  for (const [path, html] of rendered!.html) {
    for (const img of tagsOf(html, ['img']).filter((t) => coverSrc.has(t.attrs.src ?? ''))) {
      seen++;
      if (!(img.attrs.alt ?? '').trim()) bad.push(`${path} 的 ${img.attrs.src}`);
    }
  }
  assert.ok(seen > 1000, `只找到 ${seen} 张封面图，检查是否认错了封面地址（gen/covers.json 的 src、card）`);
  assert.deepEqual(bad, [], `这些封面图 alt 是空的：卡片在 theme/partials/card.html 写 alt="{{ c.alt }}"，侧栏在 theme/partials/related.html 写 alt="{{ r.alt }}"，详情页在 detail.html 写 content.cover_alt；值由 gen/build.ts 的 coverAlt 按 gen/ui.json 的 cover_alt 生成`);
});

test('主题脚本画的卡片和收藏抽屉小图：alt 用页面带过去的 cover_alt（data-t-alt），不写死空字符串', () => {
  const js = read('theme/script.js');
  const imgs = [...js.matchAll(/'<img[^\n]*?width="(\d+)"/g)].map((m) => m[0]);
  assert.ok(imgs.length >= 2, 'theme/script.js 里找不到画卡片、抽屉小图的 <img>');
  for (const s of imgs) assert.match(s, /alt="' \+ esc\(T\('alt'\)\.replace\('\{t\}', g\.t\)\)/, `theme/script.js 里的封面 <img> 要写 alt="' + esc(T('alt').replace('{t}', g.t)) + '"：${s.slice(0, 80)}`);
});

test('渲染后的首页工具条和收藏抽屉模板带 data-t-alt（本语言的 cover_alt），脚本画卡片时才有 alt', { skip }, () => {
  // 脚本从 [data-tb]（首页工具条）和 template[data-sv]（收藏抽屉）读 data-t-alt；读不到就是空 alt
  for (const [path, html] of rendered!.html) {
    const l = path.startsWith('/ja') ? 'ja' : path.startsWith('/zh') ? 'zh' : 'en';
    for (const t of tagsOf(html).filter((t) => 'data-tb' in t.attrs || 'data-sv' in t.attrs))
      assert.equal(t.attrs['data-t-alt'], ui[l]!.cover_alt, `${path} 的 <${t.name}${'data-tb' in t.attrs ? ' data-tb' : ' data-sv'}> 要带 data-t-alt="{{ content.ui.cover_alt }}"（theme/directory.html、theme/partials/header.html）`);
  }
});
