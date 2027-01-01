// Standing Rain 单页（12-23 主人批准事项 392）：仓库没有开源许可，三语详情页只外链官网（新标签、noopener noreferrer），不站内嵌入；
// 署名作者 @RezAIT00 和 Claude Opus 5.6；英日收录、中文不收录；写明 AI 试玩。/claude-games 列表上方的 Claude Opus 5.6 专区由短评 pin.claude 决定。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const pageIn = (dir: string, path: string) => parsePage(read(join(dir, pageFile(path)))) as { meta: Record<string, any>; body: string };
const page = (path: string) => pageIn(join(site, 'pages'), path);
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const ID = 'standing-rain';
const OFFICIAL = 'https://rezait00.github.io/agent-demos/prompts/standing-rain/generations/opus-5.6-claude-code-team/standing-rain.html';
const REPO = 'https://github.com/RezAIT00/agent-demos';
const rows = ['en', 'ja'].flatMap((l) => read(join(root, `catalog/catalog-${l}.jsonl`)).split('\n').filter(Boolean).map((x) => JSON.parse(x)));
const row = rows.find((g) => g.id === ID);
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
const HUMAN = /hand-tested|human (editor|tester)s? (played|tested)|we \(humans\)|人工实测|真人(试玩|实测)|人が実際に|人間が(遊|プレイ)/i;
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
const dom = (p: string) => new JSDOM(rendered!.html.get(p)!).window.document;

test('Standing Rain 详情页：三语外链官网、不嵌入、署名 @RezAIT00 和 Claude Opus 5.6、写明没有开源许可和 AI 试玩；英日收录，中文 noindex', () => {
  assert.equal(row.embed, 'no', '仓库没有开源许可，embed 只能是 no');
  assert.equal(row.license, '无许可');
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.ok(!games.some((g) => g.title === row.title || /rezait00/i.test(g.iframe_url)), 'Standing Rain 不能进 games.json（站内玩）');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, '2026-12-23');
    assert.equal(c.g.url, OFFICIAL);
    assert.equal(c.play_label, ui[l]!.play_official);
    assert.equal(c.noreferrer, true);
    assert.equal(c.g.author, row.author);
    assert.match(c.g.author_url, /^https:\/\/(x\.com|github\.com)\/RezAIT00$/i, `${path}：作者链到 @RezAIT00 的主页`);
    assert.equal(c.g.model, 'Claude Opus 5.6');
    assert.match(c.g.model_src, /^https:\/\//, `${path}：模型出处是作者原话`);
    assert.equal(c.g.source_url, REPO);
    assert.equal(c.g.source_text, ui[l]!.source_nolicense);
    assert.equal(c.crumb?.href, `${prefix}/claude-games`);
    assert.match(body, /@RezAIT00/, `${path} 正文要署名作者`);
    assert.match(body, /Claude Opus 5\.6/, path);
    assert.match(body, AI[l]!, `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(`${meta.description} ${c.lead} ${body}`, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe/i);
    assert.doesNotMatch(body, /\bMIT\b|open[- ]source game|オープンソースのゲーム|开源游戏/i, `${path}：仓库没有许可证，不能写成开源`);
    assert.equal(c.h1, 'Standing Rain', `${path}：H1 只写游戏名`);
    assert.match(meta.title, /Standing Rain/);
    assert.match(meta.title, /Claude Opus 5\.6/);
    assert.match(meta.description, /Claude Opus 5\.6/);
    assert.doesNotMatch(`${meta.title} ${c.h1}`, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
  }
});

test('Standing Rain 卡片：不出「站内直玩」小标，手机小标只在 mobile=yes 时出', () => {
  for (const l of ['en', 'ja']) {
    const r = (JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as { id: string; on?: 1; ph?: 1 }[]).find((x) => x.id === ID)!;
    assert.ok(!('on' in r), `${l} 索引：没有站内玩`);
    assert.equal(r.ph === 1, row.mobile === 'yes', `${l} 索引：手机小标只给 mobile=yes`);
  }
});

test('渲染后：没有播放器和 iframe；去官网的每个链接都是新标签、noopener noreferrer；首屏大按钮是「Play on Official Site」', { skip }, () => {
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const d = dom(path);
    assert.equal(d.querySelectorAll('iframe,[data-gf-frame],[data-gf-src]').length, 0, `${path}：不许有站内框`);
    const links = [...d.querySelectorAll('a')].filter((a) => a.getAttribute('href') === OFFICIAL);
    assert.ok(links.length >= 2, path);
    for (const a of links) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 去官网的链接`);
    assert.equal(d.querySelector('a.outshot .btn')?.textContent?.trim(), `${ui[l]!.play_official} ↗`);
  }
});

// 专区只看数据：短评 pin.claude 的游戏，加 gen/section-cards.json 的外链卡，按名次放；外链卡新标签打开、noopener noreferrer，不算收录
const extra = JSON.parse(read(join(site, 'gen/section-cards.json'))).cards as { id: string; rank: number; url: string; title: string; source: { url: string } }[];
const pins = [
  ...readdirSync(join(site, 'gen/reviews')).map((f) => ({ id: f.slice(0, -5), rank: JSON.parse(read(join(site, 'gen/reviews', f))).pin?.claude as number | undefined, url: '' })).filter((x) => x.rank !== undefined),
  ...extra,
].sort((a, b) => a.rank! - b.rank!);
test('/claude-games 三语：专区在列表上方、第 1 张是 Standing Rain（链站内详情页），翻页不带专区，列表不重复', { skip }, () => {
  assert.equal(pins[0]?.id, ID);
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/claude-games`;
    const d = dom(path);
    const hl = d.querySelector('.hl')!;
    assert.equal(hl.querySelector('h2')!.textContent, ui[l]!.hl_claude);
    const grids = [...d.querySelectorAll('.grid')];
    assert.equal(grids[0]!.closest('.hl'), hl, `${path}：专区在列表上方`);
    const cards = [...hl.querySelectorAll('.card-title a')];
    assert.deepEqual(cards.map((a) => a.getAttribute('href')), pins.map((x) => x.url || `${prefix}/games/${x.id}`));
    cards.forEach((a, i) => assert.equal(a.getAttribute('rel'), pins[i]!.url ? 'noopener noreferrer' : null, `${path} 专区第 ${i + 1} 张`));
    // 封面和标题是两处链接：外链卡都是新标签、noopener noreferrer，站内卡都不开新标签
    [...hl.querySelectorAll('.card')].forEach((c, i) => {
      const links = [...c.querySelectorAll('.card-shot, .card-title a')];
      assert.equal(links.length, 2);
      if (pins[i]!.url) assert.equal(c.querySelector('.card-src a')?.getAttribute('rel'), 'noopener noreferrer nofollow', `${path} 专区第 ${i + 1} 张的来源链接`);
      const want = pins[i]!.url ? ['_blank', 'noopener noreferrer'] : [null, null];
      for (const a of links) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], want, `${path} 专区第 ${i + 1} 张的${a.className === 'card-shot' ? '封面' : '标题'}链接`);
    });
    const below = new Set([...grids[1]!.querySelectorAll('.card-title a')].map((a) => a.getAttribute('href')));
    for (const a of cards) assert.ok(!below.has(a.getAttribute('href')), `${path}：专区里的卡不在下面列表重复`);
    assert.equal(dom(`${path}/page/2`).querySelector('.hl'), null, `${path}/page/2 不带专区`);
  }
  for (const p of rendered!.html.keys()) if (!/^(\/(ja|zh))?\/claude-games$/.test(p)) assert.ok(!rendered!.html.get(p)!.includes('class="hl"'), `${p} 不该有专区`);
});

test('专区外链卡 Rimlight：不算收录（不进收录表、首页、新收录、站点地图和索引），卡上写明模型据外部报道、附来源，不写作者、不打分', { skip }, () => {
  for (const c of extra) {
    assert.ok(!rows.some((g) => g.id === c.id));
    assert.ok(!rendered!.sitemap.includes(c.id) && !rendered!.llms.toLowerCase().includes(c.id));
    for (const [path, html] of rendered!.html) assert.equal(html.includes(c.url), /^(\/(ja|zh))?\/claude-games$/.test(path), `${path}：外链卡只在 Claude 页第一页`);
    for (const [l, prefix] of Object.entries(LANGS)) {
      const el = [...dom(`${prefix}/claude-games`).querySelectorAll('.hl .card')].find((x) => x.querySelector('.card-title a')!.getAttribute('href') === c.url)!;
      assert.equal(el.querySelector('.card-basis')!.textContent!.trim(), ui[l]!.hl_reported);
      assert.match(rendered!.html.get(`${prefix}/claude-games`)!, /\.hl \.card-basis\{white-space:normal;overflow:visible\}/, '专区的模型说明要能换行：窄屏一行放不下，截断就看不到「据外部报道」（theme/directory.html）');
      assert.equal(el.querySelector('.card-src a')!.getAttribute('href'), c.source.url);
      assert.match(el.querySelector('.card-blurb')!.textContent!, { en: /[Rr]eportedly/, ja: /とされる/, zh: /据报道/ }[l]!);
      assert.equal(el.querySelector('.no, .card-no'), null);
      // 手机宽度占住编号那一行，标题、小标、模型才和旁边的卡对齐；只写平台名，不编编号
      assert.equal(el.querySelector('.card-at + .card-title') && el.querySelector('.card-at')!.textContent, new URL(c.url).hostname, `${prefix || '/en'}：专区外链卡标题上方要有平台名一行（partials/card.html 的 c.place）`);
    }
  }
});

// 主人要求严禁改动（事项 392、404、418、424、436）：对照表 test/fixtures/key-pages-seo.json 是改动前 main 上这些页的值，不随 seo-freeze 刷新。
// 事项 404 加上 Astra、Vibe coded 两个专题页和当时已放开的全部 37 款旧详情页（英日），事项 418 再加 Highvale，事项 424 再加 SHUTO / EDENFALL，事项 436 再加 ASTRA Arcade 和 TORDAM，Dice Party Royale 上线前再加 Blind Crest，事项 495 再加 Dice Party Royale，事项 510 再加 Ridgeline MTB
const KEY = JSON.parse(read(join(import.meta.dirname, 'fixtures/key-pages-seo.json'))) as Record<string, { title: string; description: string; h1: string; canonical: string }>;
const FROZEN = '是主人明令不许改的（事项 392、404、418、424、436）：把改动撤回，不要改对照表';
test('首页、各专题页、新收录、推荐页和事项 510 前已放开的旧详情页（英日）的网址、Title、描述、H1、canonical 和改动前一致', () => {
  const old = (JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[]).flatMap((b) => b.ids).filter((id) => id !== 'diceparty-pool');
  assert.equal(old.length, 44);
  const paths = ['', '/best', '/claude-games', '/gpt-6-3-astra-games', '/new', '/vibe-coded-games', ...old.map((id) => `/games/${id}`)];
  assert.deepEqual(Object.keys(KEY).sort(), ['', '/ja'].flatMap((l) => paths.map((p) => `${l}${p}` || '/')).sort());
  for (const [path, want] of Object.entries(KEY)) {
    const { meta } = page(path);
    assert.deepEqual({ title: meta.title, description: meta.description, h1: meta.content.h1 }, { title: want.title, description: want.description, h1: want.h1 }, `${path} 的标题、描述、H1 ${FROZEN}`);
    assert.ok(!('canonical' in meta) && !('canonical' in meta.content), `${path} 的 canonical ${FROZEN}`);
    if (!rendered) continue;
    const s = seoOf(rendered.html.get(path)!);
    assert.deepEqual([s.title, s.description, s.h1, s.canonical], [[want.title], [want.description], [want.h1], [want.canonical]], `${path} 网页里的 Title、描述、H1、canonical ${FROZEN}`);
  }
});

// 隔离样例：改收录表或短评再生成，写错的要报错，不碰真实文件
const tmp = mkdtempSync(join(tmpdir(), 'neko-sr-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
function build(name: string, id: string, play: Record<string, unknown>, review?: (r: Record<string, any>) => void) {
  const repo = join(tmp, name), gen = join(repo, 'sites/nekoarcade.com/gen');
  cpSync(join(root, 'catalog'), join(repo, 'catalog'), { recursive: true, filter: (f) => !f.includes('/plays/') });
  cpSync(join(site, 'gen'), gen, { recursive: true });
  writeFileSync(join(gen, 'pinned-dates.json'), '{}\n');
  mkdirSync(join(repo, 'sites/nekoarcade.com/games'), { recursive: true });
  cpSync(join(site, 'games/games.json'), join(repo, 'sites/nekoarcade.com/games/games.json'));
  for (const l of ['en', 'ja']) {
    const f = join(repo, `catalog/catalog-${l}.jsonl`);
    writeFileSync(f, read(f).split('\n').filter(Boolean).map((x) => { const r = JSON.parse(x); return JSON.stringify(r.id === id ? { ...r, ...play } : r); }).join('\n') + '\n');
  }
  if (review) { const f = join(gen, 'reviews', `${id}.json`); const r = JSON.parse(read(f)); review(r); writeFileSync(f, JSON.stringify(r)); }
  const out = spawnSync(process.execPath, [join(gen, 'build.ts')], { encoding: 'utf8' });
  return { ok: out.status === 0, error: out.stderr };
}
test('生成时拦住：没有开源许可的写 embed=yes（依据写得再规整也不行）、license 乱写、占位没补', () => {
  const yes = { embed: 'yes', embed_basis: 'author_words', embed_quote: 'Feel free to embed this game.', embed_source: 'https://example.com/post', frame_loads: 'yes', frame_loads_evidence: 'https://itch.io/embed-upload/1 能加载' };
  for (const [name, change] of [['no-license', yes], ['empty', { ...yes, license: undefined, source_url: undefined }]] as const) {
    const b = build(name, ID, change);
    assert.ok(!b.ok, name);
    assert.match(b.error, /standing-rain 写了 embed=yes，但它的仓库没有开源许可/, name);
    assert.match(b.error, /把 embed 改回 no/, name);
  }
  const odd = build('odd', ID, { license: 'open source' });
  assert.ok(!odd.ok);
  assert.match(odd.error, /没有许可证写「无许可」/);
  const hole = build('hole', ID, { play_notes: '«待补：试玩记录»' });
  assert.ok(!hole.ok);
  assert.match(hole.error, /standing-rain 还有占位/);
});
test('Claude 页的专区只收作者写明用 Claude Opus 5.6 做的：别的模型写 pin.claude 生成报错', () => {
  const b = build('pin-model', 'due-shift', {}, (r) => { r.pin = { claude: 9 }; });
  assert.ok(!b.ok);
  assert.match(b.error, /due-shift 的 pin 写了 claude，但 .*收录表 model 没写 Claude Opus 5\.6/);
});

test('操控表里连着的几枚按键要包成一组（<span class="kg">），窄屏不会有一枚单独掉到下一行', () => {
  const loose = (md: string) => md.split('\n').filter((x) => x.startsWith('|')).map((x) => x.replace(/<span class="kg">.*?<\/span>/g, '')).filter((x) => /`[^`|]+` +`/.test(x));
  assert.equal(loose('| Move | `W` `A` |').length, 1);
  for (const f of readdirSync(join(site, 'gen/reviews'))) {
    const body = JSON.parse(read(join(site, 'gen/reviews', f))).detail?.body ?? {};
    for (const l of Object.keys(body)) assert.deepEqual(loose(body[l]), [], `gen/reviews/${f} 的 ${l} 正文：表格里连着的按键写成 <span class="kg">\`W\` \`A\`</span>`);
  }
});
