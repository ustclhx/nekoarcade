// STRADA · Passo Sera 单页（12-20 主人批准事项 364）：官网站内直玩（允许站内嵌入的官方地址名单），首屏另有「Play on Official Site」外链按钮（新标签、noopener noreferrer）；
// 署名原作者、附 MIT 源码；英日收录、中文不收录；Astra 和 Vibe coded 两个专题页第 1 张；原有已放开的详情页不被挤出各列表第 1 页。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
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
    assert.match(c.h1, /GPT-6\.3 Astra/, path);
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
    const rest = cards.slice(1).map((c) => +c.score);
    assert.deepEqual(rest, [...rest].sort((a, b) => b - a), `${path}：头牌之后按分数从高到低`);
    assert.equal(cards.length, was[path]!.length + 1, `${path}：头牌不占按分数精选的 12 个位置`);
  }
});

// 硬性要求（事项 364）：加这一款之前已放开收录、排在各列表第 1 页的详情页，加了以后仍在第 1 页（不被挤到 /page/2，也不被挤出不分页的精选列表）。
// 对照表 test/fixtures/first-page-released.json 是加这一款之前 main 上各列表第 1 页里的已放开详情页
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
test('渲染后：播放区下方是实心的去官网按钮（新标签、noopener noreferrer），全页去官网的链接都带 noreferrer；其他站内玩详情页仍是原来的描边「原页面」按钮', { skip }, async () => {
  const r = await renderSite(site);
  for (const [l, prefix] of Object.entries(LANGS)) {
    const doc = parseHtml(r.html.get(`${prefix}/games/${ID}`)!) as unknown as El;
    const bar = all(doc, (e) => (attr(e, 'class') ?? '').split(/\s+/).includes('stage-bar'))[0]!;
    const btn = all(bar, (e) => e.tagName === 'a')[0]!;
    assert.equal(attr(btn, 'class'), 'btn', `${prefix}/games/${ID}：官网按钮用实心主按钮`);
    assert.equal(attr(btn, 'href'), OFFICIAL);
    assert.equal(attr(btn, 'target'), '_blank');
    assert.equal(attr(btn, 'rel'), 'noopener noreferrer');
    assert.equal(text(btn).trim(), `${ui[l]!.play_official} ↗`);
    for (const a of all(doc, (e) => e.tagName === 'a' && attr(e, 'href') === OFFICIAL)) assert.equal(attr(a, 'rel'), 'noopener noreferrer', `${prefix}/games/${ID} 去官网的每个链接都带 noreferrer`);
    const frame = all(doc, (e) => attr(e, 'data-gf-src') !== undefined)[0];
    assert.ok(frame, `${prefix}/games/${ID} 要有站内播放区`);
  }
  const other = parseHtml(r.html.get('/games/due-shift')!) as unknown as El;
  const bar = all(other, (e) => (attr(e, 'class') ?? '').split(/\s+/).includes('stage-bar'))[0]!;
  assert.equal(attr(all(bar, (e) => e.tagName === 'a')[0]!, 'class'), 'btn-line', '其他站内玩详情页的「原页面」按钮不变');
});

// 隔离样例：复制收录表和生成器到临时目录，加一款假游戏再生成，不碰真实文件
const tmp = mkdtempSync(join(tmpdir(), 'neko-strada-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
const LANG3 = (v: string) => ({ en: v, ja: v, zh: v });
const fakeGame = (id: string, play: Record<string, unknown> = {}, review: Record<string, unknown> = {}) => ({
  play: {
    id, title: `Frame Fixture ${id}`, author: 'fixture-author', author_url: 'https://example.com/', url: `https://example.org/${id}/`, platform: '官网', lang: 'en',
    model: 'Claude', model_evidence: '“Made with Claude” — https://example.com/post', embed: 'yes', embed_basis: 'owner_approved', embed_quote: '主人批准事项 999：测试',
    embed_source: 'catalog/frame-urls.json', embed_evidence: '测试数据', frame_loads: 'yes', frame_loads_evidence: `2026-12-20 实测 https://example.org/${id}/ 能在 iframe 里加载`,
    cover_url: '', mobile: 'yes', played_at: null, play_minutes: 0, scores: null, status: 'ok', played: false, genres: ['action'], ...play,
  },
  review: {
    added: '2026-12-19', blurb: LANG3('Fixture.'),
    detail: { title: LANG3('Fixture - Neko Arcade'), description: LANG3('Fixture.'), h1: LANG3('Fixture'), lead: LANG3('Fixture.'), body: LANG3('Fixture.') }, ...review,
  },
});
function build(name: string, games: ReturnType<typeof fakeGame>[], frames: Record<string, unknown>[] = []) {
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
  writeFileSync(ff, JSON.stringify({ urls: [...list.urls, ...frames] }));
  const r = spawnSync(process.execPath, [join(gen, 'build.ts')], { encoding: 'utf8' });
  const out = join(repo, 'sites/nekoarcade.com');
  return { ok: r.status === 0, error: r.stderr, pages: join(out, 'pages'), games: () => JSON.parse(read(join(out, 'games/games.json'))) as { title: string; iframe_url: string }[], rows: () => JSON.parse(read(join(out, 'data/catalog/en.json'))).value as { id: string; on?: 1 }[] };
}
const entry = (id: string, url = `https://example.org/${id}/`) => ({ id, url, approved: '主人批准事项 999：测试站内直玩', checked: '2026-12-20 curl -sIL：没有 X-Frame-Options，也没有 CSP frame-ancestors' });

test('站内嵌入名单：名单里的官方地址出站内框（games.json、game.html、On-site 小标一致）；名单外的地址照旧外链', () => {
  const inList = fakeGame('frame-in'), outList = fakeGame('frame-out'), otherId = fakeGame('frame-borrow');
  // frame-borrow 的证据里写的是 frame-in 的地址：名单按 id 登记，借别人的地址也不出框
  otherId.play.frame_loads_evidence = '2026-12-20 实测 https://example.org/frame-in/ 能加载';
  const b = build('frames', [inList, outList, otherId], [entry('frame-in')]);
  assert.ok(b.ok, b.error);
  const frames = new Map(b.games().map((g) => [g.title, g.iframe_url]));
  assert.equal(frames.get('Frame Fixture frame-in'), 'https://example.org/frame-in/', '名单里的地址要进 games.json');
  assert.ok(!frames.has('Frame Fixture frame-out'), '名单外的地址不能进 games.json');
  assert.ok(!frames.has('Frame Fixture frame-borrow'), '名单按 id 登记：别的游戏写了同一个地址也不出框');
  assert.equal(pageIn(b.pages, '/games/frame-in').meta.template, 'game.html');
  for (const id of ['frame-out', 'frame-borrow']) assert.equal(pageIn(b.pages, `/games/${id}`).meta.template, 'detail.html', `${id} 名单外，走外链详情页`);
  const on = new Set(b.rows().filter((r) => r.on).map((r) => r.id));
  assert.ok(on.has('frame-in') && !on.has('frame-out') && !on.has('frame-borrow'), '首页索引的站内玩标记只按 frameOf');
  const cards = pageIn(b.pages, '/new').meta.content.cards as { href: string; tags?: { on: boolean } }[];
  assert.equal(cards.find((c) => c.href === '/games/frame-in')?.tags?.on, true);
  assert.equal(cards.find((c) => c.href === '/games/frame-out')?.tags?.on, false);
});

test('站内嵌入名单写错时生成报错：收录表没写这个地址、没写主人批准、没写响应头实测、embed 不是 yes', () => {
  const g = fakeGame('frame-bad');
  const cases: [string, ReturnType<typeof fakeGame>[], Record<string, unknown>, RegExp][] = [
    ['not-in-evidence', [g], entry('frame-bad', 'https://example.org/elsewhere/'), /frame_loads_evidence 写着这个地址/],
    ['no-approval', [g], { ...entry('frame-bad'), approved: '同意' }, /approved 要照抄主人的批准记录/],
    ['no-headers', [g], { ...entry('frame-bad'), checked: '能加载' }, /checked 要写响应头实测/],
    ['embed-no', [fakeGame('frame-bad', { embed: 'no' })], entry('frame-bad'), /要 embed=yes/],
  ];
  for (const [name, games, e, msg] of cases) {
    const b = build(`bad-${name}`, games, [e]);
    assert.ok(!b.ok, `${name} 应报错`);
    assert.match(b.error, msg, name);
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
