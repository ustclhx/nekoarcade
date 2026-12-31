// Dice Party Royale 单页（2026-12-31 访客投稿）：站内直玩作者专门做的嵌入版（catalog/frame-urls.json 登记的地址），标题下另有去官网的按钮；
// 没有公开源码、没有公开许可，站内框走 gen/license.ts 的例外（主人逐款批准 + 作者同意嵌入的原话）。英日收录、中文不收录；写明 AI 试玩。
// 只介绍免费玩法：看得见的文字不许提虚拟货币、商城、内购和会员（saas总管 定）。
// 例外规则本身由 test/catalog-embed.test.ts 管，模型说法由 test/model-claims.test.ts 管，封面和卡片图宽高由 test/covers.test.ts 管。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';
import { HUMAN } from './claims.ts';
import { checkCards, checkModels, LANGS, ownCards, page, rowOf, sectionOf, site, touchColumn, UNCONFIRMED, type Game, type TouchRow } from './outlink-page.ts';

const OFFICIAL = 'https://diceparty.eu/play/?lang=en';
const EMBED = 'https://diceparty.eu/embed/?lang=en';
const GAME: Game = {
  id: 'dice-party-royale', name: 'Dice Party Royale', official: OFFICIAL, author: 'Where2Go LTD', authorUrl: 'https://where2go.bg/en', model: 'Claude Code', hub: '/claude-games', released: '2026-12-31',
  lists: ['', '/new', '/claude-games'], onsite: true,
  // 出处是 2026-12-31 的试玩和补充核查；键盘能用的只有 Esc（返回）
  touch: [
    ['', { en: 'Swipe or tap arrows', ja: 'スワイプか矢印をタップ', zh: '滑动或点箭头' }],
    ['≡ Auto Roll', { en: 'Tap bottom-left 3D dice', ja: '左下の3Dサイコロをタップ', zh: '点左下角 3D 骰子' }],
    ['', { en: 'Tap a glowing pawn', ja: '白く光ったコマをタップ', zh: '点发白光的棋子' }],
    ['', { en: 'Tap the icons', ja: 'アイコンをタップ', zh: '点对应图标' }],
    ['< Esc', { en: 'Tap top-left `<`', ja: '左上の`<`をタップ', zh: '点左上角 `<`' }],
  ],
};
// 不许提的虚拟货币、商城、内购、会员（saas总管 2026-12-31 定），三语一起查
const MONEY = /\bcoins?\b|\bdiamonds?\b|\bshops?\b|\bstores?\b|\bVIP\b|in-app|purchases?\b|コイン|ダイヤ|ショップ|ストア|課金|購入|金币|钻石|商城|商店|内购|充值|会员/i;
const MADE_H2 = { en: 'How Dice Party Royale was made', ja: 'Dice Party Royaleはどう作られたか', zh: 'Dice Party Royale 是怎么做出来的' };
const TOOLS = ['Claude Code', 'ChatGPT', 'Google Gemini', 'FastWan2.2', 'ElevenLabs'];
const AI = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
const NO_LOGIN_ADS = { en: /no sign-in and no ads/, ja: /ログイン・広告なし/, zh: /不用登录、没有广告/ };
const PHONE_TIP = { en: 'On a phone, tap "Play on Official Site"', ja: 'スマホでは「公式サイトで遊ぶ」から', zh: '手机上请点「去官网玩」' };
const ALT = { en: 'Screenshot of Dice Party Royale', ja: 'Dice Party Royaleのゲーム画面', zh: 'Dice Party Royale 游戏画面' };
const ui = JSON.parse(readFileSync(join(site, 'gen/ui.json'), 'utf8')) as Record<string, Record<string, string>>;
const row = rowOf(GAME.id);
const game = () => (JSON.parse(readFileSync(join(site, 'games/games.json'), 'utf8')) as { id?: string; title: string; iframe_url: string }[]).filter((g) => g.title === row.title);
const langs = Object.entries(LANGS) as [keyof typeof LANGS, string][];

test('Dice Party Royale 详情页：三语站内直玩作者的嵌入版、署名 Where2Go LTD、写明 AI 试玩、没有登录和广告；英日收录，中文 noindex；H1 只写游戏名', () => {
  assert.match(game()[0]?.id ?? '', /^g_[a-z0-9]+$/, 'games.json 里这一款要有引擎游戏编号：先在引擎登记游戏，编号写回 games.json，再 npm run build');
  assert.deepEqual(game().map((g) => g.iframe_url), [EMBED], 'games.json 要正好有这一款，地址是 catalog/frame-urls.json 登记的嵌入页（不带 utm）');
  assert.deepEqual([row.url, row.source_url, row.license], [OFFICIAL, undefined, '无许可']);
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.deepEqual([meta.template, meta.kind, meta.noindex], ['game.html', 'game', l === 'zh'], path);
    assert.equal(meta.game_id, game()[0]!.id, `${path}：引擎编号写回 games.json 后要重新 npm run build`);
    if (l !== 'zh') assert.equal(c.modified, GAME.released);
    assert.deepEqual([c.g.url, c.play_label, c.single_play_link, c.h1], [OFFICIAL, ui[l]!.play_official, true, GAME.name], path);
    assert.deepEqual([c.g.author, c.g.author_url, c.g.model, c.g.source_url], [GAME.author, GAME.authorUrl, GAME.model, undefined], path);
    assert.ok(meta.title.length <= 60, `${path} 标题 ${meta.title.length} 字，不超过 60`);
    assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length} 字，不超过 160`);
    for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, 正文: `${c.lead} ${body}` })) for (const name of [GAME.name, GAME.model]) assert.ok(text.includes(name), `${path} 的${where}要有 ${name}`);
    assert.equal(c.crumb?.href, `${prefix}${GAME.hub}`, path);
    const all = [meta.title, meta.description, c.lead, c.embed_note, body].join('\n');
    assert.match(body, AI[l], `${path} 正文要写明是 AI 试玩`);
    assert.match(c.lead, NO_LOGIN_ADS[l], `${path} 简介要说明本页的版本没有登录和广告`);
    assert.ok(c.lead.includes(PHONE_TIP[l]), `${path}：简介（在 Play 按钮上面）要提示手机去官网玩（390 宽时本页的框只有 358×224，游戏缩到约 160 像素宽，点不准）`);
    assert.doesNotMatch(all, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe|utm_/i, `${path}：正文不手写 iframe，链接不带 utm`);
    assert.doesNotMatch(all, /\bMIT\b|open[- ]source game|オープンソースのゲーム|开源游戏/i, `${path}：没有公开源码，不能写成开源`);
    assert.doesNotMatch(meta.title, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
    assert.deepEqual(touchColumn(body), (GAME.touch as TouchRow[]).map(([k, cell]) => [k, cell === 'unconfirmed' ? UNCONFIRMED[l] : cell[l]]), `${path} 操作表的触屏列：只写实测到的，改了先改本文件的登记`);
  }
});

test('Dice Party Royale 怎么做出来的：三语都写全作者列出的工具，链到官网的 AI 说明页，写明游玩时不运行 AI', () => {
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`;
    const { text, links } = sectionOf(marked.parse(page(path).body, { async: false }), MADE_H2[l]);
    for (const t of TOOLS) assert.ok(text.includes(t), `${path}：作者的 AI 说明页列了 ${t}，这一节也要写`);
    for (const u of [GAME.authorUrl, 'https://diceparty.eu/ai/']) assert.ok(links.some((a) => a[1] === u), `${path} 这一节要链到 ${u}`);
    assert.match(text, { en: /No AI model runs while you play/, ja: /対局中にAIモデルは動いていません/, zh: /对局过程中不会运行 AI 模型/ }[l]);
  }
});

// 模式表最后一列（设计验收退回）：窄屏里「2 vs 2」「7 min」被拆成两行。对战人数、人数、时长连同单位各自写在一个 nowrap 组里，组与组之间能换行
const MODES = ['Classic', 'Rush', 'Bolt'];
const GROUP = /\d+\s*(?:vs|対|对)\s*\d+|(?:\d+\s*[–～~-]\s*)?\d+\s*(?:players?|min(?:utes?)?|人|分钟|分)/g;
const splitGroups = (html: string): string[] => {
  const errors: string[] = [], rows = [...new JSDOM(html).window.document.querySelectorAll('tr')].filter((r) => MODES.includes(r.cells[0]!.textContent!.trim()));
  if (rows.map((r) => r.cells[0]!.textContent!.trim()).join() !== MODES.join()) errors.push(`模式表要正好有 ${MODES.join('、')} 三行`);
  for (const r of rows) {
    if (r.cells.length !== 3) errors.push(`${r.cells[0]!.textContent} 这一行要保留三列`);
    const cell = r.cells[r.cells.length - 1]!, kept = [...cell.querySelectorAll('.nowrap')].map((g) => g.textContent!);
    const groups = cell.textContent!.match(GROUP) ?? [];
    if (groups.length < 2) errors.push(`${r.cells[0]!.textContent} 的「${cell.textContent}」：人数和时长至少各一组`);
    for (const k of kept) if ((k.match(GROUP) ?? []).length !== 1) errors.push(`「${k}」：一个 nowrap 里只放一组，组与组之间要能换行`);
    // 按顺序一一对上：每组都要整个落在自己的 nowrap 里
    groups.forEach((g, i) => { if (!kept[i]?.includes(g)) errors.push(`${r.cells[0]!.textContent} 的「${g}」会被拆成两行：写成 <span class="nowrap">${g}</span>`); });
  }
  return errors;
};
test('Dice Party Royale 模式表：三语的对战人数、人数、时长连同单位各自不拆行，组与组之间能换行', () => {
  assert.match(readFileSync(join(site, 'theme/style.css'), 'utf8'), /\.nowrap\{white-space:nowrap\}/);
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, html = marked.parse(page(path).body, { async: false });
    assert.deepEqual(splitGroups(html), [], `${path}：改 gen/reviews/${GAME.id}.json 再 npm run build`);
    // 反例：任意一组去掉 nowrap，或把整格包成一组，都要拦住
    const spans = html.match(/<span class="nowrap">[^<]*<\/span>/g)!.filter((s) => s.match(GROUP));
    assert.equal(spans.length, 7, path);
    for (const [i, s] of spans.entries()) {
      let n = -1;
      const bare = html.replace(/<span class="nowrap">([^<]*)<\/span>/g, (all, x: string) => (all.match(GROUP) && ++n === i ? x : all));
      assert.notDeepEqual(splitGroups(bare), [], `${path}：「${s}」去掉 nowrap 要拦住`);
    }
    const rush = { en: '1 vs 1 or 2 vs 2, 7 min', ja: '1対1か2対2、7分', zh: '1 对 1 或 2 对 2，7 分钟' }[l];
    const whole = html.replace(/(<td>Rush<\/td>\s*<td>[^]*?<\/td>\s*<td>)[^]*?(<\/td>)/, `$1<span class="nowrap">${rush}</span>$2`);
    assert.notEqual(whole, html);
    assert.notDeepEqual(splitGroups(whole), [], `${path}：整格包成一组也要拦住，窄屏会撑宽表格`);
  }
});

const visible = (html: string) => { const d = new JSDOM(html).window.document; d.querySelectorAll('script,style').forEach((e) => e.remove()); return (d.body.textContent ?? '').replace(/\s+/g, ' '); };
const noMoney = (where: string, text: string) => assert.doesNotMatch(text, MONEY, `${where}：只介绍免费玩法，不提虚拟货币、商城、内购和会员，改 gen/reviews/${GAME.id}.json`);
test('Dice Party Royale 看得见的文字：三语标题、描述、简介、说明、正文、短评都不提虚拟货币、商城、内购和会员', () => {
  const { blurb } = JSON.parse(readFileSync(join(site, `gen/reviews/${GAME.id}.json`), 'utf8')) as { blurb: Record<string, string> };
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, { meta, body } = page(path);
    for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, 简介: meta.content.lead, 说明: meta.content.embed_note, 正文: visible(marked.parse(body, { async: false })), 短评: blurb[l]! })) noMoney(`${path} 的${where}`, text);
  }
  for (const s of ['500 coins', 'Diamond', 'the Shop', 'VIP', 'コイン', 'ダイヤ', 'ショップ', '課金', '金币', '钻石', '商城', '内购']) assert.match(s, MONEY, `这条检查要拦得住「${s}」`);
  for (const s of ['coincidence', 'workshop', 'restored', 'sign-in']) assert.doesNotMatch(s, MONEY, `「${s}」不该误报`);
});

test('Dice Party Royale 卡片：英日首页、新收录、Claude 页第 1 页都有，链站内详情页，带「站内直玩」和手机小标', () => {
  assert.equal(row.mobile, 'yes');
  checkCards(GAME);
});

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
// 装上引擎的游戏模块再渲染，播放器地址才会按 game_id 填进去（线上就是这样）；要先普通渲染一次，引擎的模块解析才装好
const rendered = engineAvailable ? await (async () => { await renderSite(site); await import(pathToFileURL(join(engineDir, 'src/types/game/index.ts')).href); return renderSite(site); })() : undefined;
test('Dice Party Royale 卡片：三语列表和英日筛选索引里显示的模型一致', { skip }, () => checkModels(GAME, rendered!.html));
test('Dice Party Royale 卡片：访客看到的三语卡片和英日筛选索引都不提虚拟货币、商城、内购和会员', { skip }, () => {
  const check = (...a: Parameters<typeof ownCards> extends [unknown, ...infer R] ? R : never) => { for (const c of ownCards(GAME, ...a)) noMoney(`${c.where} 的卡片`, c.text); };
  check(rendered!.html);
  // 反例：只在渲染后的卡片或索引里多出禁词，也要拦住
  for (const [path, word] of [['/', '500 coins.'], ['/ja', 'コイン500枚'], ['/zh', '500 金币']] as const) {
    const d = new JSDOM(rendered!.html.get(path)!), a = d.window.document.querySelector(`article.card .card-title a[href$="/games/${GAME.id}"]`)!;
    a.closest('article')!.querySelector('.card-blurb')!.append(` ${word}`);
    assert.throws(() => check(new Map([...rendered!.html, [path, d.serialize()]])), new RegExp(`${path} 的卡片`), `${path} 卡片里的「${word}」要拦住`);
  }
  for (const l of ['en', 'ja'] as const) {
    const index = (x: 'en' | 'ja') => (JSON.parse(readFileSync(join(site, `data/catalog/${x}.json`), 'utf8')).value as { h: string; t: string; m: string; b: string }[]).map((r) => (x === l && r.h.endsWith(`/games/${GAME.id}`) ? { ...r, b: `${r.b} 500 coins.` } : r));
    assert.throws(() => check(rendered!.html, index), new RegExp(`${l}\\.json 的卡片`), `${l} 筛选索引里的禁词要拦住`);
  }
});
test('Dice Party Royale 渲染后：只有一个播放器、没有手写 iframe；标题下是去官网的实心按钮；封面真实宽高；出站链接都是新标签、noopener noreferrer；英日互相 hreflang 加 x-default', { skip }, () => {
  const cover = JSON.parse(readFileSync(join(site, 'gen/covers.json'), 'utf8'))[GAME.id] as { src: string };
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, html = rendered!.html.get(path)!;
    const d = new JSDOM(html).window.document;
    assert.equal(d.querySelectorAll('iframe').length, 0, `${path}：游戏框由引擎脚本点击后创建`);
    const frames = d.querySelectorAll('[data-gf-frame]');
    assert.equal(frames.length, 1, path);
    assert.equal(frames[0]!.getAttribute('data-gf-src'), EMBED, `${path}：播放器地址要等于 catalog/frame-urls.json 登记的嵌入页`);
    const img = frames[0]!.querySelector('img')!;
    assert.deepEqual([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')], [cover.src, '1200', '630'], `${path}：封面宽高要等于图片真实宽高（gen/covers.json 的 w、h）`);
    assert.equal(img.getAttribute('alt'), ALT[l], `${path}：封面替代文字要用这一页的语言`);
    const btn = d.querySelector('.d-head .d-out a')!;
    assert.deepEqual([btn.className, btn.getAttribute('href'), btn.textContent!.trim()], ['btn', OFFICIAL, `${ui[l]!.play_official} ↗`], path);
    // 网页上这一款自己的内容（标题区、播放区、正文、资料栏）也查一遍
    for (const s of ['.d-head', '.d-play', '.d-prose', '.d-facts']) for (const e of d.querySelectorAll(s)) noMoney(`${path} 网页的 ${s}`, visible(e.outerHTML));
    const out = [...d.querySelectorAll('.d-head a, .d-play a, .d-prose a, .d-facts a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    assert.ok(out.length >= 5, path);
    for (const a of out) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 的 ${a.getAttribute('href')}：正文里的写成 <a href="…" target="_blank" rel="noopener noreferrer">`);
    const base = 'https://nekoarcade.com', self = `/games/${GAME.id}`;
    assert.deepEqual(seoOf(html).hreflang.sort(), l === 'zh' ? [] : [`en ${base}${self}`, `ja ${base}/ja${self}`, `x-default ${base}${self}`], `${path} 的 hreflang`);
    assert.equal(rendered!.sitemap.includes(`<loc>${base}${path}</loc>`), l !== 'zh', `${path}：站点地图只收英日`);
    assert.equal(rendered!.llms.includes(`${base}${path}`), l !== 'zh', `${path}：llms.txt 只收英日`);
  }
});
