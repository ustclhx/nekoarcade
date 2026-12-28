// Blind Crest 单页（12-28 主人批准事项 436）：官网站内直玩（catalog/frame-urls.json 登记的地址），标题下另有去官网的按钮；
// 源码 MIT，只嵌入作者自己的官网，不自托管。正文要写 MIT、仓库、licenses.txt 和各素材署名；英日收录、中文不收录；写明 AI 试玩。
// 嵌入名单写错的各种情况由 test/strada-page.test.ts 管，模型说法由 test/model-claims.test.ts 管，封面和卡片图宽高由 test/covers.test.ts 管。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';
import { HUMAN } from './claims.ts';
import { checkCards, checkModels, LANGS, page, rowOf, sectionOf, site, touchColumn, UNCONFIRMED, type Game, type TouchRow } from './outlink-page.ts';

const OFFICIAL = 'https://blind-crest.zavrenn.workers.dev/';
const REPO = 'https://github.com/zavrenn/blind-crest';
const LICENSES = `${REPO}/blob/main/public/licenses.txt`;
const same = (t: string) => ({ en: t, ja: t, zh: t });
const GAME: Game = {
  id: 'blind-crest', name: 'Blind Crest', official: OFFICIAL, author: 'zavrenn', authorUrl: 'https://x.com/zavrenn', model: 'GPT-6.3 Astra', hub: '/gpt-6-3-astra-games', released: '2026-12-28',
  lists: ['', '/new', '/gpt-6-3-astra-games', '/vibe-coded-games', '/best'], onsite: true,
  // 模拟手机屏上直开官网试过的只有这几项，其余写「未确认」
  touch: [
    ['W ↑', same('GAS')],
    ['S ↓', same('BRAKE')],
    ['A D ← →', same('<span class="nowrap">‹ ›</span>')],
    ['Q E', { en: 'Slide between <span class="nowrap">‹ and ›</span>', ja: '<span class="nowrap">‹ と ›</span> の間を<span class="nowrap">スライド</span>', zh: '在 <span class="nowrap">‹ 和 ›</span> 之间滑动' }],
    ['Esc P', same('<span class="nowrap">Ⅱ</span>')],
    ['R', 'unconfirmed'],
    ['H', 'unconfirmed'],
    ['← →', 'unconfirmed'],
    ['Enter Space', same('QUICK RACE')], // 开赛
    ['Enter Space', 'unconfirmed'], // 跳过开场
    ['M', 'unconfirmed'],
    ['B', 'unconfirmed'],
    ['V', 'unconfirmed'],
    ['Esc', 'unconfirmed'],
  ],
};
// 素材清单（仓库 public/licenses.txt）要求的署名，三语都写在署名区：版权行照原文整句，链接按「看得见的文字 → 地址」核对
const CREDITS_H2 = { en: 'Credits and licenses', ja: 'クレジットとライセンス', zh: '署名和许可' };
const COPERNICUS = 'roduced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.';
const CREDIT_LINKS = [
  ['© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'],
  ['Open Database License (ODbL) 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/'],
  ['Poly Haven', 'https://polyhaven.com/license'],
  ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['licenses.txt', LICENSES],
];
const AI = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
const PHONE_TIP = { en: 'On a phone, tap "Play on Official Site" and turn it sideways.', ja: 'スマホでは「公式サイトで遊ぶ」から開き、横向きで', zh: '手机上请点「去官网玩」，把手机横过来' };
const PHONE_OK = /Phone OK|スマホOK/i;
const ui = JSON.parse(readFileSync(join(site, 'gen/ui.json'), 'utf8')) as Record<string, Record<string, string>>;
const row = rowOf(GAME.id);
const game = () => (JSON.parse(readFileSync(join(site, 'games/games.json'), 'utf8')) as { id?: string; title: string; iframe_url: string }[]).filter((g) => g.title === row.title);
const langs = Object.entries(LANGS) as [keyof typeof LANGS, string][];

test('Blind Crest 详情页：三语站内直玩官网、署名 zavrenn、写明 AI 试玩；英日收录，中文 noindex；H1 只写游戏名', () => {
  assert.deepEqual(game().map((g) => g.iframe_url), [OFFICIAL], 'games.json 要正好有这一款，地址是 catalog/frame-urls.json 登记的官网');
  assert.deepEqual([row.url, row.source_url, row.license], [OFFICIAL, REPO, 'MIT']);
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.deepEqual([meta.template, meta.kind, meta.noindex], ['game.html', 'game', l === 'zh'], path);
    assert.equal(meta.game_id, game()[0]!.id ?? '', `${path}：引擎编号写回 games.json 后要重新 npm run build`);
    if (l !== 'zh') assert.equal(c.modified, GAME.released);
    assert.deepEqual([c.g.url, c.play_label, c.single_play_link, c.h1], [OFFICIAL, ui[l]!.play_official, true, GAME.name], path);
    assert.deepEqual([c.g.author, c.g.author_url, c.g.model], [GAME.author, GAME.authorUrl, GAME.model], path);
    assert.deepEqual([c.g.source_url, c.g.source_text], [REPO, ui[l]!.source_code!.replace('{l}', 'MIT')], path);
    assert.ok(meta.title.length <= 60, `${path} 标题 ${meta.title.length} 字，不超过 60`);
    assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length} 字，不超过 160`);
    for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, 正文: `${c.lead} ${body}` })) for (const name of [GAME.name, GAME.model]) assert.ok(text.includes(name), `${path} 的${where}要有 ${name}`);
    assert.equal(c.crumb?.href, `${prefix}${GAME.hub}`, path);
    assert.ok(c.lead.includes(PHONE_TIP[l]), `${path}：简介（在 Play 按钮上面）要提示手机去官网、横屏玩（本页窄框里菜单会重叠、没有触屏按钮）`);
    const all = [meta.title, meta.description, c.lead, c.embed_note, body].join('\n');
    assert.match(body, AI[l], `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(all, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe/i, `${path}：正文不手写 iframe`);
    assert.doesNotMatch(meta.title, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
    if (row.mobile !== 'yes') assert.doesNotMatch(all, PHONE_OK, `${path}：mobile=${row.mobile}，不能写 Phone OK / スマホOK`);
    assert.deepEqual(touchColumn(body), (GAME.touch as TouchRow[]).map(([k, cell]) => [k, cell === 'unconfirmed' ? UNCONFIRMED[l] : cell[l]]), `${path} 操作表的触屏列：只写实测到的，改了先改本文件的登记`);
  }
});

test('Blind Crest 署名和许可：三语正文写 MIT、链到作者、仓库和 licenses.txt', () => {
  for (const [, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, { body } = page(path);
    assert.match(body, /\bMIT\b/, `${path} 要写明 MIT`);
    for (const u of [GAME.authorUrl, REPO, LICENSES]) assert.ok(body.includes(`href="${u}"`), `${path} 正文要链到 ${u}`);
  }
});

function checkCredits(l: keyof typeof LANGS, path: string, html: string) {
  const { text, links } = sectionOf(html, CREDITS_H2[l]);
  const fix = `照仓库 public/licenses.txt 补进 gen/reviews/${GAME.id}.json 的「${CREDITS_H2[l]}」一节（别处提到不算）`;
  assert.ok(text.includes(COPERNICUS), `${path} 署名区缺完整的 Copernicus 版权行：${fix}`);
  assert.ok(text.includes('OpenAI Sound'), `${path} 署名区缺 OpenAI Sound：${fix}`);
  for (const [name, href] of CREDIT_LINKS) assert.ok(links.some((a) => a[0] === name && a[1] === href), `${path} 署名区缺「${name}」→ ${href}：${fix}`);
}
// 自动检查环境没有引擎，先把正文转成网页核对一遍；装了引擎再核对最终网页
test('Blind Crest 署名区：三语都有完整的 Copernicus 版权行、© OpenStreetMap contributors 和 ODbL 1.0 链接，以及 Poly Haven、CC0、OpenAI Sound、licenses.txt', () => {
  for (const [l, prefix] of langs) { const path = `${prefix}/games/${GAME.id}`; checkCredits(l, path, marked.parse(page(path).body, { async: false })); }
});

test('Blind Crest 卡片：英日首页、新收录、Vibe coded 第 1 页都有，链站内详情页，带「站内直玩」小标，手机小标只在 mobile=yes 时出', () => checkCards(GAME));

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
// 装上引擎的游戏模块再渲染，播放器地址才会按 game_id 填进去（线上就是这样）；要先普通渲染一次，引擎的模块解析才装好
const rendered = engineAvailable ? await (async () => { await renderSite(site); await import(pathToFileURL(join(engineDir, 'src/types/game/index.ts')).href); return renderSite(site); })() : undefined;
test('Blind Crest 卡片：三语列表和英日筛选索引里显示的模型一致', { skip }, () => checkModels(GAME, rendered!.html));
test('Blind Crest 引擎渲染后的署名区：和上面同一套核对', { skip }, () => { for (const [l, prefix] of langs) checkCredits(l, `${prefix}/games/${GAME.id}`, rendered!.html.get(`${prefix}/games/${GAME.id}`)!); });
test('Blind Crest 渲染后：只有一个播放器、没有手写 iframe；标题下是去官网的实心按钮；封面真实宽高；出站链接都是新标签、noopener noreferrer；英日互相 hreflang 加 x-default', { skip }, () => {
  const cover = JSON.parse(readFileSync(join(site, 'gen/covers.json'), 'utf8'))[GAME.id] as { src: string; w: number; h: number };
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, html = rendered!.html.get(path)!;
    const d = new JSDOM(html).window.document;
    assert.equal(d.querySelectorAll('iframe').length, 0, `${path}：游戏框由引擎脚本点击后创建`);
    const frames = d.querySelectorAll('[data-gf-frame]');
    assert.equal(frames.length, 1, path);
    // 引擎编号要推一次草稿才有；有了编号，播放器地址必须是登记的官网
    if (game()[0]!.id) {
      assert.equal(frames[0]!.getAttribute('data-gf-src'), OFFICIAL, path);
      const img = frames[0]!.querySelector('img')!;
      assert.deepEqual([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')], [cover.src, String(cover.w), String(cover.h)], `${path}：封面宽高要等于图片真实宽高`);
      assert.equal(img.getAttribute('alt'), ui[l]!.cover_alt!.replace('{t}', GAME.name));
    }
    const btn = d.querySelector('.d-head .d-out a')!;
    assert.deepEqual([btn.className, btn.getAttribute('href'), btn.textContent!.trim()], ['btn', OFFICIAL, `${ui[l]!.play_official} ↗`], path);
    const out = [...d.querySelectorAll('.d-head a, .d-play a, .d-prose a, .d-facts a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    assert.ok(out.length >= 5, path);
    for (const a of out) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 的 ${a.getAttribute('href')}：正文里的写成 <a href="…" target="_blank" rel="noopener noreferrer">`);
    const base = 'https://nekoarcade.com', self = `/games/${GAME.id}`;
    assert.deepEqual(seoOf(html).hreflang.sort(), l === 'zh' ? [] : [`en ${base}${self}`, `ja ${base}/ja${self}`, `x-default ${base}${self}`], `${path} 的 hreflang`);
  }
});
