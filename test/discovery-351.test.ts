// 事项 351 第 1A 批的守卫（首页搜索和筛选、卡片小标、玩法、新增 4 页、徽章）。
// 读生成好的 pages/、games/games.json、data/catalog/ 和主题文件；要引擎渲染的几项（站内链接、首页体积）没有引擎代码时跳过，同 seo-freeze.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test } from 'node:test';
import { pageFile, pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite, tagsOf } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
type Card = { href: string; title: string; tags?: { on: boolean; phone?: string } };
type Meta = { title: string; description: string; noindex: boolean; template?: string; content: Record<string, any> & { cards?: Card[] } };
const files = readdirSync(join(site, 'pages'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'));
const pages = new Map(files.map((f) => { const { meta, body } = parsePage(read(join(site, 'pages', f))); return [pagePath(f), { meta: meta as unknown as Meta, body }]; }));
const page = (p: string) => pages.get(p)!.meta;
const catalog = ['en', 'ja'].flatMap((l) => read(join(root, `catalog/catalog-${l}.jsonl`)).split('\n').filter(Boolean).map((x) => JSON.parse(x)));
const released = (JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[]).flatMap((b) => b.ids);
const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
const reviews = new Set(readdirSync(join(site, 'gen/reviews')).map((f) => f.slice(0, -5)));
const listed = catalog.filter((g) => reviews.has(g.id));
const titleOf = new Map(listed.map((g) => [g.id, g.title]));
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

// 1
test('英日首页第 1 页（前 48 张）包含全部 35 个已放开收录的详情页，并且 17 款站内玩的都在第 1 页', () => {
  assert.equal(released.length, 35, '放开收录的详情页数量变了：核对 catalog/index-batches.json，再改这里的数字');
  for (const prefix of ['', '/ja']) {
    const cards = page(prefix || '/').content.cards!;
    assert.equal(cards.length, 48);
    const hrefs = cards.map((c) => c.href);
    assert.deepEqual(hrefs.slice(0, 35).sort(), released.map((id) => `${prefix}/games/${id}`).sort(), `${prefix || '/'} 前 35 张必须是放开收录的详情页（gen/build.ts LIST[''] 的排序）`);
    assert.equal(cards.filter((c) => c.tags?.on).length, games.length, `${prefix || '/'} 第 1 页要放下全部站内玩的游戏（第 36 位起先排没放开、能站内玩的）`);
  }
});

// 2
test('站内玩小标（On-site / サイト内）的集合等于 games.json；Spawn、Swingverse 的游戏不在里面', () => {
  const frames = new Set(games.map((g) => g.title));
  assert.equal(frames.size, 17, 'games.json 的站内玩游戏数量变了：核对后改这里');
  for (const g of games) assert.doesNotMatch(g.iframe_url, /spawn\.co|swingverse/i, `${g.title} 的站内玩地址不能是 Spawn 或 Swingverse`);
  for (const [path, { meta }] of pages) {
    for (const c of meta.content.cards ?? []) {
      if (path.startsWith('/zh')) { assert.equal(c.tags, undefined, `${path} 中文卡片不加小标`); continue; }
      const id = /\/games\/([^/]+)$/.exec(c.href)?.[1];
      const on = !!id && frames.has(titleOf.get(id) ?? '');
      assert.equal(c.tags?.on, on, `${path} 的 ${c.title}：站内玩小标只按 frameOf（games.json）判断`);
    }
  }
  const spawnOrSwing = listed.filter((g) => /spawn\.co|swingverse\.app/i.test(g.url)).map((g) => g.title);
  assert.ok(spawnOrSwing.length > 0);
  for (const t of spawnOrSwing) assert.ok(!frames.has(t), `${t} 不能站内玩`);
  for (const l of ['en', 'ja']) {
    const rows = JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as { id: string; on?: 1; ph?: 1 }[];
    assert.deepEqual(rows.filter((r) => r.on).map((r) => titleOf.get(r.id)).sort(), [...frames].sort(), `data/catalog/${l}.json 的 on 要和 games.json 一致`);
    assert.deepEqual(rows.filter((r) => r.ph).map((r) => r.id).sort(), listed.filter((g) => g.mobile === 'yes').map((g) => g.id).sort(), `data/catalog/${l}.json 的手机标只给 mobile=yes`);
    assert.equal(rows.length, listed.length);
  }
});

// 3
const STATIC = ['', '/best', '/claude-games', '/contact', '/copyright', '/gpt-6-3-astra-games', '/how-we-rate', '/new', '/privacy', '/terms', '/submit', '/vibe-coded-games'];
const WHITELIST = [...['', '/ja'].flatMap((pre) => STATIC.map((p) => `${pre}${p}` || '/')), ...released.flatMap((id) => [`/games/${id}`, `/ja/games/${id}`])].sort();
test('可收录网址等于批次白名单（原来 90 条 + /vibe-coded-games、/submit 英日 4 页）', () => {
  assert.equal(WHITELIST.length, 94);
  const indexable = [...pages].filter(([, p]) => p.meta.noindex === false).map(([p]) => p).sort();
  assert.deepEqual(indexable, WHITELIST, '收录的页面和批次白名单不一致：新页面要等到放开那一批，先别生成');
  // 其余生成的页只能是：中文版、页码页、还没放开的详情页
  for (const p of pages.keys()) if (!WHITELIST.includes(p)) assert.match(p, /^\/zh(\/|$)|\/page\/\d+$|\/games\/[^/]+$/, `${p} 不在批次白名单里：不到放开批次的页不生成`);
});
test('不到批次的网址不出现站内链接（主题和页面源稿里没有分类页、作者页、收藏页、新模型页、中文投稿页）', () => {
  const FUTURE = /["'(]\/(?:(?:ja|zh)\/)?(?:genres?|makers?|saved|chatgpt-games|gemini-games)\b|["'(]\/zh\/(?:submit|vibe-coded-games)\b/;
  const theme = readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js)$/.test(f));
  for (const f of theme) assert.doesNotMatch(read(join(site, 'theme', f)), FUTURE, `theme/${f}`);
  for (const [p, { meta, body }] of pages) assert.doesNotMatch(JSON.stringify(meta) + body, FUTURE, p);
});
test('渲染后的每个站内链接都指向生成了的页面', { skip }, () => {
  for (const [path, html] of rendered!.html) {
    for (const a of tagsOf(html, ['a'])) {
      const href = a.attrs.href ?? '';
      if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/_')) continue;
      const target = href.split('#')[0]!.replace(/\/$/, '') || '/';
      assert.ok(rendered!.html.has(target), `${path} 链到了没有的页面 ${href}`);
    }
  }
});

// 4
test('主题和页面里没有 ?参数链接，脚本也不改地址栏', () => {
  const bad = /href\s*=\s*["']?\?/i;
  for (const f of readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js)$/.test(f))) {
    const s = read(join(site, 'theme', f));
    assert.doesNotMatch(s, bad, `theme/${f} 有 href="?…"：搜索和筛选只用页面里的状态（<button aria-pressed>）`);
    assert.doesNotMatch(s, /history\.(push|replace)State|location\.search\s*=/, `theme/${f} 改了地址栏：筛选不进网址`);
  }
  for (const [p, { meta, body }] of pages) assert.doesNotMatch(JSON.stringify(meta) + body, /href=\\?["']\?|\]\(\?/, p);
  if (rendered) for (const [p, html] of rendered.html) assert.doesNotMatch(html, bad, p);
});

// 5
const HOME_GZIP_BEFORE = { '/': 21733, '/ja': 23595 }; // 事项 351 改动前 main a22e75f 的本机渲染，gzip 字节
test('主题不引外部样式和字体；style.css gzip 后不超过 10KB', () => {
  const css = read(join(site, 'theme/style.css'));
  assert.doesNotMatch(css, /@import/i);
  for (const [, raw] of css.matchAll(/url\(([^)]*)\)/gi)) assert.match(raw!.trim().replace(/^["']|["']$/g, ''), /^(\/_a\/|data:)/, `style.css 引了站外地址 ${raw}`);
  for (const f of readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html')))
    assert.doesNotMatch(read(join(site, 'theme', f)), /<link[^>]+stylesheet|fonts\.(googleapis|gstatic)|https?:\/\/[^"'\s]+\.(css|woff2?)/i, `theme/${f} 引了外部样式或字体`);
  const size = gzipSync(css).length;
  assert.ok(size <= 10 * 1024, `style.css gzip 后 ${size} 字节，超过 10KB：页面专用的样式只内联在那一页的模板里`);
});
test('首页网页（gzip 后）不超过改动前加 8KB', { skip }, () => {
  for (const [p, before] of Object.entries(HOME_GZIP_BEFORE)) {
    const size = gzipSync(rendered!.html.get(p)!).length;
    assert.ok(size <= before + 8 * 1024, `${p} gzip 后 ${size} 字节，改动前 ${before}，最多多 8KB`);
  }
});
test('首屏不发额外请求：索引只在脚本里按需读，网页里不预加载', { skip }, () => {
  for (const p of ['/', '/ja']) {
    const html = rendered!.html.get(p)!;
    for (const t of tagsOf(html, ['link', 'script'])) assert.doesNotMatch(`${t.attrs.href ?? ''} ${t.attrs.src ?? ''}`, /\/_d\//, `${p} 在网页里加载了 /_d/`);
  }
});

// 6
test('只有已放开收录的英日详情页有指向自己的徽章；投稿页的通用徽章回首页', () => {
  const host = 'https://nekoarcade.com';
  for (const [path, { meta }] of pages) {
    const id = /^(?:\/ja)?\/games\/([^/]+)$/.exec(path)?.[1];
    const want = (!!id && released.includes(id)) || path === '/submit' || path === '/ja/submit';
    assert.equal(!!meta.content.badge, want, `${path}：徽章只给已放开收录的英日详情页（和英日投稿页的通用徽章）`);
    if (!meta.content.badge) continue;
    const target = path.endsWith('/submit') ? `${host}${path === '/submit' ? '/' : '/ja'}` : `${host}${path}`;
    assert.equal(meta.content.badge.target, target, path);
    const decode = (s: string) => s.replace(/&#95;/g, '_').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    assert.ok(decode(meta.content.badge.html_raw).includes(`<a href="${target}">`), `${path} 的 HTML 徽章要回链 ${target}`);
    assert.ok(decode(meta.content.badge.md_raw).endsWith(`](${target})`), `${path} 的 Markdown 徽章要回链 ${target}`);
    assert.match(decode(meta.content.badge.html_raw), /src="https:\/\/nekoarcade\.com\/_a\/badge-(en|ja)\.[0-9a-f]+\.svg"/, `${path} 徽章图用自托管的 /_a/ 原地址`);
    assert.doesNotMatch(meta.content.badge.html_raw + meta.content.badge.md_raw, /\/_a\//, `${path}：代码里的 /_a/ 要写成 /&#95;a/，免得引擎换名字后外站的徽章失效`);
  }
  for (const p of ['/submit', '/ja/submit']) assert.ok(page(p).content.badge, `${p} 要有通用徽章`);
});

// 7
const GENRES = ['action', 'puzzle', 'arcade', 'sim', 'casual', 'roguelike', 'escape'];
test('genres 每款 1～2 个，只能是 7 个固定分类；英日都有显示名', () => {
  for (const g of listed) {
    assert.ok(Array.isArray(g.genres) && g.genres.length >= 1 && g.genres.length <= 2, `${g.id} 的 genres 要写 1～2 个`);
    for (const x of g.genres) assert.ok(GENRES.includes(x), `${g.id} 的 genres 有 ${x}，只能是 ${GENRES.join('、')}`);
  }
  const ui = JSON.parse(read(join(site, 'gen/ui.json')));
  for (const l of ['en', 'ja']) for (const x of GENRES) assert.ok(ui[l][`g_${x}`], `gen/ui.json ${l}.g_${x} 缺显示名`);
});

test('4 个新页：标题不超过 60 字、描述不超过 160 字，标题层级不跳级', () => {
  for (const p of ['/submit', '/ja/submit', '/vibe-coded-games', '/ja/vibe-coded-games']) {
    const m = page(p);
    assert.ok(m.title.length <= 60, `${p} title ${m.title.length} 字`);
    assert.ok(m.description.length <= 160, `${p} description ${m.description.length} 字`);
    if (!rendered) continue;
    const levels = tagsOf(rendered.html.get(p)!, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']).map((t) => +t.name[1]!);
    assert.equal(levels[0], 1, `${p} 第一个标题要是 H1`);
    assert.equal(levels.filter((n) => n === 1).length, 1, `${p} 只能有一个 H1`);
    levels.forEach((n, i) => i && assert.ok(n <= levels[i - 1]! + 1, `${p} 标题从 H${levels[i - 1]} 跳到了 H${n}`));
  }
});

test('文案红线：不写人工实测、优先试玩、回信承诺，不出现「ネコアーケード」', () => {
  const texts = [...pages].filter(([p]) => /\/(submit|vibe-coded-games|contact)$/.test(p)).map(([p, { meta, body }]) => [p, JSON.stringify(meta) + body] as const);
  texts.push(['gen/ui.json', read(join(site, 'gen/ui.json'))], ['theme', ['submit.html', 'directory.html', 'partials/badge.html'].map((f) => read(join(site, 'theme', f))).join('\n')]);
  for (const [where, s] of texts) {
    assert.doesNotMatch(s, /ネコアーケード|人工|hand[- ]tested|human[- ]tested|priority|優先|we('ll| will) (reply|email|get back)|返信します|desktop and phone|PCとスマホで/i, where);
  }
});

test('主题颜色不超过引擎体检的 18 种（style.css 加模板里内联的 <style>）', { skip }, async () => {
  const { designChecks } = await import(join(engineDir, 'src/core/design.ts'));
  const theme = join(site, 'theme');
  const templates = Object.fromEntries(readdirSync(theme, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html')).map((f) => [f, read(join(theme, f))]));
  const found = (designChecks({ css: read(join(theme, 'style.css')), templates }) as { code: string; message: string }[]).filter((f) => f.code === 'design_colors');
  assert.deepEqual(found.map((f) => f.message), [], '新样式只用 style.css :root 里已有的颜色变量（var(--accent)、var(--signal) 等），不要新加颜色');
});
