// STRADA · Passo Sera 单页（12-20 主人批准事项 364）：官网站内直玩（允许站内嵌入的官方地址名单），首屏另有「Play on Official Site」外链按钮（新标签、noopener noreferrer）；
// 署名原作者、附 MIT 源码；英日收录、中文不收录；Astra 和 Vibe coded 两个专题页第 1 张；原有已放开的详情页不被挤出各列表第 1 页。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { parse as parseHtml } from 'parse5';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const pages = join(site, 'pages');
const read = (f: string) => readFileSync(f, 'utf8');
const pageIn = (dir: string, path: string) => parsePage(read(join(dir, pageFile(path)))) as { meta: Record<string, any>; body: string };
const page = (path: string) => pageIn(pages, path);
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const ID = 'strada-passo-sera';
const covers = JSON.parse(read(join(site, 'gen/covers.json'))) as Record<string, { src: string }>;
const OFFICIAL = 'https://strada-passo-sera.lexn8.chatgpt.site/';
const REPO = 'https://github.com/Leonxlnx/Strada';
const row = read(join(root, 'catalog/catalog-en.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((g) => g.id === ID);
// 试玩是 AI 做的：写现有的 AI 试玩说法，不写人工实测、不自称真人
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
const HUMAN = /hand-tested|human (editor|tester)s? (played|tested)|we \(humans\)|人工实测|真人(试玩|实测)|人が実際に|人間が(遊|プレイ)/i;

test('STRADA 详情页：三语站内直玩官网、首屏有去官网的按钮、署名作者、附 MIT 源码、写明 AI 试玩；英日收录，中文 noindex', () => {
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.deepEqual(games.filter((g) => g.title === row.title).map((g) => g.iframe_url), [OFFICIAL], 'games.json 要有这一款，框架地址是官网（catalog/frame-urls.json 登记的地址）');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'game.html', `${path} 站内玩用 game.html`);
    assert.equal(meta.kind, 'game');
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, '2026-12-20', `${path}：放开日写进 content.modified`);
    assert.equal(c.g.url, OFFICIAL);
    assert.equal(c.play_label, ui[l]!.play_official, `${path}：按钮文字是「${ui[l]!.play_official}」（收录表 platform=官网）`);
    assert.equal(c.single_play_link, true, `${path}：首屏的官网按钮放在播放区下方，作者框不重复`);
    assert.equal(c.noreferrer, true, `${path}：去官网的链接加 noreferrer`);
    assert.equal(c.g.author, 'Leon Lin');
    assert.match(c.g.author_url, /^https:\/\//, `${path}：作者链到作者主页`);
    assert.equal(c.g.source_url, REPO);
    assert.equal(c.g.source_text, ui[l]!.source_code.replace('{l}', 'MIT'));
    assert.match(c.g.model_src, /^https:\/\//, `${path}：模型出处是作者原话`);
    assert.equal(c.crumb?.href, `${prefix}/gpt-6-3-astra-games`, `${path}：面包屑归在 Astra 分类`);
    assert.equal('badge' in c, l !== 'zh', `${path}：英日放开收录的带作者自取徽章，中文不带`);
    assert.match(body, AI[l]!, `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(`${meta.description} ${c.lead} ${body}`, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测或自称真人`);
    assert.doesNotMatch(body, /<iframe/i, `${path} 正文不手写 iframe`);
    const head = `${meta.title} ${c.h1}`;
    assert.match(head, /STRADA · Passo Sera|Strada Passo Sera/i, `${path}：Title 和 H1 要有游戏名`);
    assert.match(c.h1, /STRADA · Passo Sera|Strada Passo Sera/i);
    assert.match(meta.title, /GPT-6\.3 Astra/, path);
    // 设计师要求 H1 短：三语 H1 只留游戏名，模型和介绍在正文、信息卡和 <title>、描述里（搜索词靠 <title> 和描述保住）
    assert.equal(c.h1, 'STRADA · Passo Sera', `${path}：H1 只写游戏名`);
    assert.match(meta.description, /GPT-6\.3 Astra/, path);
    assert.doesNotMatch(head, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
    if (l !== 'zh') {
      assert.ok(meta.title.trim().length <= 60, `${path} 标题 ${meta.title.length}`);
      assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length}`);
    }
  }
});

test('STRADA：手机小标只在收录表 mobile=yes 时出（卡片和首页索引一致）；玩法只用 7 个固定分类', () => {
  for (const l of ['en', 'ja']) {
    const r = (JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as { id: string; on?: 1; ph?: 1 }[]).find((x) => x.id === ID)!;
    assert.ok(r, `data/catalog/${l}.json 要带上这一款`);
    assert.equal(r.on, 1, `${l} 索引：站内玩`);
    assert.equal(r.ph === 1, row.mobile === 'yes', `${l} 索引：手机小标只给 mobile=yes`);
  }
  for (const g of row.genres) assert.ok(['action', 'puzzle', 'arcade', 'sim', 'casual', 'roguelike', 'escape'].includes(g), g);
});

test('Vibe coded 专题页英日第 1 张是 STRADA，链站内详情页；其余照分数排、原有 12 张一张不少', () => {
  const was = JSON.parse(read(join(import.meta.dirname, 'fixtures/first-page-released.json'))) as Record<string, string[]>;
  for (const prefix of ['', '/ja']) {
    const path = `${prefix}/vibe-coded-games`;
    const cards = page(path).meta.content.cards as { href: string; external: boolean; score: string }[];
    assert.equal(cards[0]?.href, `${prefix}/games/${ID}`, `${path} 第 1 张应是 ${ID}：检查 gen/reviews/${ID}.json 的 pin.vibe 是 1`);
    assert.equal(cards[0]?.external, false);
    const pins = readdirSync(join(site, 'gen/reviews')).filter((f) => JSON.parse(read(join(site, 'gen/reviews', f))).pin?.vibe !== undefined).length;
    const rest = cards.slice(pins).map((c) => +c.score);
    assert.deepEqual(rest, [...rest].sort((a, b) => b - a), `${path}：头牌之后按分数从高到低`);
    assert.equal(cards.length, 12 + pins, `${path}：头牌不占按分数精选的 12 个位置`);
    assert.deepEqual(was[path]!.filter((id) => !cards.some((c) => c.href.endsWith(`/${id}`))), [], `${path}：原有的一张不少`);
  }
});

// 硬性要求（事项 364）：加这一款之前已放开收录、排在各列表第 1 页的详情页，加了以后仍在第 1 页（不被挤到 /page/2，也不被挤出不分页的精选列表）。
// 对照表 test/fixtures/first-page-released.json 是 main 上各列表第 1 页里的已放开详情页（事项 495 加 Ridgeline MTB 之前刷新，多了 Dice Party Royale）
test('原有已放开的详情页在首页、/new、各模型页和精选页都还在第 1 页', () => {
  const was = JSON.parse(read(join(import.meta.dirname, 'fixtures/first-page-released.json'))) as Record<string, string[]>;
  for (const [path, ids] of Object.entries(was)) {
    const on = new Set((page(path).meta.content.cards as { href: string }[]).map((c) => c.href.split('/').pop()));
    const lost = ids.filter((id) => !on.has(id));
    assert.deepEqual(lost, [], `${path} 第 1 页少了原来放开收录的 ${lost.join('、')}：列表排序（gen/build.ts 的 LIST）把它们挤出去了，加新卡不能挤掉已放开的详情页`);
  }
});

// 访客实际拿到的网页（引擎渲染）：首屏播放区下方的官网按钮
type El = { nodeName: string; tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: El[]; value?: string };
const attr = (e: El, n: string) => e.attrs?.find((a) => a.name === n)?.value;
function all(r: El, pick: (e: El) => boolean, out: El[] = []): El[] { for (const c of r.childNodes ?? []) { if (c.tagName && pick(c)) out.push(c); all(c, pick, out); } return out; }
const text = (e: El): string => (e.nodeName === '#text' ? e.value ?? '' : (e.childNodes ?? []).map(text).join(''));
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
// 播放器那项另装引擎的游戏模块再渲染一次（引擎线上就是这样按 game_id 填 data-gf-src）。
// 先渲染的 rendered 不装游戏模块，和 main 的对照表（onsite-detail-main.json）口径一致
const withGame = engineAvailable ? await (async () => { await import(pathToFileURL(join(engineDir, 'src/types/game/index.ts')).href); return renderSite(site); })() : undefined;
test('渲染后：三语页绑上引擎游戏编号，播放器地址是名单里批准的官网地址，页面里没有手写的 iframe；标题下就是实心的去官网按钮（新标签、noopener noreferrer），其他站内玩详情页仍是原来的描边「原页面」按钮', { skip }, () => {
  const approved = (JSON.parse(read(join(root, 'catalog/frame-urls.json'))).urls as { id: string; url: string }[]).find((f) => f.id === ID)!.url;
  assert.equal(approved, OFFICIAL);
  const rec = (JSON.parse(read(join(site, 'games/games.json'))) as { id?: string; title: string; iframe_url: string }[]).find((g) => g.title === row.title);
  const gid = rec?.id ?? '';
  assert.match(gid, /^g_[a-z0-9]+$/, 'games.json 里这一款要有引擎游戏编号：先在引擎推一次草稿，编号写回 games.json，再 npm run build');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    assert.equal(page(path).meta.game_id, gid, `${path} 的 game_id 要是引擎游戏编号`);
    const html = rendered!.html.get(path)!;
    assert.doesNotMatch(html, /<iframe/i, `${path}：游戏框由引擎脚本点击后创建，页面里不许有手写的 iframe`);
    const doc = parseHtml(html) as unknown as El;
    // 装了游戏模块的渲染：唯一的播放器 [data-gf-frame] 的地址就是名单批准的官网地址；封面写真实宽高 1200×675
    const gdoc = parseHtml(withGame!.html.get(path)!) as unknown as El;
    const frames = all(gdoc, (e) => attr(e, 'data-gf-frame') !== undefined);
    assert.equal(frames.length, 1, `${path}：页面里只有一个播放器`);
    assert.equal(attr(frames[0]!, 'data-gf-src'), approved, `${path}：播放器地址要等于 catalog/frame-urls.json 批准的官网地址`);
    const img = all(frames[0]!, (e) => e.tagName === 'img')[0]!;
    assert.deepEqual([attr(img, 'src'), attr(img, 'width'), attr(img, 'height')], [covers[ID].src, '1200', '675'], `${path}：播放区封面宽高要等于图片真实宽高（gen/covers.json 的 w、h）`);
    const out = all(doc, (e) => (attr(e, 'class') ?? '').split(/\s+/).includes('d-out'))[0];
    assert.ok(out, `${path}：标题下要有去官网的按钮（game.html 的 .d-out）`);
    const head = all(doc, (e) => (attr(e, 'class') ?? '').split(/\s+/).includes('d-head'))[0]!;
    assert.ok(all(head, (e) => e === out).length === 1, `${path}：去官网的按钮放在标题区里，不用滚到播放区下面`);
    const btn = all(out, (e) => e.tagName === 'a')[0]!;
    assert.equal(attr(btn, 'class'), 'btn', `${path}：官网按钮用实心主按钮`);
    assert.equal(attr(btn, 'href'), OFFICIAL);
    assert.equal(attr(btn, 'target'), '_blank');
    assert.equal(attr(btn, 'rel'), 'noopener noreferrer');
    assert.equal(text(btn).trim(), `${ui[l]!.play_official} ↗`);
    for (const a of all(doc, (e) => e.tagName === 'a' && attr(e, 'href') === OFFICIAL)) assert.equal(attr(a, 'rel'), 'noopener noreferrer', `${path} 去官网的每个链接都带 noreferrer`);
  }
  const other = parseHtml(rendered!.html.get('/games/due-shift')!) as unknown as El;
  const bar = all(other, (e) => (attr(e, 'class') ?? '').split(/\s+/).includes('stage-bar'))[0]!;
  const oldImg = all(parseHtml(withGame!.html.get('/games/due-shift')!) as unknown as El, (e) => e.tagName === 'img' && attr(e, 'src') === covers['due-shift'].src)[0]!;
  assert.deepEqual([attr(oldImg, 'width'), attr(oldImg, 'height')], ['630', '500'], '没记 w、h 的旧条目照原样输出 630×500');
  assert.equal(attr(all(bar, (e) => e.tagName === 'a')[0]!, 'class'), 'btn-line', '其他站内玩详情页的「原页面」按钮不变');
});

// 原有 17 款站内玩游戏的三语详情页：除了共用侧栏「更多游戏」（按分数取前 6，会随新卡变），网页输出和对照表逐字节一致。
// 对照表 test/fixtures/onsite-detail-main.json 记的是去掉 <aside class="related"> 之后整页 HTML 的 sha256 前 16 位。
// 2026-12-22 刷新（PR #48）：原表按 main b6e0e3d 和当时的引擎生成，引擎更新到 78770c1 后 main 上已对不上；PR #48 又有获准的共用主题改动
// （页头标签栏渐隐、收藏抽屉模板 data-t-alt、内联的 style.css）。按引擎 78770c1 + PR #48 重新生成，之后其他改动影响这些页面仍会报错
// 2026-12-23 事项 399：Lantern Inn 作者改名 Lemon Burrow、嵌入编号换成 21804134，只刷新这款三语三条
// 2026-12-26 事项 418：引擎更新到 49564083，网页里公共脚本的文件名编号变了（rt.8d648e5ee514.js → rt.b35914c56c92.js），main 上 51 条都对不上；逐页比过只差这一处，按新引擎重新生成
// 2026-12-31 刷新：引擎更新到 136796ae，#988 起网页不带开发注释、主题脚本文件名倒过来写（local.js → lacol.js），#976 改了公共脚本（rt.b35914c56c92.js → rt.138d253980e1.js），main 上 51 条都对不上；全部页面逐页比过只差这三处，按新引擎重新生成
// 2026-12-31 再刷新：theme/style.css 里 Space Grotesk 的许可说明改成 /*! 开头，引擎 #988 起才会留给访客；全部页面逐页比过只多这一句，仍用引擎 136796ae
test('原有 17 款站内玩详情页：去掉「更多游戏」侧栏后，三语网页输出和 main 逐字节一致', { skip }, () => {
  const want = JSON.parse(read(join(import.meta.dirname, 'fixtures/onsite-detail-main.json'))) as Record<string, string>;
  assert.equal(Object.keys(want).length, 51);
  for (const [path, hash] of Object.entries(want)) {
    const html = rendered!.html.get(path)!.replace(/<aside class="related"[\s\S]*?<\/aside>/, '').replace(/(<p class="[^"]*\bfoot-copy\b[^"]*">© )\d{4}(?= Neko Arcade<\/p>)/, '$12026'); // 页脚年份跟着日历走，按对照表那年（2026）算
    assert.equal(createHash('sha256').update(html).digest('hex').slice(0, 16), hash, `${path} 除「更多游戏」外的输出变了：站内玩详情页的模板（theme/game.html、partials）或数据改动影响了旧页面（页脚年份已统一按 2026 比，不是跨年造成的）`);
  }
});

// 隔离样例：复制收录表和生成器到临时目录，加一款假游戏再生成，不碰真实文件
const tmp = mkdtempSync(join(tmpdir(), 'neko-strada-'));
// 本文件开头等引擎渲染（顶层 await），根级 after 会在隔离样例跑完前就触发，所以在进程退出时再清
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
const LANG3 = (v: string) => ({ en: v, ja: v, zh: v });
const fakeGame = (id: string, play: Record<string, unknown> = {}, review: Record<string, unknown> = {}) => ({
  play: {
    id, title: `Frame Fixture ${id}`, author: 'fixture-author', author_url: 'https://example.com/', url: `https://example.org/${id}/`, platform: '官网', lang: 'en',
    model: 'Claude', model_evidence: '“Made with Claude” — https://example.com/post', embed: 'yes', embed_basis: 'owner_approved', embed_quote: '主人批准事项 999：测试站内直玩',
    embed_source: 'catalog/frame-urls.json', embed_evidence: '测试数据', license: 'MIT', source_url: `https://github.com/fixture/${id}`, frame_loads: 'yes', frame_loads_evidence: `2026-12-20 实测 https://example.org/${id}/ 能在 iframe 里加载`,
    cover_url: '', mobile: 'yes', played_at: null, play_minutes: 0, scores: null, status: 'ok', played: false, genres: ['action'], ...play,
  },
  review: {
    added: '2026-12-19', blurb: LANG3('Fixture.'),
    detail: { title: LANG3('Fixture - Neko Arcade'), description: LANG3('Fixture.'), h1: LANG3('Fixture'), lead: LANG3('Fixture.'), body: LANG3('Fixture.') }, ...review,
  },
});
type Row = Record<string, unknown> & { id: string };
function build(name: string, games: ReturnType<typeof fakeGame>[], frames: Record<string, unknown>[] = [], mutate?: (rows: Row[], list: { id: string; url: string }[]) => void) {
  const repo = join(tmp, name);
  const gen = join(repo, 'sites/nekoarcade.com/gen');
  cpSync(join(root, 'catalog'), join(repo, 'catalog'), { recursive: true });
  cpSync(join(site, 'gen'), gen, { recursive: true });
  writeFileSync(join(gen, 'pinned-dates.json'), '{}\n');
  mkdirSync(join(repo, 'sites/nekoarcade.com/games'), { recursive: true });
  if (existsSync(join(site, 'games/games.json'))) cpSync(join(site, 'games/games.json'), join(repo, 'sites/nekoarcade.com/games/games.json'));
  for (const { play, review } of games) {
    appendFileSync(join(repo, 'catalog/catalog-en.jsonl'), `${JSON.stringify(play)}\n`);
    writeFileSync(join(gen, 'reviews', `${play.id}.json`), JSON.stringify(review));
  }
  const ff = join(repo, 'catalog/frame-urls.json');
  const list = JSON.parse(read(ff)) as { urls: unknown[] };
  const urls = [...list.urls, ...frames] as { id: string; url: string }[];
  const files = ['catalog-en.jsonl', 'catalog-ja.jsonl'].map((f) => join(repo, 'catalog', f));
  const rows = files.map((f) => read(f).split('\n').filter(Boolean).map((l) => JSON.parse(l) as Row));
  mutate?.(rows.flat(), urls);
  files.forEach((f, i) => writeFileSync(f, `${rows[i]!.map((x) => JSON.stringify(x)).join('\n')}\n`));
  writeFileSync(ff, JSON.stringify({ urls }));
  // 不复制旧的生成目录 pages/：生成只读源码（收录表、短评、gen/best-keep.json）
  const r = spawnSync(process.execPath, [join(gen, 'build.ts')], { encoding: 'utf8' });
  const out = join(repo, 'sites/nekoarcade.com');
  return { ok: r.status === 0, error: r.stderr, pages: join(out, 'pages'), games: () => JSON.parse(read(join(out, 'games/games.json'))) as { title: string; iframe_url: string }[], rows: () => JSON.parse(read(join(out, 'data/catalog/en.json'))).value as { id: string; on?: 1 }[] };
}
const entry = (id: string, url = `https://example.org/${id}/`) => ({ id, url, approved: '主人批准事项 999：测试站内直玩', checked: `2026-12-20 curl -sIL ${url} ：没有 X-Frame-Options，也没有 CSP frame-ancestors` });

test('站内嵌入名单：名单里的官方地址出站内框（games.json、game.html、On-site 小标一致）；embed=no 的照旧外链', () => {
  const inList = fakeGame('frame-in'), off = fakeGame('frame-off', { embed: 'no', embed_basis: undefined, embed_quote: undefined, embed_source: undefined });
  const b = build('frames', [inList, off], [entry('frame-in')]);
  assert.ok(b.ok, b.error);
  const frames = new Map(b.games().map((g) => [g.title, g.iframe_url]));
  assert.equal(frames.get('Frame Fixture frame-in'), 'https://example.org/frame-in/', '名单里的地址要进 games.json');
  assert.ok(!frames.has('Frame Fixture frame-off'));
  assert.equal(pageIn(b.pages, '/games/frame-in').meta.template, 'game.html');
  assert.equal(pageIn(b.pages, '/games/frame-off').meta.template, 'detail.html');
  const on = new Set(b.rows().filter((r) => r.on).map((r) => r.id));
  assert.ok(on.has('frame-in') && !on.has('frame-off'), '首页索引的站内玩标记只按 frameOf');
  const cards = pageIn(b.pages, '/new').meta.content.cards as { href: string; tags?: { on: boolean } }[];
  assert.equal(cards.find((c) => c.href === '/games/frame-in')?.tags?.on, true);
  assert.equal(cards.find((c) => c.href === '/games/frame-off')?.tags?.on, false);
});

test('embed=yes 却没有合格地址时生成报错（名单外、借别人的地址、依据写得再规整也不行），报错写明改回 no 或补齐批准和实测', () => {
  const cases: [string, ReturnType<typeof fakeGame>[], Record<string, unknown>[]][] = [
    ['not-listed', [fakeGame('frame-out')], []],
    ['borrow', [fakeGame('frame-in'), fakeGame('frame-borrow', { frame_loads_evidence: '2026-12-20 实测 https://example.org/frame-in/ 能加载' })], [entry('frame-in')]],
  ];
  for (const [name, games, frames] of cases) {
    const b = build(`noframe-${name}`, games, frames);
    assert.ok(!b.ok, `${name} 应报错`);
    assert.match(b.error, /写了 embed=yes，但没有合格的站内嵌入地址/, name);
    assert.match(b.error, /改回 embed=no/, name);
    assert.match(b.error, /主人批准原文和响应头实测/, name);
  }
});

// 两种曾经漏过生成检查的写法（第 2 轮审查）：没有短评的收录行写 embed=yes；已有 itch.io 地址的游戏又在官网名单登记了一条不合格的记录
test('没有短评的 Voxelcraft 写 embed=yes、Due Shift 在官网名单多登记一条缺批准缺实测的记录：生成都报错，写明改回 no 或补齐记录', () => {
  const vox = build('noreview-voxelcraft', [], [], (rows) => {
    Object.assign(rows.find((x) => x.id === 'voxelcraft')!, { embed: 'yes', embed_basis: 'author_words', embed_quote: 'Feel free to embed this game anywhere you like.', embed_source: 'https://example.com/voxelcraft-post', frame_loads: 'yes', frame_loads_evidence: '2026-12-20 实测 https://example.com/voxelcraft/ 能在 iframe 里加载' });
  });
  assert.ok(!vox.ok, '没有短评的 embed=yes 也要检查');
  assert.match(vox.error, /voxelcraft 写了 embed=yes，但没有合格的站内嵌入地址/);
  assert.match(vox.error, /改回 embed=no/);
  assert.match(vox.error, /补齐 catalog\/frame-urls\.json/);
  const due = build('itch-plus-list-due-shift', [], [{ id: 'due-shift', url: 'https://example.org/due-shift/', approved: '', checked: '' }], (rows) => {
    Object.assign(rows.find((x) => x.id === 'due-shift')!, { license: 'MIT', source_url: 'https://github.com/fixture/due-shift' });
  });
  assert.ok(!due.ok, '官网名单的记录要单独核对，不能因为这一款证据里有 itch.io 地址就跳过');
  assert.match(due.error, /catalog\/frame-urls\.json 里 due-shift/);
  assert.match(due.error, /改回 embed=no/);
  assert.match(due.error, /主人批准原文和响应头实测/);
});

test('站内嵌入名单写错时生成报错：收录表没写这个地址、没写主人批准、没写响应头实测、embed 不是 yes', () => {
  const g = fakeGame('frame-bad');
  const cases: [string, ReturnType<typeof fakeGame>[], Record<string, unknown>, RegExp][] = [
    ['not-in-evidence', [g], entry('frame-bad', 'https://example.org/elsewhere/'), /frame_loads_evidence 里要写着这个地址/],
    ['no-approval', [g], { ...entry('frame-bad'), approved: '同意' }, /approved 要照抄主人的批准记录/],
    ['approval-number-only', [g], { ...entry('frame-bad'), approved: '主人批准事项 999：' }, /approved 要照抄主人的批准记录/],
    ['no-license-no-consent', [fakeGame('frame-bad', { license: undefined, source_url: undefined })], entry('frame-bad'), /收录表却没写 license/],
    ['no-license-only', [fakeGame('frame-bad', { license: '无许可', source_url: undefined })], entry('frame-bad'), /author_consent/],
    ['license-no-repo', [fakeGame('frame-bad', { source_url: undefined })], entry('frame-bad'), /没写 source_url/],
    ['no-headers', [g], { ...entry('frame-bad'), checked: '能加载' }, /checked 要写对这个地址/],
    ['embed-no', [fakeGame('frame-bad', { embed: 'no' })], entry('frame-bad'), /要 embed=yes/],
  ];
  for (const [name, games, e, msg] of cases) {
    const b = build(`bad-${name}`, games, [e]);
    assert.ok(!b.ok, `${name} 应报错`);
    assert.match(b.error, msg, name);
  }
});

// 真实名单配置（STRADA 那一条）的变体：维护者把名单和收录表证据一起改成同一个写错的地址，也要被拦下
test('真实名单的变体：大小写主机名、结尾的点、http、带用户名、相似域名，名单和证据一起写错也报错；Spawn、Swingverse 写 embed=yes 报错', () => {
  const bad: [string, string, RegExp][] = [
    ['upper', 'https://STRADA-passo-sera.lexn8.chatgpt.site/', /主机名要全小写/],
    ['dot', 'https://strada-passo-sera.lexn8.chatgpt.site./', /不带结尾的点/],
    ['http', 'http://strada-passo-sera.lexn8.chatgpt.site/', /要 https 开头/],
    ['user', 'https://user@strada-passo-sera.lexn8.chatgpt.site/', /不能带用户名或密码/],
    ['lookalike', 'https://strada-passo-sera.lexn8.chatgpt.site.example.com/', /同一个官网上/],
  ];
  for (const [name, url, msg] of bad) {
    const b = build(`real-${name}`, [], [], (rows, list) => {
      const r = rows.find((x) => x.id === ID)!;
      r.frame_loads_evidence = String(r.frame_loads_evidence).split(OFFICIAL).join(url);
      list.find((x) => x.id === ID)!.url = url;
    });
    assert.ok(!b.ok, `${name}：${url} 应报错`);
    assert.match(b.error, msg, name);
  }
  for (const id of ['aftershock', 'swingverse']) {
    const b = build(`banned-${id}`, [], [], (rows) => {
      Object.assign(rows.find((x) => x.id === id)!, { embed: 'yes', embed_basis: 'owner_approved', embed_quote: '测试', embed_source: 'catalog/frame-urls.json' });
    });
    assert.ok(!b.ok, `${id} 写 embed=yes 应报错`);
    assert.match(b.error, new RegExp(`${id} 写了 embed=yes，但原页或证据地址在 (spawn\\.co|swingverse\\.app)`));
  }
});

test('Vibe coded 页的 pin：只能给已放开收录并试玩过的；不认识的页名报错', () => {
  const unreleased = fakeGame('vibe-unreleased', {}, { pin: { vibe: 1 } });
  const b = build('vibe-unreleased', [unreleased]);
  assert.ok(!b.ok);
  assert.match(b.error, /pin 写了 vibe，但 它还没放开收录或没试玩/);
  const unknown = build('pin-unknown', [fakeGame('pin-unknown', {}, { pin: { home: 1 } })]);
  assert.ok(!unknown.ok);
  assert.match(unknown.error, /pin 写了 home：只能是/);
});

// /best 规则（事项 364）：3.6 分以上按分数取前 20，同分时已放开收录的详情页排在没放开的前面——新卡进来时被挤出去的只会是同分里没放开的
test('/best：20 张、按分数从高到低；同分里已放开的详情页排在没放开的前面', () => {
  const released = new Set((JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[]).flatMap((b) => b.ids));
  for (const prefix of Object.values(LANGS)) {
    const cards = page(`${prefix}/best`).meta.content.cards as { href: string; score: string }[];
    assert.equal(cards.length, 20, `${prefix}/best 固定 20 张`);
    cards.forEach((c, i) => {
      const n = cards[i + 1];
      if (!n) return;
      assert.ok(+c.score >= +n.score, `${prefix}/best 按分数从高到低：${c.href} ${c.score} 在 ${n.href} ${n.score} 前`);
      if (c.score === n.score) assert.ok(released.has(c.href.split('/').pop()!) || !released.has(n.href.split('/').pop()!), `${prefix}/best 同分 ${c.score}：已放开的 ${n.href} 要排在没放开的 ${c.href} 前面`);
    });
  }
});

// 要保留的已放开详情页只记在随源码提交的 gen/best-keep.json；隔离样例不带旧的生成目录 pages/，结果也不能变
const bestKeep = (JSON.parse(read(join(site, 'gen/best-keep.json'))) as { ids: string[] }).ids;
test('/best 保留名单：不带旧生成文件也照样保留 gen/best-keep.json 里的已放开详情页，输出 20 张，和仓库里的推荐页一致', () => {
  const released = new Set((JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[]).flatMap((b) => b.ids));
  assert.ok(bestKeep.length > 0 && bestKeep.every((id) => released.has(id)), '名单里只记已放开收录的游戏');
  const b = build('best-fresh', [], []);
  assert.ok(b.ok, b.error);
  for (const [l, prefix] of Object.entries(LANGS)) {
    const cards = (pageIn(b.pages, `${prefix}/best`).meta.content.cards as { href: string }[]).map((c) => c.href);
    assert.equal(cards.length, 20, `${l}：20 张`);
    const ids = new Set(cards.map((h) => h.split('/').pop()));
    assert.deepEqual(bestKeep.filter((id) => !ids.has(id)), [], `${l}：保留名单里的已放开详情页一张都不能掉`);
    assert.deepEqual(cards, (page(`${prefix}/best`).meta.content.cards as { href: string }[]).map((c) => c.href), `${l}：没有旧生成文件时，结果和仓库里的推荐页一致`);
  }
});

test('/best：分数更高的未放开游戏进来，也不会挤掉保留名单里的已放开详情页；仍是 20 张', () => {
  // trick-or-logic：试玩过、没放开收录，原来 4.0 分；改成满分后排第一（隔离样例不带旧的 pages/best.md）
  const b = build('best-higher', [], [], (rows) => { rows.find((x) => x.id === 'trick-or-logic')!.scores = { fun: 5, polish: 5, mobile: 5, ai_use: 5 }; });
  assert.ok(b.ok, b.error);
  const cards = pageIn(b.pages, '/best').meta.content.cards as { href: string }[];
  assert.equal(cards.length, 20);
  assert.equal(cards[0]!.href, '/games/trick-or-logic', '满分的未放开游戏排第一');
  const now = new Set(cards.map((c) => c.href.split('/').pop()));
  assert.deepEqual(bestKeep.filter((id) => !now.has(id)), [], '保留名单里的已放开详情页一张都不能掉');
});
