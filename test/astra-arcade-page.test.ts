// ASTRA Arcade 单页（12-27 主人批准事项 424）：外链不嵌入，共用检查在 test/outlink-page.ts。
// 作者原帖写的是 GPT-6 Astra，不是 GPT-6.3 Astra：不归 /gpt-6-3-astra-games，三语页面和卡片都不出现 6.3。
// playastraarcade.com 是另一个无关的同名网站：正文写名字区分，不许加链接。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';
import { checkCards, checkDetail, checkModels, checkRendered, LANGS, linksTo, page, site, type Game } from './outlink-page.ts';

const same = (t: string) => ({ en: t, ja: t, zh: t });
const GAME: Game = {
  id: 'astra-arcade', name: 'ASTRA Arcade', official: 'https://astra-arcade.antonioleivag.chatgpt.site/',
  author: 'Antonio Leiva', authorUrl: 'https://x.com/antonioleivag', model: 'GPT-6 Astra', released: '2026-12-27',
  lists: ['', '/new', '/vibe-coded-games'], never: /6\.3/,
  // 触屏按钮只是看到（†），没有逐个试；Last Signal 靠鼠标瞄准，要电脑键鼠
  touch: [
    ['W A D Space Esc S R M', { en: 'No touch buttons', ja: 'タッチ用ボタンなし', zh: '没有触屏按钮' }],
    ['A D Space R X S P H', same('<span class="nowrap">← →</span> FLIP <span class="nowrap">JUMP †</span>')],
    ['A D Space S Esc R H M', same('<span class="nowrap">← → ▾ ↯ †</span>')],
    ['W A S D Space E Q Esc', { en: 'Needs a mouse and keyboard', ja: 'マウスとキーボードが必要', zh: '需要鼠标和键盘' }],
    ['W A S D E Esc Shift', { en: 'None; the game asks for a keyboard', ja: 'なし（キーボードが必要との表示）', zh: '没有，游戏写明要键盘' }],
    ['W A S D Space Shift E', same('<span class="nowrap">▲ ◀ ▼ ▶</span> DASH THROW <span class="nowrap">SUPER †</span>')],
  ],
};
const NAMESAKE = 'playastraarcade.com';
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('ASTRA Arcade 详情页：三语外链官网、不嵌入、署名 Antonio Leiva、写明 AI 试玩；英日收录，中文 noindex；写名字区分同名站', () => {
  checkDetail(GAME);
  for (const prefix of Object.values(LANGS)) assert.ok(page(`${prefix}/games/${GAME.id}`).body.includes(NAMESAKE), `${prefix}/games/${GAME.id} 正文要说明 ${NAMESAKE} 是另一个网站`);
});
test('ASTRA Arcade 卡片：英日首页、新收录、Vibe coded 第 1 页都有，链站内详情页，没有「站内直玩」小标，手机小标只在 mobile=yes 时出', () => checkCards(GAME));
test('Astra 页只收作者写明用 GPT-6.3 Astra 做的：ASTRA Arcade 写的是 GPT-6 Astra，不归这一页，三语页面和卡片都不出现 6.3', () => {
  const rows = new Map(['en', 'ja'].flatMap((l) => readFileSync(join(site, `../../catalog/catalog-${l}.jsonl`), 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x) as { id: string; model: string })).map((r) => [r.id, r]));
  for (const f of readdirSync(join(site, 'gen/reviews'))) {
    const id = f.slice(0, -5), { group } = JSON.parse(readFileSync(join(site, 'gen/reviews', f), 'utf8')) as { group?: string[] };
    if (group?.includes('astra')) assert.match(rows.get(id)!.model, /GPT-6\.3 Astra(?![\w-])/, `${id}：收录表 model 没写 GPT-6.3 Astra，从 gen/reviews/${f} 的 group 去掉 astra`);
  }
  assert.doesNotMatch(readFileSync(join(site, 'gen/reviews', `${GAME.id}.json`), 'utf8'), /6\.3/, '作者写的是 GPT-6 Astra，文案不许写 6.3');
  for (const prefix of Object.values(LANGS)) {
    const { meta, body } = page(`${prefix}/games/${GAME.id}`);
    const { ui: _ui, related: _related, ...own } = meta.content;
    assert.doesNotMatch(JSON.stringify([meta.title, meta.description, own, body]), /6\.3/, `${prefix}/games/${GAME.id}`);
    assert.ok(!(page(`${prefix}/gpt-6-3-astra-games`).meta.content.cards as { id?: string; title: string }[]).some((c) => c.title === GAME.name), `${prefix}/gpt-6-3-astra-games 不该有 ${GAME.name}`);
  }
});
test('ASTRA Arcade 卡片：三语列表和英日筛选索引里模型都显示 GPT-6 Astra，标题、短评、模型不出现 6.3', { skip }, () => checkModels(GAME, rendered!.html));
test('ASTRA Arcade 渲染后：没有播放器和 iframe；首屏大按钮去官网；出站链接都是新标签、noopener noreferrer；没有链接指向同名站', { skip }, () => {
  checkRendered(GAME, rendered!.html);
  for (const prefix of Object.values(LANGS)) assert.deepEqual(linksTo(rendered!.html.get(`${prefix}/games/${GAME.id}`)!, NAMESAKE), [], `${prefix}/games/${GAME.id}：${NAMESAKE} 是无关的同名站，只写名字，去掉链接`);
});
// 操作表里拆行的写法（设计验收退回）：每个按键要和它后面的动作开头、每个 † 要和它前面的字，写在同一个 nowrap 组里；
// 一组只放一个操作，不许把整格包成一组（手机上会把表格撑宽）
function splitGroups(html: string): string[] {
  const errors: string[] = [];
  const table = [...new JSDOM(html).window.document.querySelectorAll('table')].find((t) => /^(Touch|タッチ|触屏)$/.test(t.rows[0]?.cells[2]?.textContent?.trim() ?? ''));
  if (!table) return ['没找到操作表'];
  for (const row of [...table.rows].slice(1)) {
    const where = row.cells[0]!.textContent!.trim();
    for (const code of row.cells[1]!.querySelectorAll('code')) {
      const group = code.closest('.nowrap');
      const after = group ? group.innerHTML.slice(group.innerHTML.lastIndexOf('</code>')).replace(/<[^>]*>/g, '') : '';
      if (!/[\p{L}]/u.test(after)) errors.push(`${where} 的 ${code.textContent}：按键和后面的动作要包进同一个 <span class="nowrap">`);
    }
    for (const cell of [...row.cells].slice(1)) {
      for (const g of cell.querySelectorAll('.nowrap')) if (/[,、，]/.test(g.textContent!)) errors.push(`${where} 的「${g.textContent}」：一组只放一个操作，组与组之间要能换行`);
      const grouped = [...cell.querySelectorAll('.nowrap')].map((g) => g.textContent!.match(/[^\s†]\s*†/g)?.length ?? 0).reduce((a, b) => a + b, 0);
      if (grouped !== (cell.textContent!.match(/†/g)?.length ?? 0)) errors.push(`${where} 的「${cell.textContent}」：† 要和前面的字包进同一个 <span class="nowrap">`);
    }
  }
  return errors;
}
test('ASTRA Arcade 操作表：三语每一行，按键和动作、† 和前面的字都不拆行，组与组之间能换行', { skip }, () => {
  for (const prefix of Object.values(LANGS)) assert.deepEqual(splitGroups(rendered!.html.get(`${prefix}/games/${GAME.id}`)!), [], `${prefix}/games/${GAME.id}`);
});
test('拆行检查拦得住：按键没包、按键和动作分开、† 掉在组外、整格包成一组', () => {
  const N = (s: string) => `<span class="nowrap">${s}</span>`;
  const errors = (cell: string, touch = '') => splitGroups(`<table><tr><th>Game</th><th>Keys</th><th>Touch</th></tr><tr><td>G</td><td>${cell}</td><td>${touch}</td></tr></table>`).length;
  const ok = `${N('<code>S</code> brake †')}, ${N('<code>Space</code> hold')} and release`;
  assert.equal(errors(ok, `FLIP ${N('JUMP †')}`), 0);
  assert.equal(errors(N('<code>E</code> OVERDRIVE')), 0);
  for (const bad of ['<code>S</code> brake', `${N('<code>S</code>')} brake`, `${N('<code>S</code> brake')} †`, N('<code>S</code> brake, <code>R</code> restart')]) assert.equal(errors(bad), 1, bad);
  assert.equal(errors(ok, 'FLIP JUMP †'), 1);
});
test('同名站检查拦得住本域、子域、大小写、结尾带点、省略协议的写法，只写名字和名字相似的不误报', () => {
  for (const u of ['https://playastraarcade.com/', 'https://www.playastraarcade.com/a', 'HTTPS://PlayAstraArcade.com', 'https://playastraarcade.com./a', '//playastraarcade.com/a']) assert.equal(linksTo(`<a href="${u}">x</a>`, NAMESAKE).length, 1, u);
  for (const h of ['<p>playastraarcade.com</p>', '<a href="https://notplayastraarcade.com/">x</a>', `<a href="${GAME.official}">x</a>`]) assert.deepEqual(linksTo(h, NAMESAKE), [], h);
});
