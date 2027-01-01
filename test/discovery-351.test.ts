// 事项 351 第 1A 批的守卫（首页搜索和筛选、卡片小标、玩法、新增 4 页、徽章）。
// 读生成好的 pages/、games/games.json、data/catalog/ 和主题文件；要引擎渲染的几项（站内链接、首页体积）没有引擎代码时跳过，同 seo-freeze.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { test } from 'node:test';
import { pageFile, pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { parse as parseHtml } from 'parse5';
import { JSDOM, VirtualConsole } from 'jsdom';
import { engineAvailable, engineDir, renderSite, seoOf, tagsOf } from '../sites/nekoarcade.com/gen/render.ts';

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

// 访客实际拿到的 HTML：引擎渲染后按 HTML 标准解析（parse5，属性里的字符引用已解码），不看模板源码
type El = { nodeName: string; tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: El[]; content?: El; value?: string };
const SITE = 'https://nekoarcade.com';
const doms = new Map<string, El>();
const dom = (p: string) => { let d = doms.get(p); if (!d) { d = parseHtml(rendered!.html.get(p)!) as unknown as El; doms.set(p, d); } return d; };
const attr = (e: El, n: string) => e.attrs?.find((a) => a.name === n)?.value;
const hasClass = (e: El, c: string) => (attr(e, 'class') ?? '').split(/\s+/).includes(c);
function all(root: El, pick: (e: El) => boolean, out: El[] = []): El[] {
  for (const c of [...(root.childNodes ?? []), ...(root.content ? [root.content] : [])]) { if (c.tagName && pick(c)) out.push(c); all(c, pick, out); }
  return out;
}
const one = (root: El, pick: (e: El) => boolean) => all(root, pick)[0];
const text = (e: El): string => e.nodeName === '#text' ? e.value ?? '' : [...(e.childNodes ?? []), ...(e.content ? [e.content] : [])].map(text).join('');
// 站内链接：相对地址和写成本站完整网址的都按访客所在页解析，统一成路径（去掉结尾斜杠）；站外的返回 null
function own(href: string, from: string): URL | null {
  const u = new URL(href, SITE + from);
  return /^(www\.)?nekoarcade\.com$/i.test(u.hostname) ? u : null;
}
const normPath = (u: URL) => u.pathname.replace(/\/+$/, '') || '/';
type Seen = { href: string; on: boolean; ph: boolean; tags: El[] };
function cardsIn(root: El): Seen[] {
  return all(root, (e) => e.tagName === 'article' && hasClass(e, 'card')).map((c) => {
    const a = one(one(c, (e) => hasClass(e, 'card-title'))!, (e) => e.tagName === 'a')!;
    const tags = all(c, (e) => hasClass(e, 'tg'));
    return { href: attr(a, 'href')!, on: tags.some((t) => hasClass(t, 'tg-on')), ph: tags.some((t) => hasClass(t, 'tg-ph')), tags };
  });
}
const homeGrid = (p: string) => one(dom(p), (e) => e.tagName === 'div' && hasClass(e, 'grid'))!;
const frames = new Set(games.map((g) => g.title));
const onIds = new Set(listed.filter((g) => frames.has(g.title)).map((g) => g.id));
const rowsOf = (l: string) => JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as { id: string; h: string; on?: 1; ph?: 1 }[];
const idOf = new Map(['en', 'ja'].flatMap((l) => rowsOf(l).map((r) => [r.h, r.id] as const)));
// 专区里的外链卡（gen/section-cards.json）不在收录表，也要有「外部」小标
for (const c of JSON.parse(read(join(site, 'gen/section-cards.json'))).cards as { id: string; url: string }[]) idOf.set(c.url, c.id);
const mobileIds = new Set(listed.filter((g) => g.mobile === 'yes').map((g) => g.id));

// 首页应有的顺序，从收录表和短评重算（不读生成好的页面）：已放开收录的详情页、没放开的站内玩、其余；每一档按编辑分、玩家评分人数、机台号（收录日期再按 id 编的，和生成器一样按文字比，"139" 排在 "99" 前）
const expectedHome = (() => {
  const review = (id: string) => JSON.parse(read(join(site, `gen/reviews/${id}.json`))) as { added: string; detail?: unknown };
  const rows = listed.map((g) => {
    const r = review(g.id), s = g.played === true ? g.scores : undefined;
    return {
      id: g.id as string, added: r.added, detail: !!r.detail, played: !!s, pop: (g.community?.rating_count ?? 0) as number,
      score: s ? +((s.fun * 2 + s.polish + s.mobile + s.ai_use) / 5).toFixed(1) : 0,
      tier: released.includes(g.id) ? 0 : onIds.has(g.id) ? 1 : 2,
    };
  }).sort((a, b) => a.added.localeCompare(b.added) || a.id.localeCompare(b.id)).map((e, i) => ({ ...e, no: String(i + 1).padStart(2, '0') }));
  return rows.sort((a, b) => a.tier - b.tier || Number(b.played) - Number(a.played) || b.score - a.score || b.pop - a.pop || a.no.localeCompare(b.no));
})();

// 1
// 事项 424 改：以前还要求 18 款站内玩的全在第 1 页，放开到 41 个详情页后 41 + 9 款没放开的站内玩 = 50 张，48 个位置放不下。
// 现在已放开的必须全在第 1 页，剩下的位置先给站内玩；放不下的站内玩排在第 2 页最前，从第 1 页的翻页链接能到。
// 两页都逐张按顺序比对：合成一组再排序比，会放过第 1 页末尾和第 2 页开头互换（PR #53 审查退回）
test('英日首页第 1 页（前 48 张）包含全部 45 个已放开收录的详情页，剩下的位置先给站内玩的；放不下的站内玩排在第 2 页最前，翻页链接能到', { skip }, () => {
  assert.equal(released.length, 45, '放开收录的详情页数量变了：核对 catalog/index-batches.json，再改这里的数字');
  assert.equal(onIds.size, 20, 'games.json 的站内玩游戏对不上收录表：核对 games.json 的标题');
  for (const p of ['/', '/ja']) {
    const pre = p === '/' ? '' : '/ja';
    const cards = cardsIn(homeGrid(p));
    assert.equal(cards.length, 48, `${p} 渲染出的首页网格要有 48 张静态卡片（theme/directory.html 的卡片输出）`);
    assert.deepEqual(cards.slice(0, released.length).map((c) => c.href).sort(), released.map((id) => `${pre}/games/${id}`).sort(), `${p} 前 ${released.length} 张必须是放开收录的详情页（gen/build.ts LIST[''] 的排序）`);
    const idIn = (c: Seen) => idOf.get(c.href) ?? c.href.split('/').pop()!;
    const p2 = `${pre}/page/2`, second = cardsIn(homeGrid(p2));
    assert.equal(second.length, 48, `${p2} 渲染出的网格要有 48 张卡片`);
    const want = expectedHome.map((e) => e.id);
    assert.deepEqual(cards.map(idIn), want.slice(0, 48), `${p} 的 48 张和顺序：已放开的详情页、没放开的站内玩、其余，各按分数和同分规则（gen/build.ts LIST[''] 的排序）`);
    assert.deepEqual(second.map(idIn), want.slice(48, 96), `${p2} 要接着第 1 页的顺序往下排，第 1 页放不下的站内玩在最前（gen/build.ts LIST[''] 的排序）`);
    assert.deepEqual([...cards, ...second].filter((c) => c.on).map(idIn).sort(), [...onIds].sort(), `${p} 和 ${p2} 合起来要有全部站内玩的游戏，各一张，而且带 tg-on 小标`);
    // 翻页导航：第 1 页能到第 2 页，第 2 页能回第 1 页，两页都真的生成了
    const hrefs = (path: string) => all(dom(path), (e) => e.tagName === 'a').map((a) => attr(a, 'href'));
    assert.ok(hrefs(p).includes(p2), `${p} 要有去 ${p2} 的翻页链接`);
    assert.ok(hrefs(p2).includes(p), `${p2} 要有回 ${p} 的翻页链接`);
  }
});

// 2
test('渲染后的卡片小标：站内玩只给 games.json 的 20 款，手机只给 mobile=yes；中文卡片没有小标；每个小标都有文字名称', { skip }, () => {
  for (const g of games) assert.doesNotMatch(g.iframe_url, /spawn\.co|swingverse/i, `${g.title} 的站内玩地址不能是 Spawn 或 Swingverse`);
  const spawnOrSwing = listed.filter((g) => /spawn\.co|swingverse\.app/i.test(g.url)).map((g) => g.id);
  assert.ok(spawnOrSwing.length > 0);
  for (const id of spawnOrSwing) assert.ok(!onIds.has(id), `${id} 不能站内玩`);
  let checked = 0;
  for (const p of rendered!.html.keys()) {
    for (const c of cardsIn(dom(p))) {
      if (p.startsWith('/zh')) { assert.equal(c.tags.length, 0, `${p} 中文卡片不加小标`); continue; }
      const id = idOf.get(c.href) ?? /\/games\/([^/]+)$/.exec(c.href)?.[1];
      assert.ok(id, `${p} 的卡片 ${c.href} 对不上收录表`);
      assert.equal(c.on, onIds.has(id!), `${p} 的 ${id}：站内玩小标（tg-on）只按 games.json 判断`);
      assert.equal(c.ph, mobileIds.has(id!), `${p} 的 ${id}：手机小标（tg-ph）只给 mobile=yes`);
      assert.ok(c.tags.length >= 1 && c.tags.length <= 2, `${p} 的 ${id}：小标 1～2 个`);
      for (const t of c.tags) assert.ok(text(t).trim(), `${p} 的 ${id}：小标要有读屏能读到的文字（窄屏只显示图标时文字也不能删）`);
      checked++;
    }
  }
  assert.ok(checked > 400, `只检查到 ${checked} 张英日卡片`);
  for (const l of ['en', 'ja']) {
    const rows = rowsOf(l);
    assert.deepEqual(rows.filter((r) => r.on).map((r) => r.id).sort(), [...onIds].sort(), `data/catalog/${l}.json 的 on 要和 games.json 一致`);
    assert.deepEqual(rows.filter((r) => r.ph).map((r) => r.id).sort(), [...mobileIds].sort(), `data/catalog/${l}.json 的手机标只给 mobile=yes`);
    assert.equal(rows.length, listed.length);
  }
});

// 3
const STATIC = ['', '/best', '/claude-games', '/contact', '/copyright', '/gpt-6-3-astra-games', '/how-we-rate', '/new', '/privacy', '/terms', '/submit', '/vibe-coded-games', '/events/asmongold-ai-game-jam'];
const WHITELIST = [...['', '/ja'].flatMap((pre) => STATIC.map((p) => `${pre}${p}` || '/')), ...released.flatMap((id) => [`/games/${id}`, `/ja/games/${id}`])].sort();
const ZH_STATIC = STATIC.filter((p) => p !== '/submit' && p !== '/vibe-coded-games').map((p) => `/zh${p}`);
const LISTED_IDS = new Set(listed.map((g) => g.id));
// 生成的页只能是：白名单、中文版的原有页、列表的页码页、收录表里有的游戏详情页（还没放开的不收录）
const allowedPage = (p: string) => WHITELIST.includes(p) || ZH_STATIC.includes(p) ||
  /^(?:\/(?:ja|zh))?(?:\/new|\/claude-games)?\/page\/\d+$/.test(p) ||
  (/^(?:\/(?:ja|zh))?\/games\/([^/]+)$/.test(p) && LISTED_IDS.has(/\/games\/([^/]+)$/.exec(p)![1]!));
const noindexOf = (p: string) => seoOf(rendered!.html.get(p)!).robots.some((r) => /noindex/i.test(r));
test('生成的全部网址都在批次范围里；可收录的等于白名单（原来 90 条 + /vibe-coded-games、/submit 英日 4 页 + 事项 364 Strada 英日 2 页 + 事项 392 Standing Rain 英日 2 页 + 事项 404 Highvale 英日 2 页 + 事项 418 SHUTO / EDENFALL 英日 2 页 + 事项 424 ASTRA Arcade、TORDAM 英日 4 页 + 事项 436 Blind Crest 英日 2 页 + Dice Party Royale 英日 2 页 + 事项 495 Ridgeline MTB 英日 2 页 + 事项 501 AI Game Jam 活动专题英日 2 页 + 事项 510 DiceParty Pool 英日 2 页）', { skip }, () => {
  assert.equal(WHITELIST.length, 116);
  for (const p of rendered!.html.keys()) assert.ok(allowedPage(p), `生成了 ${p}：不到放开批次的页（分类页、作者页、收藏页、中文新页面等）先别生成，noindex 也不行`);
  assert.deepEqual([...rendered!.html.keys()].filter((p) => !noindexOf(p)).sort(), WHITELIST, '收录的页面（网页里没有 noindex 的）和批次白名单不一致');
  const sm = [...rendered!.sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => normPath(new URL(m[1]!))).sort();
  assert.deepEqual(sm, WHITELIST, 'sitemap 和批次白名单不一致');
});
test('访客页面里的每个站内链接（相对地址、写成本站完整网址的）都指向生成了的页面，并且不带 ? 参数', { skip }, () => {
  let n = 0;
  for (const [path] of rendered!.html) {
    for (const a of all(dom(path), (e) => (e.tagName === 'a' || e.tagName === 'area') && attr(e, 'href') != null)) {
      const href = attr(a, 'href')!.trim();
      if (/^(mailto|tel|javascript):/i.test(href)) continue;
      const u = own(href, path);
      if (!u) continue;
      assert.equal(u.search, '', `${path} 的链接 ${href} 带了参数：搜索和筛选只用页面里的状态（<button aria-pressed>）`);
      const target = normPath(u);
      if (target.startsWith('/_')) continue;
      if (target === normPath(new URL(SITE + path)) && u.hash) continue;
      assert.ok(rendered!.html.has(target), `${path} 链到了没有生成的页面 ${href}`);
      assert.ok(allowedPage(target), `${path} 链到了不到批次的网址 ${href}`);
      n++;
    }
  }
  assert.ok(n > 5000, `只检查到 ${n} 个站内链接`);
});

// 4
test('主题脚本不改地址栏；主题和页面源稿里也没有 ?参数链接', () => {
  for (const f of readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js)$/.test(f))) {
    const s = read(join(site, 'theme', f));
    assert.doesNotMatch(s, /history\.(push|replace)State|location\.search\s*=/, `theme/${f} 改了地址栏：筛选不进网址`);
    assert.doesNotMatch(s, /href\s*=\s*["']?(\?|&#0*63;|&#x0*3f;|&quest;)/i, `theme/${f} 有 ?参数链接`);
  }
  for (const [p, { meta, body }] of pages) assert.doesNotMatch(JSON.stringify(meta) + body, /href=\\?["'](\?|&#0*63;|&#x0*3f;|&quest;)|\]\(\?/i, p);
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
test('标题字体的许可说明：全站每个网页都留着（SIL OFL 1.1 要求随字体附上版权和许可）', { skip }, () => {
  const line = read(join(site, 'theme/style.css')).split('\n').find((x) => x.includes('Space Grotesk Copyright © 2020 The Space Grotesk Project Authors. SIL OFL 1.1'));
  assert.ok(line, 'theme/style.css 里要有 Space Grotesk 的版权和许可说明');
  const lost = [...rendered!.html].filter(([, html]) => !html.includes(line)).map(([p]) => p);
  assert.deepEqual(lost, [], '这些网页丢了字体许可说明：引擎会删掉开发注释，theme/style.css 里要写成 /*! 开头才会留给访客');
});
test('首页网页（gzip 后）不超过改动前加 8KB', { skip }, () => {
  for (const [p, before] of Object.entries(HOME_GZIP_BEFORE)) {
    const size = gzipSync(rendered!.html.get(p)!).length;
    assert.ok(size <= before + 8 * 1024, `${p} gzip 后 ${size} 字节，改动前 ${before}，最多多 8KB`);
  }
});

// 主题脚本在网页里是 <script defer src="/_s/….js">（引擎打包的 theme/script.js）：模拟浏览器里换成同一份脚本，放在 </body> 前按 defer 的时机执行。
// 引擎 #988（9a2b829e）起访客拿到的是去掉注释的那份，文件名倒过来写：本机渲染的 local.js 变成 lacol.js
const themeJs = read(join(site, 'theme/script.js'));
function withTheme(html: string) {
  const tag = /<script defer src="\/_s\/(?:local|lacol)\.js"><\/script>/;
  assert.match(html, tag, '网页里没有主题脚本');
  return html.replace(tag, '').replace('</body>', `<script>${themeJs}</script></body>`);
}
// 首页在模拟浏览器里跑起来（jsdom，执行页面里的内联脚本；引擎的外部脚本不加载），记下脚本发的每个请求
async function runHome(p: string, answer: (url: string) => Promise<Response>) {
  const requests: string[] = [], errors: string[] = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String(e.message)));
  const win = new JSDOM(withTheme(rendered!.html.get(p)!), {
    url: SITE + p, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      Object.assign(w, {
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
        fetch: (u: unknown) => { const s = typeof u === 'string' ? u : String((u as { url?: string }).url ?? u); requests.push(s); return answer(s); },
      });
    },
  }).window;
  if (win.document.readyState !== 'complete') await new Promise((r) => win.addEventListener('load', r));
  await new Promise((r) => setTimeout(r, 50));
  return { win, doc: win.document, requests, errors };
}
const settle = () => new Promise((r) => setTimeout(r, 300));
const indexOf = (url: string) => /\/_d\/catalog\/(en|ja)$/.exec(new URL(url, SITE).pathname)?.[1];
const okIndex = async (url: string) => new Response(read(join(site, `data/catalog/${indexOf(url) ?? 'en'}.json`)), { headers: { 'content-type': 'application/json' } });
test('首页打开时不请求索引；第一次点「站内玩」才请求一次，结果是 games.json 里的全部站内玩游戏', { skip }, async () => {
  for (const p of ['/', '/ja']) {
    const { win, doc, requests, errors } = await runHome(p, okIndex);
    assert.deepEqual(requests.filter(indexOf), [], `${p} 页面初始化时就请求了索引：索引只在第一次用搜索、开关或筛选时读`);
    for (const t of all(parseHtml(rendered!.html.get(p)!) as unknown as El, (e) => e.tagName === 'link' || e.tagName === 'script'))
      assert.doesNotMatch(`${attr(t, 'href') ?? ''} ${attr(t, 'src') ?? ''}`, /\/_d\//, `${p} 在网页里预加载了 /_d/`);
    (doc.querySelector('[data-f=on]') as HTMLButtonElement).click();
    await settle();
    assert.equal(requests.filter(indexOf).length, 1, `${p} 第一次点站内玩应该读一次索引`);
    assert.equal(doc.querySelectorAll('.grid .card').length, onIds.size, `${p} 站内玩应该筛出 ${onIds.size} 款`);
    assert.equal(doc.querySelectorAll('.grid .card .tg-on').length, onIds.size);
    assert.ok((doc.querySelector('.pagination') as HTMLElement).hidden, `${p} 筛选后隐藏分页`);
    assert.deepEqual(errors, [], `${p} 脚本报错`);
    win.close();
  }
});
test('索引坏了（不是数组、条目不对、请求失败）：保留静态卡片和分页，显示重试，重试成功后正常筛选', { skip }, async () => {
  const bad = [
    async () => new Response('{"value":[null]}'),
    async () => new Response('{"value":[{"id":"x","no":"1","t":"X","h":"//evil.example/"}]}'),
    async () => new Response('{"value":{}}'),
    async () => new Response('not json'),
    async () => new Response('', { status: 503 }),
    async () => { throw new TypeError('offline'); },
    // 排序用的字段类型不对（同分排序的 pp 是对象）
    async () => { const j = JSON.parse(read(join(site, 'data/catalog/en.json'))); j.value[1].pp = { n: 1 }; return new Response(JSON.stringify(j)); },
    async () => { const j = JSON.parse(read(join(site, 'data/catalog/en.json'))); j.value[2].d = 12; return new Response(JSON.stringify(j)); },
  ];
  for (const fail of bad) {
    let broken = true;
    const { win, doc, requests, errors } = await runHome('/', (u) => (broken ? fail() : okIndex(u)));
    const before = doc.querySelector('.grid')!.innerHTML;
    (doc.querySelector('[data-f=on]') as HTMLButtonElement).click();
    await settle();
    assert.equal(doc.querySelector('.grid')!.innerHTML, before, `${fail} 之后要保留原来的静态卡片`);
    assert.ok(!(doc.querySelector('.pagination') as HTMLElement).hidden, `${fail} 之后分页要还在`);
    assert.ok(!(doc.querySelector('[data-err]') as HTMLElement).hidden, `${fail} 之后要显示加载失败和重试`);
    broken = false;
    (doc.querySelector('[data-retry]') as HTMLButtonElement).click();
    await settle();
    assert.equal(requests.filter(indexOf).length, 2, `${fail}：失败的结果不能缓存，重试要重新请求`);
    assert.equal(doc.querySelectorAll('.grid .card').length, onIds.size, `${fail}：重试成功后正常筛选`);
    assert.deepEqual(errors, []);
    win.close();
  }
});
test('渲染失败（索引已读到）：丢掉已完成的请求和数据，保留静态卡片和分页，重试会发第 2 次请求', { skip }, async () => {
  const { win, doc, requests } = await runHome('/', okIndex);
  const tpl = doc.querySelector('template[data-none]')!;
  const parent = tpl.parentNode!;
  tpl.remove(); // 没结果时要用的模板没了，渲染时出错
  const before = doc.querySelector('.grid')!.innerHTML;
  const q = doc.querySelector('[data-q]') as HTMLInputElement;
  q.value = 'zzzz-no-such-game';
  q.dispatchEvent(new win.Event('input'));
  await settle();
  assert.equal(requests.filter(indexOf).length, 1);
  assert.equal(doc.querySelector('.grid')!.innerHTML, before, '渲染失败要保留原来的静态卡片');
  assert.ok(!(doc.querySelector('.pagination') as HTMLElement).hidden, '渲染失败要保留分页');
  assert.ok(!(doc.querySelector('[data-err]') as HTMLElement).hidden, '渲染失败要显示重试');
  parent.appendChild(tpl);
  (doc.querySelector('[data-retry]') as HTMLButtonElement).click();
  await settle();
  assert.equal(requests.filter(indexOf).length, 2, '重试要重新请求索引，不能用上次已完成的请求');
  assert.ok(doc.querySelector('.grid .empty'), '重试成功后显示无结果');
  win.close();
});
test('预览里（引擎给了 __gfPreviewUrl）脚本拼的卡片地址带预览前缀；正式站保持原地址', { skip }, async () => {
  const base = '/_preview/nekoarcade~sig';
  const html = withTheme(rendered!.html.get('/')!).replace('<head>', `<head><script>window.__gfPreviewUrl=function(u){return typeof u==='string'&&u.charAt(0)==='/'&&u.charAt(1)!=='/'?'${base}'+u:u}</script>`);
  const prev = new JSDOM(html, { url: SITE + '/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: new VirtualConsole(),
    beforeParse(w) { Object.assign(w, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), fetch: okIndex }); } }).window;
  await new Promise((r) => setTimeout(r, 50));
  (prev.document.querySelector('[data-f=on]') as HTMLButtonElement).click();
  await settle();
  const links = [...prev.document.querySelectorAll('.grid .card-title a')].map((a) => a.getAttribute('href')!);
  const imgs = [...prev.document.querySelectorAll('.grid .card img')].map((i) => i.getAttribute('src')!);
  assert.equal(links.length, onIds.size);
  for (const h of [...links, ...imgs]) assert.ok(h.startsWith(base + '/') || /^https?:/.test(h), `预览里的卡片地址 ${h} 没带预览前缀`);
  prev.close();
  const { win, doc } = await runHome('/', okIndex);
  (doc.querySelector('[data-f=on]') as HTMLButtonElement).click();
  await settle();
  for (const a of doc.querySelectorAll('.grid .card-title a')) assert.match(a.getAttribute('href')!, /^\/games\/|^https:/, '正式站的卡片地址不变');
  for (const i of doc.querySelectorAll('.grid .card img')) assert.match(i.getAttribute('src')!, /^\/_a\//);
  win.close();
});

// 6
test('徽章：只有已放开收录的英日详情页有指向自己的徽章，投稿页的通用徽章回首页；核对访客看到的图片和两个代码框', { skip }, () => {
  const badgeImg = JSON.parse(read(join(site, 'gen/badges/badges.json'))) as Record<string, string>;
  for (const p of rendered!.html.keys()) {
    const id = /^(?:\/ja)?\/games\/([^/]+)$/.exec(p)?.[1];
    const isSubmit = p === '/submit' || p === '/ja/submit';
    const want = (!!id && released.includes(id)) || isSubmit;
    const kit = one(dom(p), (e) => attr(e, 'data-badge') != null);
    assert.equal(!!kit, want, `${p}：徽章只给已放开收录的英日详情页（和英日投稿页的通用徽章）`);
    if (!kit) continue;
    if (!isSubmit) assert.ok(one(dom(p), (e) => e.tagName === 'details' && hasClass(e, 'd-badge')), `${p} 的徽章放在折叠区里`);
    const l = p.startsWith('/ja') ? 'ja' : 'en';
    const target = isSubmit ? `${SITE}${l === 'en' ? '/' : '/ja'}` : `${SITE}${p}`;
    const img = one(kit, (e) => e.tagName === 'img')!;
    assert.equal(attr(img, 'src'), badgeImg[l], `${p} 的徽章预览图`);
    assert.ok(attr(img, 'alt'), `${p} 的徽章图要有 alt`);
    assert.notEqual(attr(img, 'loading'), 'lazy', `${p}：徽章在折叠区里，预览图不能懒加载`);
    const [htmlCode, mdCode] = all(kit, (e) => e.tagName === 'textarea').map((t) => text(t));
    const abs = `${SITE}${badgeImg[l]}`;
    assert.ok(htmlCode?.startsWith(`<a href="${target}">`) && htmlCode.includes(`<img src="${abs}"`), `${p} 的 HTML 代码要回链 ${target}、图片用 ${abs}：${htmlCode}`);
    assert.ok(mdCode?.startsWith(`[![`) && mdCode.includes(`](${abs})`) && mdCode.endsWith(`](${target})`), `${p} 的 Markdown 代码要回链 ${target}：${mdCode}`);
    assert.equal(all(kit, (e) => attr(e, 'data-copy') != null).length, 2, `${p} 两个代码框各有一个复制按钮`);
  }
  // 源稿里 /_a/ 写成 /&#95;a/：引擎发布时会给 /_a/ 换名字，代码框里的原地址不能被换掉
  for (const [p, { meta }] of pages) if (meta.content.badge) assert.doesNotMatch(meta.content.badge.html_raw + meta.content.badge.md_raw, /\/_a\//, `${p}：代码里的 /_a/ 要写成 /&#95;a/`);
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
  assert.match(ui.ja.g_escape, /ミステリー/, 'escape 也收悬疑类（dreamofdeadman），日文名要带「ミステリー」');
  // 第 1 轮审查改正的分类（有作者页和试玩记录为据）
  const genresOf = new Map(listed.map((g) => [g.id, g.genres]));
  for (const [id, want] of [['moon-bloom', ['sim']], ['coat-on-the-door', ['action']], ['galatea-neptune-vi', ['sim']], ['dreamofdeadman', ['escape']]] as const)
    assert.deepEqual(genresOf.get(id), want, `${id} 的 genres`);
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

test('投稿和赞助表单：用 POST、提交按钮先禁用并显示等待提示（脚本没准备好时内容不会进地址栏）；赞助表单的邮箱必填、错误文案单独写', { skip }, () => {
  for (const p of ['/submit', '/ja/submit']) {
    const forms = all(dom(p), (e) => e.tagName === 'form');
    assert.ok(forms.length >= 2, p);
    for (const f of forms) {
      assert.equal((attr(f, 'method') ?? '').toLowerCase(), 'post', `${p} 的表单要写 method="post"`);
      if (attr(f, 'data-sub') == null) continue;
      const btn = one(f, (e) => e.tagName === 'button' && attr(e, 'type') === 'submit')!;
      assert.notEqual(attr(btn, 'disabled'), undefined, `${p} 的 ${attr(f, 'data-sub')} 提交按钮要先禁用，脚本确认工单可用后再打开`);
      const wait = one(f, (e) => attr(e, 'data-wait') != null);
      assert.ok(wait && text(wait).trim(), `${p} 的 ${attr(f, 'data-sub')} 表单要有等待提示`);
    }
    const sp = forms.find((f) => attr(f, 'data-sub') === 'sponsor')!;
    const sub = forms.find((f) => attr(f, 'data-sub') === 'submit')!;
    // 主题脚本加载失败时也能打开赞助表单、看到等待提示：展开用 <details>，表单本身不带 hidden
    const box = one(dom(p), (e) => e.tagName === 'details' && attr(e, 'data-sponsor-open') != null);
    assert.ok(box && one(box, (e) => e === sp), `${p} 的赞助表单要放在 <details> 里，没有脚本也能展开`);
    assert.equal(attr(sp, 'hidden'), undefined, `${p} 的赞助表单不能用 hidden 藏起来（没有脚本就打不开）`);
    const email = one(sp, (e) => e.tagName === 'input' && attr(e, 'name') === 'email')!;
    assert.notEqual(attr(email, 'required'), undefined, `${p} 赞助表单的邮箱必填`);
    assert.notEqual(attr(sp, 'data-e-bad_email'), attr(sub, 'data-e-bad_email'), `${p} 赞助表单邮箱必填，邮箱错误不能沿用投稿表单「可以留空」的说法`);
  }
  // 站内别的表单（联系页工单、评论）也不能按浏览器默认的 GET 提交
  for (const [p] of rendered!.html) for (const f of all(dom(p), (e) => e.tagName === 'form')) assert.equal((attr(f, 'method') ?? '').toLowerCase(), 'post', `${p} 有表单没写 method="post"`);
});

test('专题链接：全名的后半段（带前导空格）不能直接放在 flex 的 <a> 里，否则空格被吞成「Claudegames」', { skip }, () => {
  for (const p of ['/', '/ja']) {
    const links = all(one(dom(p), (e) => hasClass(e, 'tb-links'))!, (e) => e.tagName === 'a');
    assert.equal(links.length, 2, p);
    for (const a of links) {
      for (const c of a.childNodes ?? []) assert.ok(!(c.tagName && hasClass(c, 'tb-long')), `${p} 的 ${text(a)}：.tb-long 要包在 <a> 里面的一个 <span> 中`);
      if (p === '/') assert.match(text(a), /^(Claude|Astra) games/, `${p} 专题链接全名要带空格`);
    }
  }
});

test('页头 Vibe coded 入口：不运行脚本时，非当前页默认收起（脚本跑了才显示，放不下时横滑加右侧渐隐），当前页照常显示', { skip }, () => {
  const css = read(join(site, 'theme/style.css'));
  for (const p of ['/', '/ja', '/new', '/ja/games/due-shift', '/vibe-coded-games', '/ja/vibe-coded-games']) {
    // 引擎把 style.css 内联进网页；按访客浏览器不跑脚本时的样子算样式
    const html = rendered!.html.get(p)!;
    const win = new JSDOM(html.includes(css.slice(0, 200)) ? html : html.replace('</head>', `<style>${css}</style></head>`), { pretendToBeVisual: true }).window;
    const a = win.document.querySelector('.tabs a.tab-vibe')!;
    assert.ok(a, `${p} 页头没有 Vibe coded 入口`);
    const current = a.hasAttribute('aria-current');
    assert.equal(current, /vibe-coded-games$/.test(p), p);
    assert.equal(win.getComputedStyle(a).display === 'none', !current, `${p}：Vibe coded 入口${current ? '是当前页，要照常显示' : '不是当前页，脚本跑之前要收起（style.css 的 .tab-vibe:not(.tab-fit)）'}`);
    win.close();
  }
});

// 按访客看到的样式算（jsdom 按层叠算出计算样式），不按样式源码的写法匹配：带空格的选择器（.sp[open] > summary）也拦得住
test('赞助区 <details class="sp">：收起时只有一层边框（按钮自己的），展开、收起都看得到按钮，展开后表单有边框和内边距（英日投稿页）', { skip }, () => {
  const css = read(join(site, 'theme/style.css'));
  for (const p of ['/submit', '/ja/submit']) {
    const html = rendered!.html.get(p)!;
    const win = new JSDOM(html.includes(css.slice(0, 200)) ? html : html.replace('</head>', `<style>${css}</style></head>`), { pretendToBeVisual: true }).window;
    const sp = win.document.querySelector('details.sp') as HTMLDetailsElement;
    const cs = (e: Element) => win.getComputedStyle(e);
    assert.ok(sp && !sp.open, `${p} 赞助区默认收起`);
    assert.equal(parseFloat(cs(sp).borderTopWidth) || 0, 0, `${p} 收起时赞助区 details 不能再带全局 details 的边框（按钮自己有框，否则是双层框）`);
    const summary = sp.querySelector('summary')!;
    // 看得见：display、visibility、opacity、尺寸都不能把按钮藏掉（改了任何一项，访客都找不到打开／收起的地方）
    const visible = (state: string) => {
      const c = cs(summary);
      assert.notEqual(c.display, 'none', `${p} ${state}时打开／收起按钮被 display:none 藏了`);
      assert.ok(!['hidden', 'collapse'].includes(c.visibility), `${p} ${state}时打开／收起按钮被 visibility:${c.visibility} 藏了`);
      assert.ok(c.opacity === '' || parseFloat(c.opacity) > 0, `${p} ${state}时打开／收起按钮透明度是 0`);
      for (const k of ['width', 'height', 'maxWidth', 'maxHeight'] as const) {
        const v = (c as any)[k] as string;
        assert.ok(!/^0(px|%|em|rem)?$/.test(v.trim()), `${p} ${state}时打开／收起按钮的 ${k} 是 ${v}，看不见`);
      }
    };
    visible('收起');
    // 收起时赞助区只剩这个按钮，外框由它自己画：四边都要有宽度、有线型、颜色不透明
    const c0 = cs(summary);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const w = parseFloat(c0.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0;
      const st = c0.getPropertyValue(`border-${side.toLowerCase()}-style`);
      const col = c0.getPropertyValue(`border-${side.toLowerCase()}-color`);
      assert.ok(w > 0 && st && !['none', 'hidden'].includes(st) && !/^transparent$|rgba\([^)]*,\s*0\)/.test(col), `${p} 收起时按钮的 ${side} 边框无效（${w}px ${st} ${col}）：赞助区就没有边框了`);
    }
    sp.open = true;
    visible('展开');
    const form = sp.querySelector('form')!;
    assert.ok(parseFloat(cs(form).paddingTop) >= 12 && parseFloat(cs(form).paddingLeft) >= 12, `${p} 展开后表单要有内边距`);
    assert.ok(parseFloat(cs(form).borderTopWidth) >= 2, `${p} 展开后表单自带边框`);
    win.close();
  }
});
