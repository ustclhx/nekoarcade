// 游戏封面图都要有替代文字（Bing 网址检查报首页 47 张图缺 alt）：卡片（含翻页）、「更多游戏」侧栏、外链详情页大图、站内玩播放器封面，
// 模板渲染的和主题脚本画的（首页筛选、收藏抽屉）都写 gen/ui.json 的 cover_alt（{t} 换成游戏名）。站标这类装饰图仍是 alt=""。
// 侧栏和抽屉的缩略图和游戏名在同一个链接里：缩略图 aria-hidden，读屏只念一次游戏名。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const SITE = 'https://nekoarcade.com';
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const covers = JSON.parse(read(join(site, 'gen/covers.json'))) as Record<string, { src: string; card?: string }>;
const coverSrc = new Set(Object.values(covers).flatMap((c) => [c.src, c.card].filter(Boolean) as string[]));
const langOf = (p: string) => (p.startsWith('/ja') ? 'ja' : p.startsWith('/zh') ? 'zh' : 'en');
const altOf = (l: string, t: string) => ui[l]!.cover_alt!.split('{t}').join(t);
// 含引号、&、$& 的游戏名：替换文案时不能被当成特殊符号，写进属性也要原样还原
const TRICKY = `Pr48 "Quote" & $& 'Tick'`;

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
// 和 test/strada-page.test.ts 一样装上引擎的游戏模块，站内玩详情页才渲染出播放器封面（theme/game.html）；先渲染一次让引擎的加载钩子注册上
const rendered = engineAvailable ? await (async () => { await renderSite(site); await import(pathToFileURL(join(engineDir, 'src/types/game/index.ts')).href); return renderSite(site); })() : undefined;
const titleOf = new Map(readdirSync(join(site, 'pages'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))
  .map((f) => [pagePath(f), (parsePage(read(join(site, 'pages', f))).meta as { content?: { g?: { title?: string } } }).content?.g?.title]));

// 每张封面图归到一个位置，按位置算它该写的 alt
type Kind = 'card' | 'card-page' | 'related' | 'detail' | 'player';
const WHERE: Record<Kind, string> = {
  card: 'theme/partials/card.html（alt="{{ c.alt }}"，gen/build.ts 的 coverAlt）',
  'card-page': '翻页里的卡片 theme/partials/card.html（alt="{{ c.alt }}"）',
  related: 'theme/partials/related.html（alt="{{ r.alt }}" aria-hidden="true"）',
  detail: 'theme/detail.html 的 .outshot（alt="{{ content.cover_alt }}"）',
  player: 'theme/game.html 的 [data-gf-cover]（alt="{{ content.cover_alt }}"）',
};
function coverImgs(path: string, doc: Document) {
  const out: { kind: Kind | 'unknown'; img: Element; want?: string }[] = [];
  const l = langOf(path);
  for (const img of doc.querySelectorAll('img')) {
    if (!coverSrc.has(img.getAttribute('src') ?? '')) continue;
    const card = img.closest('.card'), rel = img.closest('a.rel');
    if (card && img.closest('.card-shot')) out.push({ kind: /\/page\/\d+$/.test(path) ? 'card-page' : 'card', img, want: altOf(l, card.querySelector('.card-title span')!.textContent!) });
    else if (rel) out.push({ kind: 'related', img, want: altOf(l, rel.querySelector('b')!.textContent!) });
    else if (img.closest('a.outshot')) out.push({ kind: 'detail', img, want: altOf(l, titleOf.get(path)!) });
    else if (img.closest('[data-gf-cover]')) out.push({ kind: 'player', img, want: altOf(l, titleOf.get(path)!) });
    else out.push({ kind: 'unknown', img });
  }
  return out;
}

test('渲染后的每一页：卡片、翻页卡片、更多游戏、详情大图、播放器封面的 alt 都是「本语言 cover_alt + 游戏名」', { skip }, () => {
  const count: Record<string, number> = {};
  const bad: string[] = [];
  for (const [path, html] of rendered!.html) {
    const doc = new JSDOM(html).window.document;
    for (const { kind, img, want } of coverImgs(path, doc)) {
      count[kind] = (count[kind] ?? 0) + 1;
      const src = img.getAttribute('src'), alt = img.getAttribute('alt');
      if (kind === 'unknown') bad.push(`${path} 的 ${src}：认不出是哪类封面（不在 .card-shot、a.rel、a.outshot、[data-gf-cover] 里），新位置要写 cover_alt 并加进本测试`);
      else if (alt !== want) bad.push(`${path} 的 ${src}：alt 是 ${JSON.stringify(alt)}，应为 ${JSON.stringify(want)}。改 ${WHERE[kind]}`);
      else if (kind === 'related' && img.getAttribute('aria-hidden') !== 'true') bad.push(`${path} 的 ${src}：侧栏缩略图和游戏名在同一个链接里，要加 aria-hidden="true"（${WHERE.related}）`);
    }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} 张封面图不对`);
  // 每类都要真的检查到：模板换了结构、播放器模块没装上时这里会先报
  const min: Record<Kind, number> = { card: 450, 'card-page': 600, related: 1100, detail: 140, player: 45 };
  for (const [k, n] of Object.entries(min)) assert.ok((count[k] ?? 0) >= n, `${WHERE[k as Kind]}：只检查到 ${count[k] ?? 0} 张，至少应有 ${n} 张，检查页面结构或游戏模块是否装上`);
});

// 模拟浏览器跑首页筛选和收藏抽屉（主题脚本换成本地这份；索引用本地 data/catalog，第一款换成 TRICKY 名字）。
// 有引擎时用刚渲染的首页；没有引擎（合并检查）时用 test/fixtures/cover-alt/ 里提交的首页样例（引擎渲染后裁掉样式和多余卡片），照样真跑脚本
const FIX = join(import.meta.dirname, 'fixtures/cover-alt');
const pageHtml = (p: string) => (rendered ? rendered.html.get(p)! : read(join(FIX, p === '/' ? 'en.html' : 'ja.html')));
const themeJs = read(join(site, 'theme/script.js'));
async function run(p: string, saved: string[] = [], wide = false) {
  const errors: string[] = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String(e.message)));
  const html = pageHtml(p).replace(/<script defer src="\/_s\/local\.js"><\/script>/, '').replace('</body>', `<script>${themeJs}</script></body>`);
  const win = new JSDOM(html, {
    url: SITE + p, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w: any) {
      w.localStorage.setItem('neko:saved', JSON.stringify(saved));
      Object.assign(w, {
        matchMedia: () => ({ matches: wide, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
        fetch: async (u: unknown) => {
          const l = /\/ja$/.test(String(u)) ? 'ja' : 'en';
          const j = JSON.parse(read(join(site, `data/catalog/${l}.json`))) as { value: { id: string; t: string; on?: 1 }[] };
          j.value.find((g) => g.on)!.t = TRICKY;
          return new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json' } });
        },
      });
      w.HTMLDialogElement.prototype.showModal = function (this: any) { this.setAttribute('open', ''); };
      w.HTMLDialogElement.prototype.close = function (this: any) { this.removeAttribute('open'); };
    },
  }).window as any;
  if (win.document.readyState !== 'complete') await new Promise((r) => win.addEventListener('load', r));
  await new Promise((r) => setTimeout(r, 60));
  return { win, doc: win.document as Document, errors };
}
const settle = () => new Promise((r) => setTimeout(r, 300));

test('首页筛选后脚本画的卡片：封面 alt 是本语言 cover_alt + 游戏名（游戏名含引号、&、$& 也原样）', async () => {
  for (const p of ['/', '/ja']) {
    const l = langOf(p);
    const { win, doc, errors } = await run(p);
    (doc.querySelector('[data-f=on]') as HTMLButtonElement).click();
    await settle();
    const cards = [...doc.querySelectorAll('.grid .card')];
    assert.ok(cards.length > 5, `${p} 筛选后没有画出卡片`);
    for (const c of cards) {
      const img = c.querySelector('.card-shot img');
      if (!img) continue;
      const t = c.querySelector('.card-title span')!.textContent!;
      assert.equal(img.getAttribute('alt'), altOf(l, t), `${p} 筛选后 ${img.getAttribute('src')} 的 alt 不对：theme/script.js 的 card() 要写 NK.tt(T('alt'), g.t)，页面的 [data-tb] 要带 data-t-alt（theme/directory.html）`);
    }
    assert.ok(cards.some((c) => c.querySelector('.card-shot img')?.getAttribute('alt') === altOf(l, TRICKY)), `${p} 含 $& 的游戏名没有原样进 alt：替换要用回调（NK.tt）`);
    assert.deepEqual(errors, [], `${p} 脚本报错`);
    win.close();
  }
});

test('首页按模型筛选后脚本画的卡片：登记了卡片宽高的输出登记值，没登记的旧卡照旧 630×500（和 partials/card.html 一致）', async () => {
  const reg = JSON.parse(read(join(site, 'gen/covers.json'))) as Record<string, { card?: string; card_w?: number; card_h?: number }>;
  const size = new Map(Object.values(reg).filter((c) => c.card && c.card_w && c.card_h).map((c) => [c.card!, [String(c.card_w), String(c.card_h)]]));
  for (const p of ['/', '/ja']) {
    // 宽屏：选了模型立刻筛选（窄屏要点「完成」）
    const { win, doc, errors } = await run(p, [], true);
    const model = doc.querySelector('select[data-s=m]') as HTMLSelectElement;
    model.value = 'astra';
    model.dispatchEvent(new win.Event('change', { bubbles: true }));
    await settle();
    assert.equal(doc.querySelector('.grid[data-filtered]')?.getAttribute('data-filtered'), '1', `${p} 没有真的筛选，读到的是静态卡片`);
    const imgs = [...doc.querySelectorAll('.grid .card .card-shot img')];
    let known = 0;
    for (const img of imgs) {
      const want = size.get(img.getAttribute('src')!);
      if (want) known++;
      assert.deepEqual([img.getAttribute('width'), img.getAttribute('height')], want ?? ['630', '500'], `${p} 筛选后 ${img.getAttribute('src')} 的宽高：改 theme/script.js 的 card()`);
    }
    assert.ok(known >= 1 && imgs.length > known, `${p} 筛选 Astra 后要同时有登记过的和旧的卡片，现在 ${known} / ${imgs.length}`);
    assert.deepEqual(errors, [], `${p} 脚本报错`);
    win.close();
  }
});

test('收藏抽屉的小图：alt 是本语言 cover_alt + 游戏名，aria-hidden（和游戏名同一个链接，读屏只念一次）', async () => {
  for (const p of ['/', '/ja']) {
    const l = langOf(p);
    const ids = (JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as { id: string; on?: 1 }[]);
    const tricky = ids.find((g) => g.on)!.id;
    const { win, doc, errors } = await run(p, [tricky, 'due-shift', 'swingverse']);
    (doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
    await settle();
    const items = [...doc.querySelectorAll('#sv-p0 li')];
    assert.equal(items.length, 3, `${p} 抽屉里应有 3 款`);
    for (const li of items) {
      const img = li.querySelector('img')!, t = li.querySelector('b')!.textContent!;
      assert.equal(img.getAttribute('alt'), altOf(l, t), `${p} 抽屉小图 ${img.getAttribute('src')} 的 alt 不对：theme/script.js 的 item() 要写 NK.tt(T('alt'), g.t)，template[data-sv] 要带 data-t-alt（theme/partials/header.html）`);
      assert.equal(img.getAttribute('aria-hidden'), 'true', `${p} 抽屉小图要 aria-hidden="true"：和游戏名在同一个链接里`);
    }
    assert.equal(items[0]!.querySelector('img')!.getAttribute('alt'), altOf(l, TRICKY), `${p} 含 $& 的游戏名没有原样进抽屉小图 alt：替换要用回调（NK.tt）`);
    assert.deepEqual(errors, [], `${p} 脚本报错`);
    win.close();
  }
});

// 隔离样例：复制生成器和主题到临时目录，加一款名字含引号、&、$& 的游戏再生成、渲染，不碰真实文件
test('生成的静态卡片：游戏名含引号、&、$& 时封面 alt 原样（gen/build.ts 的替换用回调；有引擎时再渲染成网页核对）', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'neko-alt-'));
  try {
    symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
    const repo = join(tmp, 'r'), out = join(repo, 'sites/nekoarcade.com');
    cpSync(join(root, 'catalog'), join(repo, 'catalog'), { recursive: true });
    cpSync(site, out, { recursive: true, filter: (f) => !f.startsWith(join(site, 'pages')) });
    writeFileSync(join(out, 'gen/pinned-dates.json'), '{}\n');
    const id = 'pr48-tricky';
    appendFileSync(join(repo, 'catalog/catalog-en.jsonl'), `${JSON.stringify({
      id, title: TRICKY, author: 'fixture-author', author_url: 'https://example.com/', url: `https://example.org/${id}/`, platform: 'itch.io', lang: 'en',
      model: 'Claude', model_evidence: '“Made with Claude” — https://example.com/post', embed: 'no', cover_url: '', mobile: 'yes', played_at: null, play_minutes: 0, scores: null, status: 'ok', played: false, genres: ['action'],
    })}\n`);
    const L3 = (v: string) => ({ en: v, ja: v, zh: v });
    writeFileSync(join(out, 'gen/reviews', `${id}.json`), JSON.stringify({ added: '2026-12-21', blurb: L3('Fixture.') }));
    const cv = JSON.parse(read(join(out, 'gen/covers.json')));
    cv[id] = { src: covers['due-shift']!.src };
    writeFileSync(join(out, 'gen/covers.json'), JSON.stringify(cv));
    const r = spawnSync(process.execPath, [join(out, 'gen/build.ts')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const data = (parsePage(read(join(out, 'pages/new.md'))).meta as { content: { cards: { title: string; alt?: string }[] } }).content.cards.find((c) => c.title === TRICKY);
    assert.ok(data, 'pages/new.md 里找不到样例游戏的卡片');
    assert.equal(data.alt, altOf('en', TRICKY), 'gen/build.ts 的 coverAlt 要用回调替换（sub），游戏名里的 $& 不能被当成替换符号');
    if (!engineAvailable) return;
    const html = (await renderSite(out)).html.get('/new')!;
    const card = [...new JSDOM(html).window.document.querySelectorAll('.card')].find((c) => c.querySelector('.card-title span')?.textContent === TRICKY);
    assert.ok(card, '/new 里找不到样例游戏的卡片');
    assert.equal(card.querySelector('.card-shot img')!.getAttribute('alt'), altOf('en', TRICKY), 'gen/build.ts 的 coverAlt 要用回调替换（sub），游戏名里的 $& 不能被当成替换符号');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// 不装引擎也能跑：模板里封面图写的 alt、pages/ 页面数据里的 alt 字段
test('模板和 pages/ 页面数据：每张封面都带「本语言 cover_alt + 游戏名」', () => {
  const tpl = (f: string) => read(join(site, 'theme', f));
  const need: [string, RegExp, string][] = [
    ['partials/card.html', /<img[^>]*src="\{\{ c\.cover \}\}" alt="\{\{ c\.alt \}\}"/, '卡片封面要写 alt="{{ c.alt }}"'],
    ['partials/related.html', /<img src="\{\{ r\.cover \}\}" alt="\{\{ r\.alt \}\}" aria-hidden="true"/, '侧栏缩略图要写 alt="{{ r.alt }}" aria-hidden="true"'],
    ['detail.html', /<img src="\{\{ content\.g\.cover \}\}" alt="\{\{ content\.cover_alt \}\}"/, '外链详情页大图要写 alt="{{ content.cover_alt }}"'],
    ['game.html', /<img src="\{\{ game\.cover_url \}\}" alt="\{\{ content\.cover_alt \}\}"/, '播放器封面要写 alt="{{ content.cover_alt }}"'],
    ['directory.html', /data-tb="[^"]*"[^>]*data-t-alt="\{\{ content\.ui\.cover_alt \}\}"/, '首页工具条 [data-tb] 要带 data-t-alt="{{ content.ui.cover_alt }}"（脚本画卡片时读它）'],
    ['partials/header.html', /<template data-sv[^>]*data-t-alt="\{\{ content\.ui\.cover_alt \}\}"/, '收藏抽屉模板要带 data-t-alt="{{ content.ui.cover_alt }}"（脚本画小图时读它）'],
  ];
  for (const [f, re, msg] of need) assert.match(tpl(f), re, `theme/${f}：${msg}`);
  const bad: string[] = [];
  const count = { cards: 0, related: 0, detail: 0 };
  for (const f of readdirSync(join(site, 'pages'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))) {
    const path = pagePath(f), l = langOf(path);
    const c = (parsePage(read(join(site, 'pages', f))).meta as { content?: Record<string, any> }).content ?? {};
    if (c.ui && c.ui.cover_alt !== ui[l]!.cover_alt) bad.push(`${path}：content.ui.cover_alt 应为 ${ui[l]!.cover_alt}（页头抽屉和首页工具条的 data-t-alt 读它）`);
    for (const x of (c.cards ?? []) as { title: string; cover?: string; alt?: string }[]) if (x.cover) { count.cards++; if (x.alt !== altOf(l, x.title)) bad.push(`${path} 卡片 ${x.cover}：alt 是 ${JSON.stringify(x.alt)}，应为 ${JSON.stringify(altOf(l, x.title))}（gen/build.ts 的 card() 写 alt: coverAlt(e, l)）`); }
    for (const x of (c.related ?? []) as { title: string; cover?: string; alt?: string }[]) if (x.cover) { count.related++; if (x.alt !== altOf(l, x.title)) bad.push(`${path} 更多游戏 ${x.cover}：alt 是 ${JSON.stringify(x.alt)}，应为 ${JSON.stringify(altOf(l, x.title))}（gen/build.ts 的 related 写 alt: coverAlt(x, l)）`); }
    if (c.g?.title && c.cover_alt !== undefined) { count.detail++; if (c.cover_alt !== altOf(l, c.g.title)) bad.push(`${path}：content.cover_alt 是 ${JSON.stringify(c.cover_alt)}，应为 ${JSON.stringify(altOf(l, c.g.title))}`); }
  }
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} 处封面 alt 不对`);
  assert.ok(count.cards > 1000 && count.related > 1000 && count.detail > 200, `页面数据里检查到的封面太少：${JSON.stringify(count)}，检查 pages/ 是否生成、字段名是否改了`);
});

// 不装引擎时用的首页样例要和当前主题一致：有引擎时拿刚渲染的首页比对脚本读的那几处属性
test('首页样例 test/fixtures/cover-alt/ 和当前渲染一致（工具条、收藏抽屉模板的属性），不一致就运行 node test/fixtures/cover-alt/make.ts 重新生成', { skip }, () => {
  const attrs = (html: string) => {
    const d = new JSDOM(html).window.document;
    return ['[data-tb]', 'template[data-sv]'].map((q) => [...d.querySelector(q)!.attributes].map((a) => `${a.name}=${a.value}`).join(' '));
  };
  for (const p of ['/', '/ja']) assert.deepEqual(attrs(read(join(FIX, p === '/' ? 'en.html' : 'ja.html'))), attrs(rendered!.html.get(p)!), `${p} 的样例过期了：设好 GEFEISITES_ENGINE 后运行 node test/fixtures/cover-alt/make.ts`);
});
