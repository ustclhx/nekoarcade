// ASTRA Arcade 单页（12-27 主人批准事项 424）：外链不嵌入，共用检查在 test/outlink-page.ts。
// playastraarcade.com 是另一个无关的同名网站：正文写名字区分，不许加链接。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';
import { checkCards, checkDetail, checkRendered, LANGS, linksTo, page, site, type Game } from './outlink-page.ts';

const GAME: Game = {
  id: 'astra-arcade', name: 'ASTRA Arcade', official: 'https://astra-arcade.antonioleivag.chatgpt.site/',
  author: 'Antonio Leiva', authorUrl: '«待补：作者主页»', model: 'GPT-6.3 Astra', hub: '/gpt-6-3-astra-games', released: '2026-12-27',
  lists: ['', '/new', '/gpt-6-3-astra-games', '/vibe-coded-games'],
  touch: [], // «待补：按 evidence 逐行登记»
};
const NAMESAKE = 'playastraarcade.com';
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('ASTRA Arcade 详情页：三语外链官网、不嵌入、署名 Antonio Leiva、写明 AI 试玩；英日收录，中文 noindex；写名字区分同名站', () => {
  checkDetail(GAME);
  for (const prefix of Object.values(LANGS)) assert.ok(page(`${prefix}/games/${GAME.id}`).body.includes(NAMESAKE), `${prefix}/games/${GAME.id} 正文要说明 ${NAMESAKE} 是另一个网站`);
});
test('ASTRA Arcade 卡片：英日首页、新收录、Astra、Vibe coded 第 1 页都有，链站内详情页，没有「站内直玩」小标，手机小标只在 mobile=yes 时出', () => checkCards(GAME));
test('ASTRA Arcade 渲染后：没有播放器和 iframe；首屏大按钮去官网；出站链接都是新标签、noopener noreferrer；没有链接指向同名站', { skip }, () => {
  checkRendered(GAME, rendered!.html);
  for (const prefix of Object.values(LANGS)) assert.deepEqual(linksTo(rendered!.html.get(`${prefix}/games/${GAME.id}`)!, NAMESAKE), [], `${prefix}/games/${GAME.id}：${NAMESAKE} 是无关的同名站，只写名字，去掉链接`);
});
test('同名站检查拦得住本域、子域、大小写、结尾带点、省略协议的写法，只写名字和名字相似的不误报', () => {
  for (const u of ['https://playastraarcade.com/', 'https://www.playastraarcade.com/a', 'HTTPS://PlayAstraArcade.com', 'https://playastraarcade.com./a', '//playastraarcade.com/a']) assert.equal(linksTo(`<a href="${u}">x</a>`, NAMESAKE).length, 1, u);
  for (const h of ['<p>playastraarcade.com</p>', '<a href="https://notplayastraarcade.com/">x</a>', `<a href="${GAME.official}">x</a>`]) assert.deepEqual(linksTo(h, NAMESAKE), [], h);
});
