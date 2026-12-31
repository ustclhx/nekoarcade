// Ridgeline MTB 单页（12-31 主人批准事项 495）：外链不嵌入（官网没有公开源码、许可和嵌入说明），共用检查在 test/outlink-page.ts。
// 官网没写作者和 Codex：正文要如实写明，并链到作者本人还能打开的 Reddit 帖子；r/CodexGameDev 那条的作者名已显示「已删除」，页面不链它。
// 官网 7 条赛道只实测了 3 条，联机和手柄没试，都要写明；排行榜昵称的事不写进页面。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';
import { checkCards, checkDetail, checkModels, checkRendered, LANGS, linksTo, page, rowOf, sectionOf, site, type Game } from './outlink-page.ts';

const OFFICIAL = 'https://ridgeline-mtb.com/';
const GAME: Game = {
  id: 'ridgeline-mtb', name: 'Ridgeline MTB', official: OFFICIAL,
  author: 'u/Chipatama', authorUrl: 'https://www.reddit.com/user/Chipatama/', model: 'OpenAI Codex', released: '2026-12-31',
  lists: ['', '/new', '/vibe-coded-games'],
  // 2026-12-31 模拟屏（390×844）上看到的触屏操作；没核对的写「—」，不在这里登记
  touch: [
    ['W ↑', { en: 'Automatic', ja: '自動', zh: '自动' }],
    ['A D ← →', { en: 'Drag, lower left', ja: '左下をドラッグ', zh: '左下角拖动' }],
    ['S ↓', { en: 'Hold BRAKE', ja: 'BRAKEを長押し', zh: '按住 BRAKE' }],
    ['Space', { en: 'Hold JUMP, then release', ja: 'JUMPを長押しして離す', zh: '按住 JUMP 再松开' }],
    ['J L', { en: 'Drag sideways', ja: '左右にドラッグ', zh: '左右拖动' }],
    ['Esc', { en: 'Pause icon, top right', ja: '右上のポーズボタン', zh: '右上角暂停按钮' }],
  ],
};
const POST = 'https://www.reddit.com/r/playmygame/comments/1yoamye/i_built_a_downhill_mtb_game_and_need_actual/';
const MADE_H2 = { en: 'How Ridgeline MTB was made', ja: 'Ridgeline MTBはどう作られたか', zh: 'Ridgeline MTB 是怎么做出来的' };
const RIDDEN = ['Red Ridge', 'Pine Forest', 'Morro do Sol'], OTHERS = ['Val di Sole', 'Leogang', 'Fort William', 'Ares Rift'];
const langs = Object.entries(LANGS) as [keyof typeof LANGS, string][];
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
const htmlOf = (prefix: string) => marked.parse(page(`${prefix}/games/${GAME.id}`).body, { async: false });

test('Ridgeline MTB 详情页：三语外链官网、不嵌入、署名 u/Chipatama、写明 AI 试玩；英日收录，中文 noindex', () => {
  checkDetail(GAME);
  const row = rowOf(GAME.id);
  assert.deepEqual([row.source_url, row.mobile, row.scores], [undefined, 'yes', { fun: 4, polish: 5, mobile: 4, ai_use: 4 }]);
  const frames = JSON.parse(readFileSync(join(site, '../../catalog/frame-urls.json'), 'utf8')).urls as { id: string }[];
  assert.ok(!frames.some((f) => f.id === GAME.id), '外链页不登记站内框地址');
});
test('Ridgeline MTB 如实写明：7 条赛道实测了其中 3 条，联机没试，官网没写作者和 Codex；不提排行榜昵称', () => {
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, { meta, body } = page(path);
    for (const t of [...RIDDEN, ...OTHERS]) assert.ok(body.includes(t), `${path}：官网的 7 条赛道要列全，少了 ${t}`);
    assert.match(meta.content.lead, { en: /seven trails; we rode three/, ja: /7コースのうち、3コースを試遊/, zh: /7 条赛道，我们实测了其中三条/ }[l], `${path} 简介要写明实测了其中三条`);
    assert.match(body, { en: /didn't race anyone/, ja: /対戦はしていません/, zh: /没有实际联机/ }[l], `${path}：联机没试，要写明`);
    const made = sectionOf(htmlOf(prefix), MADE_H2[l]);
    assert.match(made.text, { en: /official site doesn't name the author or mention Codex/, ja: /公式サイトには作者名もCodexの記載もない/, zh: /官网没有写作者是谁，也没有提到 Codex/ }[l], path);
    for (const u of [GAME.authorUrl, POST]) assert.ok(made.links.some((a) => a[1] === u), `${path} 这一节要链到 ${u}`);
    assert.doesNotMatch(body, /leaderboard|ランキング|排行榜|CodexGameDev/i, path);
  }
});

// 赛道表只有三列（390 宽不横滑就能看全），帧率并在成绩那一列，用时、最高速度、平均帧率各占一行。
// 长度、落差、跳台、成绩、时速、帧率连同单位各自写在一个 nowrap 组里，组与组之间能换行
const GROUP = /\d+:\d+\.\d+|\d+分\d+秒\d+|\d+ 分 [\d.]+ 秒|[\d,.]+ ?(?:km\/h|km|FPS|jumps?|个跳台|か所|米|m)(?![\w/])/g;
function splitGroups(html: string): string[] {
  const errors: string[] = [], rows = [...new JSDOM(html).window.document.querySelectorAll('tr')].filter((r) => RIDDEN.includes(r.cells[0]!.textContent!.trim()));
  if (rows.map((r) => r.cells[0]!.textContent!.trim()).join() !== RIDDEN.join()) errors.push(`赛道表要正好有 ${RIDDEN.join('、')} 三行`);
  for (const r of rows) {
    const cells = [...r.cells].slice(1), want = [3, 3];
    if (cells.length !== want.length) errors.push(`${r.cells[0]!.textContent}：赛道表要正好三列，现在 ${r.cells.length} 列；帧率写进成绩那一列，多一列手机上看不到`);
    if (cells[1]?.querySelectorAll('br').length !== 2) errors.push(`${r.cells[0]!.textContent}：成绩那一列要用 <br> 分成用时、最高速度、平均帧率三行`);
    for (const br of r.querySelectorAll('br')) br.replaceWith('\n'); // 不然上一行的单位和下一行的字连在一起，认不出数字组
    cells.forEach((cell, i) => {
      const where = `${r.cells[0]!.textContent} 的「${cell.textContent}」`;
      const groups = cell.textContent!.match(GROUP) ?? [], kept = [...cell.querySelectorAll('.nowrap')].map((g) => g.textContent!);
      if (groups.length !== want[i]) errors.push(`${where}：要有 ${want[i]} 组数字，现在认出 ${groups.length} 组`);
      for (const k of kept) if ((k.match(GROUP) ?? []).length !== 1) errors.push(`${where}：「${k}」一个 nowrap 里只放一组，组与组之间要能换行`);
      groups.forEach((g, j) => { if (!kept[j]?.includes(g)) errors.push(`${where}：「${g}」会被拆成两行，写成 <span class="nowrap">${g}</span>`); });
    });
  }
  return errors;
}
test('Ridgeline MTB 赛道表：三语的每组数字和单位不拆行，组与组之间能换行；漏了一组或整格包成一组都拦得住', () => {
  for (const [, prefix] of langs) {
    const html = htmlOf(prefix), path = `${prefix}/games/${GAME.id}`;
    assert.deepEqual(splitGroups(html), [], `${path}：改 gen/reviews/${GAME.id}.json 再 npm run build`);
    const table = /<table>(?:(?!<\/table>)[^])*Red Ridge[^]*?<\/table>/.exec(html)![0];
    const spans = table.match(/<td[^>]*>[^]*?<\/td>/g)!.flatMap((c) => c.match(/<span class="nowrap">[^<]*<\/span>/g) ?? []);
    assert.equal(spans.length, 18, path);
    for (const s of new Set(spans)) assert.notDeepEqual(splitGroups(html.replace(s, s.replace(/<[^>]*>/g, ''))), [], `${path}：「${s}」去掉 nowrap 要拦住`);
    const fourCols = html.replace(/<br>((?:(?!<br>|<\/td>)[^])*FPS<\/span>)<\/td>/g, '</td><td>$1</td>');
    assert.notEqual(fourCols, html);
    assert.ok(splitGroups(fourCols).some((e) => e.includes('要正好三列')), `${path}：帧率又单独成一列要拦住`);
    const whole = html.replace(/(<td>Red Ridge<\/td>\s*<td>)([^]*?)(<\/td>)/, (_, a: string, b: string, c: string) => `${a}<span class="nowrap">${b.replace(/<[^>]*>/g, '')}</span>${c}`);
    assert.notEqual(whole, html);
    assert.notDeepEqual(splitGroups(whole), [], `${path}：整格包成一组要拦住，窄屏会撑宽表格`);
  }
});

test('Ridgeline MTB 卡片：英日首页、新收录、Vibe coded 第 1 页都有，链站内详情页，没有「站内直玩」小标，有手机小标', () => checkCards(GAME));
test('Ridgeline MTB 卡片：三语列表和英日筛选索引里模型都显示 OpenAI Codex', { skip }, () => checkModels(GAME, rendered!.html));
test('Ridgeline MTB 渲染后：页面里没有 iframe；首屏大按钮去官网；出站链接都是新标签、noopener noreferrer；官网链接不带参数；英日互相 hreflang 加 x-default，中文不进站点地图和 llms.txt', { skip }, () => {
  checkRendered(GAME, rendered!.html);
  const base = 'https://nekoarcade.com', self = `/games/${GAME.id}`;
  for (const [l, prefix] of langs) {
    const path = `${prefix}${self}`, html = rendered!.html.get(path)!;
    assert.doesNotMatch(html, /<iframe/i, `${path}：页面里不许有 iframe`);
    assert.deepEqual([...new Set(linksTo(html, 'ridgeline-mtb.com'))], [OFFICIAL], `${path}：官网链接只用 ${OFFICIAL}，不带参数`);
    const seo = seoOf(html);
    assert.deepEqual(seo.canonical, [`${base}${path}`], path);
    assert.deepEqual(seo.hreflang.sort(), l === 'zh' ? [] : [`en ${base}${self}`, `ja ${base}/ja${self}`, `x-default ${base}${self}`], path);
    assert.equal(rendered!.sitemap.includes(`<loc>${base}${path}</loc>`), l !== 'zh', path);
    assert.equal(rendered!.llms.includes(`${base}${path}`), l !== 'zh', path);
  }
});
