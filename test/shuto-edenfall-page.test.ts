// SHUTO / EDENFALL 单页（12-26 主人批准事项 418）：作者没有公开许可，三语详情页只外链官网（新标签、noopener noreferrer），不站内嵌入、不镜像；
// spawn.co 上有仿作，页面不链也不提；署名作者 @TokenGremlin，不写得像官方页面；英日收录、中文不收录；写明 AI 试玩；
// 模型说法的强弱由 test/model-claims.test.ts 管，封面真实宽高由 test/covers.test.ts 管。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { hostIs, unlicensedRepo } from '../sites/nekoarcade.com/gen/license.ts';
import { HUMAN } from './claims.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const page = (path: string) => parsePage(read(join(site, 'pages', pageFile(path)))) as { meta: Record<string, any>; body: string };
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const ID = 'shuto-edenfall';
const NAME = 'SHUTO / EDENFALL';
const OFFICIAL = 'https://shuto-edenfall.tokengremlin.chatgpt.site/';
const cover = JSON.parse(read(join(site, 'gen/covers.json')))[ID] as { src: string; w: number; h: number };
const row = read(join(root, 'catalog/catalog-en.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((g) => g.id === ID);
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
// 只抄游戏内菜单或说明、没实测的操作要标 †，并在表下说明
const NOT_TESTED: Record<string, RegExp> = { en: /comes from the game's own menu or help text and we didn't test it/, ja: /†はゲーム内メニューや操作説明の記載によるもので、試していません/, zh: /† 表示据游戏内菜单或说明，未实测/ };
const PHONE_OK = /Phone OK|スマホOK/i;
// 链到 spawn.co 或其子域的地址，和写出来的网址、名字
const spawnLinks = (html: string) => [...new JSDOM(html).window.document.querySelectorAll('[href],[src],[action],[srcset]')]
  .flatMap((e) => ['href', 'src', 'action', 'srcset'].map((a) => e.getAttribute(a) ?? '')).filter(Boolean)
  .filter((u) => hostIs(/^\/\//.test(u.trim()) ? `https:${u.trim()}` : u.trim(), 'spawn.co'));
const SPAWN_TEXT = /spawn\.co|neverever/i;
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('SHUTO / EDENFALL 详情页：三语外链官网、不嵌入、署名 @TokenGremlin、写明 AI 试玩；英日收录，中文 noindex', () => {
  assert.equal(row.embed, 'no', '作者没有公开许可，embed 只能是 no');
  assert.ok(unlicensedRepo(row), 'license 要写「无许可」，改成 embed=yes 才会被拦住');
  assert.equal(row.source_url, undefined);
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.ok(!games.some((g) => g.title === row.title || /tokengremlin/i.test(g.iframe_url)), '不能进 games.json（站内玩）');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, '2026-12-26');
    assert.equal(c.g.url, OFFICIAL);
    assert.equal(c.play_label, ui[l]!.play_official);
    assert.equal(c.g.author, 'Token Gremlin');
    assert.match(c.g.author_url, /^https:\/\/x\.com\/TokenGremlin$/i);
    assert.equal(c.g.model, 'GPT-6.3 Astra');
    assert.match(c.g.model_src, /^https:\/\//, `${path}：模型出处要有网址`);
    assert.equal(c.crumb?.href, `${prefix}/gpt-6-3-astra-games`);
    assert.equal(c.h1, NAME, `${path}：H1 只写游戏名`);
    assert.ok(meta.title.length <= 60, `${path} 标题 ${meta.title.length} 字，不超过 60`);
    assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length} 字，不超过 160`);
    const all = [meta.title, meta.description, c.h1, c.lead, c.embed_note, body].join('\n');
    for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, 正文: `${c.lead} ${body}` }))
      for (const name of [NAME, 'GPT-6.3 Astra']) assert.ok(text.includes(name), `${path} 的${where}要有 ${name}`);
    assert.doesNotMatch(all, /shuto edenfall/i, `${path}：游戏名统一写 ${NAME}`);
    assert.ok(body.includes('@TokenGremlin') && body.includes(row.author_url), `${path} 正文要署名作者并链到作者主页`);
    assert.ok(body.includes('SHUTO / STUDIO'), `${path} 要写拍照模式`);
    assert.match(body, AI[l]!, `${path} 正文要写明是 AI 试玩`);
    assert.match(body, NOT_TESTED[l]!, `${path}：没实测的操作要标 † 并说明`);
    // 触屏只实测了 GAS 和打开 ☰ 菜单：其余写着按钮或菜单的格子都要带 †，不用「—」暗示没有入口（手柄那一行除外，整张表只写一次）
    const rows = body.split('\n').filter((x) => x.startsWith('| ')).map((x) => x.slice(2, -2).split(' | '));
    const touch = rows.slice(rows.findIndex((x) => /^(Touch|タッチ|触屏)$/.test(x[2] ?? '')) + 2);
    assert.equal(touch.length, 25, `${path}：操作表 24 个操作 + 手柄 1 行`);
    assert.match(touch[24]![0]!, /^(Gamepad|ゲームパッド|手柄)$/);
    for (const [name, , cell] of touch.slice(0, 24)) {
      assert.notEqual(cell, '—', `${path} 操作表「${name}」的触屏列：没有证据写「未确认」`);
      if (/BRK|DRIFT|◀|☰./.test(cell!)) assert.match(cell!, /†$/, `${path} 操作表「${name}」的触屏列没实测，要带 †`);
    }
    assert.doesNotMatch(all, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe|\bMIT\b|open[- ]source game|オープンソースのゲーム|开源游戏/i, `${path}：不嵌入，也不能写成开源`);
    assert.doesNotMatch(`${meta.title} ${c.h1}`, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
    if (row.mobile !== 'yes') assert.doesNotMatch(all, PHONE_OK, `${path}：mobile=${row.mobile}，不能写 Phone OK / スマホOK`);
    assert.doesNotMatch(all, SPAWN_TEXT, `${path}：不提 spawn.co 上的仿作`);
  }
});

test('SHUTO / EDENFALL 卡片：英日 Astra、Vibe coded、首页、新收录第 1 页都有，链站内详情页，没有「站内直玩」小标，手机小标只在 mobile=yes 时出', () => {
  for (const prefix of ['', '/ja'])
    for (const list of ['/gpt-6-3-astra-games', '/vibe-coded-games', '', '/new']) {
      const card = (page(`${prefix}${list}` || '/').meta.content.cards as Record<string, any>[]).find((c) => c.id === ID);
      assert.ok(card, `${prefix}${list || '/'} 第 1 页没有这一款`);
      assert.deepEqual([card.href, card.external, card.tags.on, !!card.tags.phone], [`${prefix}/games/${ID}`, false, false, row.mobile === 'yes'], `${prefix}${list || '/'}`);
    }
});

test('渲染后：没有播放器和 iframe；首屏大按钮去官网；出站链接都是新标签、noopener noreferrer；没有任何地址指向 spawn.co', { skip }, () => {
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const html = rendered!.html.get(path)!;
    const d = new JSDOM(html).window.document;
    assert.equal(d.querySelectorAll('iframe,[data-gf-frame],[data-gf-src]').length, 0, `${path}：不许有站内框`);
    assert.equal(d.querySelector('a.outshot')?.getAttribute('href'), OFFICIAL);
    assert.equal(d.querySelector('a.outshot .btn')?.textContent?.trim(), `${ui[l]!.play_official} ↗`);
    const img = d.querySelector('a.outshot img')!;
    assert.deepEqual([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')], [cover.src, String(cover.w), String(cover.h)], `${path}：封面宽高要等于图片真实宽高（gen/covers.json 的 w、h）`);
    assert.ok(img.getAttribute('alt')?.includes(NAME), `${path}：封面 alt 要有游戏名`);
    const out = [...d.querySelectorAll('.d-head a, .d-play a, .d-prose a, .d-facts a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    assert.ok(out.length >= 5, path);
    for (const a of out) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 的 ${a.getAttribute('href')}：正文里的写成 <a href="…" target="_blank" rel="noopener noreferrer">`);
    assert.deepEqual(spawnLinks(html), [], `${path}：spawn.co 上的是仿作，不许链过去`);
  }
});

test('spawn.co 检查拦得住本域、子域、大小写、结尾带点、省略协议的写法，名字相似的不误报', () => {
  for (const u of ['https://spawn.co/@neverever/shuto-edenfall-inspired', 'https://www.spawn.co/a', 'HTTPS://Play.SPAWN.co/a', 'https://spawn.co./a', '//spawn.co/a']) assert.equal(spawnLinks(`<a href="${u}">x</a>`).length, 1, u);
  for (const u of ['https://notspawn.co/a', 'https://spawn.co.example.com/a', 'https://example.com/?u=spawn.co', '/games/aftershock']) assert.deepEqual(spawnLinks(`<a href="${u}">x</a>`), [], u);
});
