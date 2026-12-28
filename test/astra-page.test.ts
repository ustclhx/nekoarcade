import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { pageFile, pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';
import { sectionOf } from './outlink-page.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (file: string) => readFileSync(file, 'utf8');
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
type Card = { href: string; score: string; external: boolean; basis: string; source?: string; source_text?: string };
type Meta = {
  title: string; description: string; noindex: boolean;
  content: { h1: string; tab: string; translation_of?: string; cards: Card[]; models?: { name: string; href: string }[]; tools?: { topics: { href: string }[] }; pagination?: { pages: { href: string }[] } };
};
const page = (pages: string, path: string) => parsePage(read(join(pages, pageFile(path)))).meta as Meta;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const PATH = '/gpt-6-3-astra-games';
// 首页的标题、H1、描述不能因为加模型页被改动（和 main 上一致）
const firstPages = JSON.parse(read(join(import.meta.dirname, 'fixtures/directory-first-pages.json'))) as Record<string, { title: string; description: string; h1: string }>;
const fixture = JSON.parse(read(join(import.meta.dirname, 'fixtures/astra-game.json')));

// 照引擎（GeFeiSites src/core/langs.ts alternatesOf、render.ts sitemap）的规则：
// 去掉 site.json languages 里的语言前缀后路径相同（没写 translation_of）就是同一页；noindex 的页不进 hreflang 也不进站点地图
const languages = JSON.parse(read(join(site, 'site.json'))).settings.languages as { code: string; path?: string }[];
const langOf = (path: string) => languages.find((l) => l.path && (path === l.path || path.startsWith(`${l.path}/`))) ?? languages.find((l) => !l.path)!;
const strip = (path: string) => { const p = langOf(path).path; return p ? path.slice(p.length) || '/' : path; };
const allPages = (pages: string) => readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => ({ path: pagePath(f), meta: page(pages, pagePath(f)) }));
const hreflangOf = (pages: string, path: string) => {
  const list = allPages(pages).filter((p) => !p.meta.noindex && strip(p.path) === strip(path));
  return list.length < 2 || !list.some((p) => p.path === path) ? [] : list.map((p) => `${langOf(p.path).code} ${p.path}`).sort();
};
const sitemapOf = (pages: string) => new Set(allPages(pages).filter((p) => !p.meta.noindex).map((p) => p.path));

test('三语 Astra 页都生成：英日进站点地图、互相 hreflang，中文排除在两者之外；标题描述不超长；首页不变', () => {
  const pages = join(site, 'pages');
  assert.deepEqual(languages.map((l) => [l.code, l.path ?? '']), [['en', ''], ['ja', '/ja'], ['zh-CN', '/zh']], 'site.json 的语言设置变了，先核对 hreflang 规则');
  const sitemap = sitemapOf(pages);
  for (const [lang, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}${PATH}`;
    const meta = page(pages, path);
    assert.equal(meta.content.tab, 'astra', `${path} 顶部要高亮 Astra 标签`);
    assert.equal(meta.content.translation_of, undefined, `${path} 靠同一路径配对语言版本，不写 translation_of`);
    assert.ok(meta.title.length <= 60, `${path} 的 title 有 ${meta.title.length} 个字，最多 60`);
    assert.ok(meta.description.length <= 160, `${path} 的 description 有 ${meta.description.length} 个字，最多 160`);
    assert.equal(sitemap.has(path), lang !== 'zh', `${path}：英日要进站点地图，中文不进`);
    assert.deepEqual(hreflangOf(pages, path), lang === 'zh' ? [] : [`en ${PATH}`, `ja /ja${PATH}`], `${path} 的 hreflang 应只有英日两版互相指`);
  }
  assert.match(page(pages, PATH).title, /GPT-6\.3 Astra Games/);
  assert.equal(page(pages, PATH).content.h1, 'Games Made with GPT-6.3 Astra');
  assert.match(page(pages, `/ja${PATH}`).title, /GPT-6\.3 Astra ゲーム/);
  for (const path of ['/', '/ja', '/zh']) {
    const meta = page(pages, path);
    assert.deepEqual({ title: meta.title, description: meta.description, h1: meta.content.h1 }, firstPages[path], `${path} 的标题、描述、H1 不能改`);
  }
});

// 事项 436：正文最后补一节 Astra Worlds 72 小时挑战赛（英日，中文页不加）。主人只批准加这一节：
// 标题、描述、H1、导语、列表名、FAQ、原有正文都和 test/fixtures/astra-page-436.json（改动前 main 291fc9e）一致，卡片只多 Blind Crest 一张
const CHALLENGE = 'https://community.openai.com/t/community-challenge-build-a-playable-world-with-gpt-6-3-astra/1441068';
const WORLDS = 'https://gpt-6-3-astra-worlds.openai.chatgpt.site';
// 参赛与否以官方画廊为准（2026-12-28 查过全部 980 个过审作品）：本站收录的只有这两款。SHUTO / EDENFALL 链同语言详情页和画廊，BLACK RAIN 只链画廊。
// 正文整节锁在 fixtures/astra-page-436.json 的 challenge 里：多写一款参赛、获奖都会报错；要改先核实，再两处一起改
const ENTRIES = [
  { name: 'SHUTO / EDENFALL', detail: '/games/shuto-edenfall', gallery: `${WORLDS}/projects/world-51f1ee380c06b9ecf310cb5c90355818aec8adf8` },
  { name: 'BLACK RAIN | Requiem', gallery: `${WORLDS}/projects/world-3175669b1a02232e0113aa7f080a1e5bdc2760ff` },
];
const SECTION = {
  '/gpt-6-3-astra-games': { h2: 'The Astra Worlds 72-hour challenge', link: 'gallery entry', item: (n: string) => `${n} (gallery entry)` },
  '/ja/gpt-6-3-astra-games': { h2: 'Astra Worlds 72時間チャレンジ', link: '公式ギャラリー', item: (n: string) => `${n}（公式ギャラリー）` },
};
// 把正文放进带站点样式的网页，只取看得见的内容：元素自己或上级带 hidden、display:none、visibility:hidden、opacity:0 的都不算，注释也不算
const css = read(join(site, 'theme/style.css'));
function visibleParts(body: string) {
  const { window } = new JSDOM(`<style>${css}</style><main class="prose">${marked.parse(body, { async: false })}</main>`);
  const main = window.document.querySelector('main')!;
  const shown = (e: Element) => {
    if (window.getComputedStyle(e).visibility !== 'visible') return false; // visibility 会继承，下级可以改回可见
    for (let p: Element | null = e; p; p = p.parentElement) { const c = window.getComputedStyle(p); if (c.display === 'none' || c.opacity === '0') return false; }
    return true;
  };
  const textOf = (root: Element) => {
    const walk = window.document.createTreeWalker(root, 4 /* 文字 */);
    let out = '';
    while (walk.nextNode()) if (shown(walk.currentNode.parentElement!)) out += walk.currentNode.nodeValue;
    return out.replace(/\s+/g, ' ').trim();
  };
  return {
    text: textOf(main),
    heads: [...main.querySelectorAll('h1, h2, h3, h4, h5, h6')].map(textOf).filter(Boolean),
    links: [...main.querySelectorAll('a[href]')].filter(shown).map((a) => a.getAttribute('href')!),
  };
}
// 中文专题两条：不加挑战赛一节（标题写了这场挑战赛，或链到社区原帖、挑战赛官网）；看得见的正文和审定的一致
const zhBody = (JSON.parse(read(join(import.meta.dirname, 'fixtures/astra-page-zh-436.json'))) as { body: string }).body;
function zhErrors(body: string): string[] {
  const { text, heads, links } = visibleParts(body), want = visibleParts(zhBody), errors: string[] = [];
  const signs = [...heads.filter((t) => /astra\s*worlds|72\s*小时.*挑战/i.test(t)), ...links.filter((u) => [CHALLENGE, WORLDS].some((w) => u.toLowerCase().startsWith(w)))];
  if (signs.length) errors.push(`挑战赛一节只加在英日页，中文页不加：${signs.join('、')}`);
  if (text !== want.text || links.join('\n') !== want.links.join('\n')) errors.push('正文和审定的不一致：参赛、获奖先到官方画廊核实，再同时改 gen/src/zh 和 test/fixtures/astra-page-zh-436.json');
  return errors;
}
test('中文 Astra 专题：没有挑战赛一节，看得见的正文和审定的一致', () => {
  assert.deepEqual(zhErrors(parsePage(read(join(site, 'pages', pageFile(`/zh${PATH}`)))).body), [], `/zh${PATH}`);
});
test('中文 Astra 专题的检查：藏起来的内容和注释不误拦；加一节、加链接、普通段落写获奖都报错', () => {
  const part = `<h2>Astra Worlds 72 小时挑战赛</h2><p><a href="${WORLDS}/gallery">官方画廊</a></p>`;
  for (const [name, extra] of Object.entries({
    注释: '<!-- ## Astra Worlds -->',
    '带 hidden 属性': '<h2 hidden>Astra Worlds 72 小时挑战赛</h2>',
    '上级带 hidden 属性': `<div hidden>${part}</div>`,
    'display:none 容器': `<div style="display:none"><section>${part}</section></div>`,
    'visibility:hidden 容器': `<div style="visibility:hidden">${part}</div>`,
    'opacity:0 容器': `<div style="opacity:0">${part}</div>`,
    '站点样式里 display:none 的类': `<div class="loader">${part}</div>`,
  })) assert.deepEqual(zhErrors(`${zhBody}\n\n${extra}\n`), [], `${name}：不该拦`);
  const section = /挑战赛一节只加在英日页/, text = /正文和审定的不一致/;
  for (const [extra, ...want] of [
    ['## astra worlds 挑战\n\nBlind Crest 获奖。', section, text],
    [`[画廊](${WORLDS.toUpperCase()}/gallery)`, section, text],
    [`<div style="visibility:hidden"><div style="visibility:visible">${part}</div></div>`, section, text],
    ['Blind Crest 赢得了 astra worlds', text],
  ] as [string, ...RegExp[]][]) {
    const errors = zhErrors(`${zhBody}\n\n${extra}\n`);
    assert.equal(errors.length, want.length, extra);
    want.forEach((w, k) => assert.match(errors[k]!, w, extra));
  }
});
test('Astra 页英日正文最后有 Astra Worlds 挑战赛一节，链到社区原帖和站内详情页；页面其余部分一字不改', () => {
  const pages = join(site, 'pages');
  const was = JSON.parse(read(join(import.meta.dirname, 'fixtures/astra-page-436.json'))) as Record<string, { title: string; description: string; h1: string; lead: string; grid_label: string; faq: unknown; cards: string[]; body: string; challenge: string }>;
  const released = new Set((JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[]).flatMap((b) => b.ids));
  for (const [path, want] of Object.entries(was)) {
    const { meta, body } = parsePage(read(join(pages, pageFile(path)))) as { meta: Record<string, any>; body: string };
    const { h1, lead, grid_label, faq, cards } = meta.content;
    assert.deepEqual({ title: meta.title, description: meta.description, h1, lead, grid_label, faq }, { title: want.title, description: want.description, h1: want.h1, lead: want.lead, grid_label: want.grid_label, faq: want.faq }, `${path}：主人不许改标题、描述、H1、导语、列表名、FAQ`);
    const mine = `${path.slice(0, -PATH.length)}/games/blind-crest`;
    assert.deepEqual((cards as Card[]).map((c) => c.href).filter((h) => h !== mine), want.cards, `${path}：原有卡片和顺序不动`);
    assert.equal(cards.length, want.cards.length + 1, `${path}：只多 Blind Crest 一张`);
    assert.ok(body.trim().startsWith(`${want.body}\n\n## `), `${path}：原有正文一字不改，新的一节接在后面`);
    assert.equal(body.trim().slice(want.body.length).trim(), want.challenge, `${path}：挑战赛一节和审定的正文不一致。参赛、获奖先到官方画廊核实，再同时改 gen/src 和 test/fixtures/astra-page-436.json 的 challenge`);
    assert.doesNotMatch(want.challenge, /Blind Crest/i, `${path}：Blind Crest 没有参赛`);
    for (const e of ENTRIES) if (e.detail) assert.ok(released.has(e.detail.slice('/games/'.length)), `${e.detail}：只链已放开收录的详情页`);
  }
});

test('Astra 页渲染后的挑战赛一节：参赛条目正好是 SHUTO / EDENFALL 和 BLACK RAIN | Requiem，全部链接和名单一致', { skip: engineAvailable ? false : `找不到引擎代码 ${engineDir}` }, async () => {
  const { html } = await renderSite(site);
  for (const [path, { h2, link, item }] of Object.entries(SECTION)) {
    const prefix = path.slice(0, -PATH.length);
    const { items, links } = sectionOf(html.get(path)!, h2);
    assert.deepEqual(items, ENTRIES.map((e) => item(e.name)), `${path} 的参赛条目`);
    const entryLinks = ENTRIES.flatMap((e) => [...(e.detail ? [[e.name, prefix + e.detail]] : []), [link, e.gallery]]);
    assert.deepEqual(links.filter(([, u]) => u.includes('/projects/') || u.includes('/games/')), entryLinks, `${path} 的参赛链接`);
    assert.deepEqual(links.map(([, u]) => u), [CHALLENGE, `${WORLDS}/guidelines`, `${WORLDS}/gallery`, ...entryLinks.map(([, u]) => u), '#grid-h'], `${path} 这一节的全部链接`);
  }
});

// 隔离样例：在临时目录复制生成器和收录表，去掉真实的 Astra 游戏，换成 n 款假游戏再生成，不碰真实收录表
const tmp = mkdtempSync(join(tmpdir(), 'neko-astra-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
function build(name: string, games: { play: Record<string, unknown>; review: Record<string, unknown> }[], mutate?: (gen: string) => void) {
  const repo = join(tmp, name);
  const gen = join(repo, 'sites/nekoarcade.com/gen');
  cpSync(join(root, 'catalog'), join(repo, 'catalog'), { recursive: true });
  cpSync(join(site, 'gen'), gen, { recursive: true });
  // 这里换了一套假游戏，列表页内容必然变：固定日期管的是真实站点，这些场景不带
  writeFileSync(join(gen, 'pinned-dates.json'), '{}\n');
  mkdirSync(join(repo, 'sites/nekoarcade.com/games'), { recursive: true });
  if (existsSync(join(site, 'games/games.json'))) cpSync(join(site, 'games/games.json'), join(repo, 'sites/nekoarcade.com/games/games.json'));
  const removed = new Set<string>();
  for (const f of readdirSync(join(gen, 'reviews'))) {
    if (JSON.parse(read(join(gen, 'reviews', f))).group?.includes('astra')) { rmSync(join(gen, 'reviews', f)); removed.add(f.slice(0, -5)); }
  }
  // 去掉的 Astra 游戏也从收录批次里拿掉（放开收录的必须有详情页）
  const batchFile = join(repo, 'catalog/index-batches.json');
  const batchData = JSON.parse(read(batchFile)) as { batches: { ids: string[] }[] };
  batchData.batches = batchData.batches.map((b) => ({ ...b, ids: b.ids.filter((id) => !removed.has(id)) })).filter((b) => b.ids.length);
  writeFileSync(batchFile, JSON.stringify(batchData));
  for (const { play, review } of games) {
    appendFileSync(join(repo, 'catalog/catalog-en.jsonl'), `${JSON.stringify(play)}\n`);
    writeFileSync(join(gen, 'reviews', `${play.id}.json`), JSON.stringify(review));
  }
  mutate?.(gen);
  const r = spawnSync(process.execPath, [join(gen, 'build.ts')], { encoding: 'utf8' });
  return { ok: r.status === 0, error: r.stderr, pages: join(repo, 'sites/nekoarcade.com/pages') };
}
const fake = (n: number, change: Record<string, unknown> = {}) => Array.from({ length: n }, (_, i) => {
  const id = `astra-fixture-${String(i + 1).padStart(2, '0')}`;
  return { play: { ...fixture.play, id, title: `Astra Fixture ${i + 1}`, url: `${fixture.play.url}/${id}`, ...change }, review: fixture.review };
});
// 首页的模型入口：英文、日文在搜索和筛选工具条里（专题链接），中文仍是「按模型找」
const modelLinks = (meta: Meta) => (meta.content.tools ? meta.content.tools.topics : meta.content.models)?.map((m) => m.href);
const SOURCE = /https?:\/\/\S+/.exec(fixture.play.model_evidence)![0];

test('手写页面（gen/src）里还有占位：生成报错，写明是哪个文件', () => {
  const { ok, error } = build('src-hole', [], (gen) => appendFileSync(join(gen, `src/ja${PATH}.md`), '\n«待补：挑战赛说明»\n'));
  assert.ok(!ok);
  assert.match(error, /gen\/src\/ja\/gpt-6-3-astra-games\.md 还有占位/);
});

test('0 款 Astra 游戏：三语页照常生成、空列表、不分页；首页不出「按模型找」', () => {
  const { ok, error, pages } = build('zero', []);
  assert.ok(ok, error);
  for (const prefix of Object.values(LANGS)) {
    const meta = page(pages, `${prefix}${PATH}`);
    assert.deepEqual(meta.content.cards, []);
    assert.equal(meta.content.pagination, undefined);
    assert.ok(!existsSync(join(pages, pageFile(`${prefix}${PATH}/page/2`))));
    const home = page(pages, prefix || '/');
    if (prefix === '/zh') assert.equal(home.content.models, undefined, '只有一个模型有游戏时首页不显示按模型找');
    else assert.deepEqual(modelLinks(home), [`${prefix}/claude-games`], '没有 Astra 游戏时工具条不放 Astra 专题链接');
  }
});

test('1 款 Astra 游戏（没详情页、没试玩）：卡片外链作者页、不显示编辑分、标出作者原帖来源；首页出现 Astra 入口', () => {
  const games = fake(1);
  const { ok, error, pages } = build('one', games);
  assert.ok(ok, error);
  for (const [lang, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}${PATH}`;
    const { cards, pagination } = page(pages, path).content;
    assert.equal(cards.length, 1, path);
    assert.equal(pagination, undefined, `${path} 只有一页时不该有翻页导航`);
    assert.deepEqual(cards[0], { ...cards[0], href: games[0].play.url, external: true, score: '', basis: ui[lang].basis_author, source: SOURCE, source_text: ui[lang].source_post }, path);
    assert.deepEqual(modelLinks(page(pages, prefix || '/')), [`${prefix}/claude-games`, `${prefix}${PATH}`]);
  }
  // 来源链接只给没试玩的 Astra 卡片，别的卡片不变
  assert.ok(page(pages, '/claude-games').content.cards.every((c) => c.source === undefined));
});

test('没试玩的卡片：没有玩家评论和评分写「来自作者原帖」，有玩家声音才写「作者和玩家」', () => {
  const none = build('voice-none', fake(1, { community: { rating: null, rating_count: 0, comments_count: 0, sources: [] } }));
  const some = build('voice-some', fake(1, { community: { rating: null, rating_count: 0, comments_count: 3, sources: [] } }));
  assert.ok(none.ok, none.error);
  assert.ok(some.ok, some.error);
  for (const [lang, prefix] of Object.entries(LANGS)) {
    assert.equal(page(none.pages, `${prefix}${PATH}`).content.cards[0].basis, ui[lang].basis_author, lang);
    assert.equal(page(some.pages, `${prefix}${PATH}`).content.cards[0].basis, ui[lang].basis_collected, lang);
  }
});

test('49 款 Astra 游戏：分两页，第一页 48 张，第二页 1 张、不收录、带页码', () => {
  const { ok, error, pages } = build('many', fake(49));
  assert.ok(ok, error);
  for (const [lang, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}${PATH}`;
    const first = page(pages, path);
    const second = page(pages, `${path}/page/2`);
    assert.equal(first.content.cards.length, 48);
    assert.equal(second.content.cards.length, 1);
    assert.deepEqual(first.content.pagination?.pages.map((p) => p.href), [path, `${path}/page/2`]);
    assert.equal(first.noindex, lang === 'zh');
    assert.equal(second.noindex, true, '页码页不收录');
    assert.ok(second.title.includes(ui[lang].page_number.replace('{n}', '2')), second.title);
  }
});

test('Astra 游戏缺出处或打不开时生成报错，并说明怎么改', () => {
  const review = (change: Record<string, unknown>) => ({ review: { ...fixture.review, ...change } });
  const cases: [string, Record<string, unknown>, RegExp][] = [
    ['gpt-6-astra', { model: 'GPT-6 Astra' }, /写明 GPT-6\.3 Astra/],
    ['no-model', { model: 'GPT-6.3' }, /写明 GPT-6\.3 Astra/],
    ['astral', { model: 'GPT-6.3 Astral' }, /写明 GPT-6\.3 Astra/],
    ['astra-x', { model: 'GPT-6.3 Astra-X' }, /写明 GPT-6\.3 Astra/],
    ['no-source', { model_evidence: '作者说用了 GPT-6.3 Astra' }, /没有 https 开头的出处网址/],
    ['http-source', { model_evidence: '“Made with GPT-6.3 Astra” — http://example.com/post' }, /没有 https 开头的出处网址/],
    ['no-url', { url: '' }, /不是 https 开头的绝对网址/],
    ['http-url', { url: 'http://example.com/game' }, /不是 https 开头的绝对网址/],
    ['relative-url', { url: '/games/astra' }, /不是 https 开头的绝对网址/],
    ['broken', { status: 'broken' }, /状态是 broken/],
    ['skipped', { status: 'skipped' }, /状态是 skipped/],
    ['mp4', { url: 'https://example.com/clip.mp4' }, /是录屏/],
    ['webm', { url: 'https://example.com/clip.webm' }, /是录屏/],
    ['mov', { url: 'https://example.com/clip.MOV' }, /是录屏/],
    ['youtube', { url: 'https://www.youtube.com/watch?v=abc' }, /是录屏/],
    ['youtu-be', { url: 'https://youtu.be/abc' }, /是录屏/],
    ['x-video', { url: 'https://x.com/someone/status/123/video/1' }, /是录屏/],
    ['twitter-video', { url: 'https://twitter.com/someone/status/123/video/1' }, /是录屏/],
  ];
  for (const [name, change, message] of cases) {
    const { ok, error } = build(name, fake(1, change));
    assert.ok(!ok, `${name} 应该报错`);
    assert.match(error, message, name);
  }
  // 短评里的展示名不算数：收录表 model 没写明 Astra，短评写了也报错
  const [game] = fake(1, { model: 'GPT-6.3' });
  const { ok, error } = build('review-model', [{ ...game, ...review({ model: 'GPT-6.3 Astra' }) }]);
  assert.ok(!ok, '短评 model 写了 Astra 但收录表没写，应该报错');
  assert.match(error, /收录表 model 写的是「GPT-6\.3」/);
});

// 头牌：短评 pin 按名次排在 Astra 页最前（12-20 事项 364：Strada 第 1 张，Aftershock、Swingverse 依次后移到第 2、3 张），都链站内详情页
const HEADS = [['strada-passo-sera', 1], ['aftershock', 2], ['swingverse', 3]] as const;
test('Astra 页三语前三张卡依次是 STRADA · Passo Sera、Aftershock、Swingverse，都链到站内详情页', () => {
  const pages = join(site, 'pages');
  const fix = `：检查 ${HEADS.map(([id, n]) => `gen/reviews/${id}.json 的 pin.astra 是 ${n}`).join('、')}，再 npm run build`;
  const link = '：卡片要链站内详情页，不外链作者站——这一款的 gen/reviews/<id>.json 要有 detail（有详情页的卡片自动链站内）';
  for (const prefix of Object.values(LANGS)) {
    const cards = page(pages, `${prefix}${PATH}`).content.cards;
    HEADS.forEach(([id, n], i) => {
      assert.equal(cards[i]?.href, `${prefix}/games/${id}`, `${prefix}${PATH} 第 ${n} 张卡应是 ${id} 的站内详情页 ${prefix}/games/${id}${fix}`);
      assert.equal(cards[i]?.external, false, `${prefix}${PATH} 第 ${n} 张卡 external 应为 false${link}`);
    });
  }
});

test('pin：按名次排在最前（名次小的在前），其余照常按分数；pin 只能写自己 group 里的页，名次不能重复', () => {
  const games = fake(4);
  games[3] = { ...games[3], review: { ...fixture.review, pin: { astra: 1 } } };
  games[1] = { ...games[1], review: { ...fixture.review, pin: { astra: 2 } } };
  const { ok, error, pages } = build('pin', games);
  assert.ok(ok, error);
  for (const prefix of Object.values(LANGS)) {
    assert.deepEqual(page(pages, `${prefix}${PATH}`).content.cards.map((c) => c.href), [games[3], games[1], games[0], games[2]].map((g) => g.play.url), prefix);
  }
  const wrong = fake(1);
  wrong[0] = { ...wrong[0], review: { ...fixture.review, pin: { claude: 1 } } };
  const bad = build('pin-wrong', wrong);
  assert.ok(!bad.ok, 'pin 写了不属于自己的页应报错');
  assert.match(bad.error, /pin 写了 claude，但 group 里没有/);
  const twice = fake(2).map((g) => ({ ...g, review: { ...fixture.review, pin: { astra: 1 } } }));
  const dup = build('pin-dup', twice);
  assert.ok(!dup.ok, '两款写了同一个名次应报错');
  assert.match(dup.error, /同一页的置顶名次不能重复/);
  const zero = fake(1);
  zero[0] = { ...zero[0], review: { ...fixture.review, pin: { astra: 0 } } };
  const z = build('pin-zero', zero);
  assert.ok(!z.ok, '名次写 0 应报错');
  assert.match(z.error, /写从 1 开始的名次/);
});
