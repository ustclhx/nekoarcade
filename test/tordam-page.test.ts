// TORDAM 单页（12-27 主人批准事项 424）：外链不嵌入（官网响应头 x-frame-options: DENY），共用检查在 test/outlink-page.ts。
// 官网根路径是「Invitation only」，只有完整路径能玩：指向 tordam.pages.dev 的链接必须一字不差是 OFFICIAL。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';
import { checkCards, checkDetail, checkRendered, LANGS, linksTo, site, type Game } from './outlink-page.ts';

const OFFICIAL = 'https://tordam.pages.dev/bu7cxgtbff4g/';
const GAME: Game = {
  id: 'tordam', name: 'TORDAM', official: OFFICIAL,
  author: 'Higgsfield', authorUrl: 'https://x.com/higgsfield_ai', model: 'Claude Opus 5.6', hub: '/claude-games', released: '2026-12-27',
  lists: ['', '/new', '/claude-games', '/vibe-coded-games'],
  // 手机视口打开就是「请用电脑」的提示，没有触屏操作（2026-12-27 模拟屏实测）
  touch: ['W A S D', 'Space', 'C', 'J', 'K', 'R', 'F', 'Shift', 'E', 'Q', 'X', 'Esc', 'Tab', 'M', '1 2 3'].map((k) => [k, { en: 'None', ja: 'なし', zh: '没有' }]),
};
const wrongPath = (html: string) => linksTo(html, 'tordam.pages.dev').filter((u) => u !== OFFICIAL);
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('TORDAM 详情页：三语外链完整可玩地址、不嵌入、署名 Higgsfield、写明 AI 试玩；英日收录，中文 noindex', () => checkDetail(GAME));
test('TORDAM 卡片：英日首页、新收录、Claude、Vibe coded 第 1 页都有，链站内详情页，没有「站内直玩」小标，手机小标只在 mobile=yes 时出', () => checkCards(GAME));
test('TORDAM 渲染后：没有播放器和 iframe；首屏大按钮去官网；出站链接都是新标签、noopener noreferrer；tordam.pages.dev 只链完整可玩地址', { skip }, () => {
  checkRendered(GAME, rendered!.html);
  for (const prefix of Object.values(LANGS)) {
    const html = rendered!.html.get(`${prefix}/games/${GAME.id}`)!;
    assert.ok(linksTo(html, 'tordam.pages.dev').length > 0);
    assert.deepEqual(wrongPath(html), [], `${prefix}/games/${GAME.id}：根路径和别的路径打不开游戏，只能链 ${OFFICIAL}`);
  }
});
test('可玩地址检查拦得住根路径、别的路径、少了结尾斜杠、带参数、子域、省略协议的写法，完整地址和别的网站不误报', () => {
  for (const u of ['https://tordam.pages.dev', 'https://tordam.pages.dev/', 'https://tordam.pages.dev/bu7cxgtbff4g', 'https://tordam.pages.dev/other/', `${OFFICIAL}?ref=neko`, `${OFFICIAL}#a`, 'http://tordam.pages.dev/bu7cxgtbff4g/', 'https://a.tordam.pages.dev/bu7cxgtbff4g/', '//TORDAM.pages.dev/', 'https://tordam.pages.dev./'])
    assert.equal(wrongPath(`<a href="${u}">x</a>`).length, 1, u);
  for (const u of [OFFICIAL, 'https://nottordam.pages.dev/', 'https://example.com/?u=tordam.pages.dev', '/games/tordam']) assert.deepEqual(wrongPath(`<a href="${u}">x</a>`), [], u);
});
