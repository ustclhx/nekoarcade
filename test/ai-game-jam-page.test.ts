// 活动专题页 Asmongold's AI Game Jam（2027-01-01 主人批准事项 501）：英日收录、互相 hreflang，中文 noindex；不嵌入、写明非官方并外链官网。
// 活动页的收录守卫也在这里：没有主人批准原文的活动页必须 noindex、不进站点地图（gen/events.ts、catalog/events.json）
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { eventErrors, type EventEntry } from '../sites/nekoarcade.com/gen/events.ts';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';
import { LANGS, page, site } from './outlink-page.ts';
import { parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';

const root = join(import.meta.dirname, '..');
const PATH = '/events/asmongold-ai-game-jam', BASE = 'https://nekoarcade.com', OFFICIAL = 'https://joinaigamejam.com/';
const LISTS = ['/', '/new', '/vibe-coded-games'];
// 主人批准过的活动专题页：id、日期、批准原文都要一字不差。加新活动先请主人批准，再同时加进这里和 gen/events.ts 的 OWNER_EVENTS
const APPROVED = [
  { id: 'asmongold-ai-game-jam', date: '2027-01-01', approved: '主人批准事项 501（2027-01-01）：nekoarcade.com 立即开工上线 Asmongold $100K AI Game Jam 英日专题与参赛游戏榜单页（「立即开工上线（抢占开赛首周窗口，后续分两次补录精选参赛可玩游戏）」）' },
];
const events = (JSON.parse(readFileSync(join(root, 'catalog/events.json'), 'utf8')) as { events: EventEntry[] }).events;
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
const langs = Object.entries(LANGS) as [keyof typeof LANGS, string][];
const pathOf = (prefix: string, p: string) => `${prefix}${p === '/' ? '' : p}` || '/';
const dom = (path: string) => new JSDOM(rendered!.html.get(path)!).window.document;

// 每个活动页该不该收录：英日、批准过，源稿又写完（finished）、会发布（status: ready）、没有显式 noindex 的才收录；其余都要 noindex
function checkIndexed(siteDir: string, approved: string[]) {
  const metaOf = (f: string) => parsePage(readFileSync(join(siteDir, f), 'utf8')).meta as { noindex?: boolean; finished?: boolean; status?: string };
  for (const [l, prefix] of langs)
    for (const f of readdirSync(join(siteDir, 'pages', prefix, 'events'))) {
      const id = f.replace(/\.md$/, ''), src = metaOf(`gen/src/${l}/events/${f}`);
      const open = l !== 'zh' && approved.includes(id) && src.finished === true && src.status === 'ready' && src.noindex !== true;
      assert.equal(metaOf(`pages${prefix}/events/${f}`).noindex, !open, `${prefix}/events/${id} 应该${open ? '收录' : '是 noindex'}：看 catalog/events.json 的 approved 和 gen/src/${l}/events/${f} 的 finished、status、noindex，再重新生成，不要手改页面`);
    }
}
test('活动专题页只放开主人批准过的：id、日期、批准原文和固定名单一字不差；没批准、没写完、不发布或写了 noindex 的都是 noindex', () => {
  const open = events.filter((e) => e.approved !== undefined);
  assert.deepEqual(open.map(({ id, date, approved }) => ({ id, date, approved })), APPROVED, 'catalog/events.json 里写了 approved 的活动和名单不一致：没批准的删掉 approved；新批准的把原文加进本文件的 APPROVED 和 gen/events.ts 的 OWNER_EVENTS');
  assert.deepEqual(eventErrors(events, LISTS), []);
  checkIndexed(site, APPROVED.map((e) => e.id));
});
test('活动清单检查拦得住：名单外的活动、原文改字、日期改动、没批准就挂入口卡、挂到别的页、重复登记', () => {
  const ok = events[0]!;
  const bad = (e: EventEntry[], why: RegExp) => assert.match(eventErrors(e, LISTS).join('\n'), why);
  bad([{ ...ok, id: 'other-jam' }], /不在固定名单里/);
  bad([{ ...ok, approved: '主人批准事项 501' }], /一字不差/);
  bad([{ ...ok, approved: '' }], /一字不差/);
  bad([{ ...ok, date: '2027-01-02' }], /一字不差/);
  bad([{ ...ok, approved: undefined }], /不能挂入口卡/);
  bad([{ ...ok, card_on: ['/best'] }], /card_on 写了 \/best/);
  bad([ok, ok], /写了两次/);
});
// 在临时目录改活动清单或源稿再生成，不碰真实文件
async function rebuild(change: (repo: { file: (p: string, edit: (s: string) => string) => void; src: (l: string, edit: (m: Record<string, unknown>, body: string) => string | void) => void }) => void, check: (built: { status: number | null; stderr: string; site: string }) => void | Promise<void>) {
  const tmp = mkdtempSync(join(tmpdir(), 'neko-event-'));
  try {
    const repo = join(tmp, 'repo'), s = join(repo, 'sites/nekoarcade.com');
    symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
    mkdirSync(s, { recursive: true });
    for (const f of readdirSync(join(root, 'catalog')).filter((f) => /\.jsonl?$/.test(f))) cpSync(join(root, 'catalog', f), join(repo, 'catalog', f));
    for (const d of ['gen', 'games', 'theme', 'site.json']) cpSync(join(site, d), join(s, d), { recursive: true });
    writeFileSync(join(repo, 'package.json'), '{"type":"module"}');
    writeFileSync(join(s, 'gen/pinned-dates.json'), '{}'); // 内容一变指纹就变，只在临时目录里去掉固定日期
    const file = (p: string, edit: (x: string) => string) => writeFileSync(join(repo, p), edit(readFileSync(join(repo, p), 'utf8')));
    change({ file, src: (l, edit) => file(`sites/nekoarcade.com/gen/src/${l}${PATH}.md`, (x) => {
      const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(x)!, meta = JSON.parse(head!) as Record<string, unknown>;
      const next = edit(meta, body!) ?? body!;
      return `---\n${JSON.stringify(meta, null, 2)}\n---\n${next}`;
    }) });
    const run = spawnSync(process.execPath, [join(s, 'gen/build.ts')], { encoding: 'utf8' });
    await check({ status: run.status, stderr: run.stderr, site: s });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
// 渲染出来：open 里的页收录、进站点地图，其余 noindex、不进；cards 是还出入口卡的语言
async function expectOpen(built: { status: number | null; stderr: string; site: string }, open: string[], cards: string[]) {
  assert.equal(built.status, 0, built.stderr);
  const list = (JSON.parse(readFileSync(join(built.site, '../../catalog/events.json'), 'utf8')) as { events: EventEntry[] }).events;
  checkIndexed(built.site, list.filter((e) => e.approved !== undefined).map((e) => e.id));
  const r = await renderSite(built.site);
  for (const [p, html] of r.html)
    for (const [, to] of html.matchAll(/href="(?:https:\/\/nekoarcade\.com)?((?:\/(?:ja|zh))?\/events\/[^"#?]+)"/g)) assert.ok(r.html.has(to!), `${p} 链到没有发布的 ${to}`);
  for (const [l, prefix] of langs) {
    const path = `${prefix}${PATH}`, on = open.includes(l);
    const html = r.html.get(path); // status 不是 ready 的页引擎不发布
    assert.ok(html || !on, `${path} 该收录却没有发布`);
    if (html) assert.equal(seoOf(html).robots.some((x) => /noindex/.test(x)), !on, `${path} 的 robots 不对：查 gen/events.ts 的 openEventPaths 和 gen/build.ts 的 noindexOf`);
    assert.equal(r.sitemap.includes(`<loc>${BASE}${path}</loc>`), on, `${path} 的站点地图不对`);
    for (const p of LISTS.filter((p) => l !== 'zh' || p !== '/vibe-coded-games'))
      assert.equal(r.html.get(pathOf(prefix, p))!.includes(`<a href="${path}">`), cards.includes(l), `${pathOf(prefix, p)} 的入口卡不对`);
  }
}
test('去掉批准原文再生成：三语活动页都是 noindex、不进站点地图，列表页不挂入口卡', { skip }, () => rebuild(
  ({ file }) => file('catalog/events.json', () => JSON.stringify({ events: [{ id: events[0]!.id, date: events[0]!.date }] })),
  (b) => expectOpen(b, [], [])));
test('批准了但英文稿没写完（没有 finished）：英文 noindex、不进站点地图、不出入口卡，日文照常', { skip }, () => rebuild(
  ({ src }) => src('en', (m) => { delete m.finished; return 'TODO: editorial placeholder\n'; }),
  (b) => expectOpen(b, ['ja'], ['ja', 'zh'])));
test('源稿写了 noindex: true：即使批准了、写完了也照办', { skip }, () => rebuild(
  ({ src }) => src('ja', (m) => { m.noindex = true; }),
  (b) => expectOpen(b, ['en'], ['en', 'zh'])));
test('中文稿没写完：不出中文入口卡，英日不受影响', { skip }, () => rebuild(
  ({ src }) => src('zh', (m) => { delete m.finished; }),
  (b) => expectOpen(b, ['en', 'ja'], ['en', 'ja'])));
test('源稿 status 不是 ready：引擎不发布这一页，不进站点地图，哪个列表都没有链过去的失效链接', { skip }, async () => {
  for (const status of ['draft', 'off']) await rebuild(({ src }) => src('en', (m) => { m.status = status; }), (b) => expectOpen(b, ['ja'], ['ja', 'zh']));
});
test('标了 finished 正文却是空白（换行、空格、只有注释）：构建报错', async () => {
  for (const body of ['\n', '  \n\t\n', '<!-- 稍后写 -->\n']) await rebuild(({ src }) => src('en', () => body),
    (b) => { assert.notEqual(b.status, 0); assert.match(b.stderr, /写了 finished: true，正文却是空白/); });
});
test('标了 finished 却还留着占位字样：构建报错', () => rebuild(
  ({ src }) => src('en', () => 'TODO: editorial placeholder\n'),
  (b) => { assert.notEqual(b.status, 0); assert.match(b.stderr, /写了 finished: true，正文或标题里却还有占位「TODO」/); }));

test('专题页渲染：没有 iframe 和图片，第一屏写明非官方并外链官网；canonical、hreflang、noindex、站点地图、llms.txt 都对', { skip }, () => {
  const NOTICE = { en: /unofficial community guide.*not affiliated/, ja: /非公式ガイド.*主催者ともAsmongoldとも関係ありません/, zh: /非官方的社区指南.*没有关系/ };
  for (const [l, prefix] of langs) {
    const path = `${prefix}${PATH}`, html = rendered!.html.get(path)!, d = dom(path), main = d.querySelector('main')!, seo = seoOf(html);
    assert.equal(main.querySelectorAll('iframe, img, video, embed, object').length, 0, `${path}：不嵌入，也不放主办方的图`);
    const note = main.querySelector('.ev-note')!;
    assert.match(note.textContent!, NOTICE[l], `${path}：H1 下面要写明非官方、和主办方无关`);
    assert.ok([...note.querySelectorAll('a')].some((a) => a.getAttribute('href') === OFFICIAL && a.target === '_blank' && /noopener/.test(a.rel)), `${path}：声明里要外链官网 ${OFFICIAL}`);
    const outside = [...main.querySelectorAll('a')].map((a) => new URL(a.getAttribute('href')!, BASE)).filter((u) => u.origin !== BASE);
    assert.deepEqual(outside.filter((u) => u.origin !== new URL(OFFICIAL).origin).map(String), [], `${path}：专题页的站外链接只许去活动官网`);
    assert.ok(note.compareDocumentPosition(main.querySelector('.prose')!) & 4, `${path}：声明要在正文前面`);
    assert.deepEqual(seo.h1, ["Asmongold's AI Game Jam 2027"]);
    assert.deepEqual(seo.canonical, [`${BASE}${path}`], path);
    assert.deepEqual([...seo.hreflang].sort(), l === 'zh' ? [] : [`en ${BASE}${PATH}`, `ja ${BASE}/ja${PATH}`, `x-default ${BASE}${PATH}`], path);
    assert.equal(seo.robots.some((r) => /noindex/.test(r)), l === 'zh', path);
    assert.equal(rendered!.sitemap.includes(`<loc>${BASE}${path}</loc>`), l !== 'zh', path);
    assert.equal(rendered!.llms.includes(`${BASE}${path}`), l !== 'zh', path);
    assert.ok(seo.title[0]!.length <= 60 && seo.description[0]!.length <= 160, `${path}：标题最多 60、描述最多 160`);
    const faq = main.querySelectorAll('.faq details').length;
    assert.ok(faq >= 3 && faq <= 6, `${path}：常见问题现在有 ${faq} 条`);
  }
  const locs = rendered!.sitemap.match(/<loc>[^<]*/g)!;
  assert.equal(locs.length, 114);
  assert.ok(!locs.some((u) => u.includes('/zh')));
});
test('入口卡只在首页、新收录、Vibe coded 的第 1 页，各一张，链到同语言的专题页', { skip }, () => {
  const want = langs.flatMap(([l, prefix]) => LISTS.filter((p) => l !== 'zh' || p !== '/vibe-coded-games').map((p) => [pathOf(prefix, p), `${prefix}${PATH}`]));
  const got = [...rendered!.html.keys()].flatMap((p) => [...dom(p).querySelectorAll('.ev a')].map((a) => [p, a.getAttribute('href')!]));
  assert.deepEqual(got.sort(), want.sort());
});

// 事实以 2027-01-01 的官网核实为准：金额、日期、人数三语一致；官方没有 itch.io Jam 页；Asmongold 是主持人，不写成主办方
test('专题页的事实三语一致：奖金、日期、前 30 名、评分比重；不写官方 itch.io Jam，不说 Asmongold 主办，写明提交没开放、条款是草案', () => {
  for (const [l, prefix] of langs) {
    const path = `${prefix}${PATH}`, { meta, body } = page(path), all = JSON.stringify(meta.content) + body;
    for (const t of ['50,000', '25,000', '15,000', '10,000', '5,000', 'Kick', 'YouTube', 'Spawn', '40%', '20%', '15%', '10%']) assert.ok(body.includes(t), `${path} 少了 ${t}`);
    assert.match(body, { en: /submissions and voting hadn't opened, and the official terms were still a draft/, ja: /提出も投票もまだ始まっておらず、正式な規約も承認待ちの草案でした/, zh: /提交和投票都还没开放，正式条款仍是待批准的草案/ }[l], path);
    assert.match(body, { en: /AI tools are optional, with no minimum percentage/, ja: /AIを使うかどうかは自由で、最低割合もありません/, zh: /用不用 AI 都可以，没有最低比例/ }[l], path);
    assert.doesNotMatch(all, /itch\.io\/jam|itch\.io (?:game )?jam|(?:organi[sz]ed|run) by Asmongold|Asmongold主催|由 ?Asmongold ?主办/i, path);
    // 会影响参赛资格的限定，简写时不能漏
    for (const re of {
      en: [/person who submitted each finalist game and any other potential winners must verify/, /500 subscribers on YouTube/, /must accept the final terms/, /first published on or after January 1, 2027/, /eligible entries go to the finals once they pass verification/, /each verified voter picks up to three different finalists, again based on trailers/, /apply to every entry, with or without AI/, /no links to play or download/],
      ja: [/決勝に進む作品の提出代表者と、そのほかの受賞候補者は、本人確認/, /YouTubeのチャンネル登録者が500人以上/, /最終版の規約への同意/, /初回公開日は2027年1月1日以降/, /条件を満たす作品のうち上位30作品が、確認を経て/, /確認済みの投票者が、今回も予告編をもとに、異なる作品を/, /すべての参加作品が対象/, /遊ぶためのリンクやダウンロードのリンクはありません/],
      zh: [/入围作品的提交代表和其他可能获奖的人，要核验身份和年龄/, /YouTube 订阅者达到 500 人/, /接受最终条款/, /首次发布日期须在 2027 年 1 月 1 日或之后/, /符合资格的前 30 名通过核验后/, /通过核验的投票者仍按预告片投票，每人最多选三款不同的作品/, /适用于所有参赛作品/, /没有试玩或下载链接/],
    }[l]) assert.match(body, re, path);
    assert.match(all, { en: /you can update the same game.*organizers' approval first/, ja: /同じ作品を更新.*事前に運営の許可/, zh: /更新同一款游戏.*先获得主办方批准/ }[l], path);
    assert.doesNotMatch(body, /<(?:iframe|img)|!\[/, path);
  }
});

// 窄屏表格：金额、日期、时刻连同时区各自写在 <span class="nowrap"> 里，不拆行
const GROUP = /\$[\d,.]+|[\d,]+ ?(?:ドル|美元|gifted subs|件|[个份]赠送订阅)|(?:January|February) \d+|\d+ ?月 ?\d+ ?日|\d{1,2}:\d{2}(?: ?[AP]M)?(?: (?:[A-Z]{2,4}|UTC[+-]\d+))?/g;
const splitGroups = (root: ParentNode) => [...root.querySelectorAll('.prose td')].flatMap((td) => {
  const kept = [...td.querySelectorAll('.nowrap')].map((n) => n.textContent!);
  return (td.textContent!.match(GROUP) ?? []).filter((g) => !kept.some((k) => k.includes(g)));
});
test('日文专题页的表格用严格禁则（小假名不落在行首），英文和中文不受影响', { skip }, () => {
  for (const [l, prefix] of langs) {
    const path = `${prefix}${PATH}`, d = dom(path), cells = [...d.querySelectorAll('.prose th, .prose td')];
    const rules = [...d.querySelectorAll('style')].flatMap((s) => [...s.textContent!.matchAll(/([^{}]+)\{[^{}]*line-break:strict[^{}]*\}/g)].map((m) => m[1]!.trim()));
    assert.ok(cells.length > 0, `${path} 没有表格`);
    for (const c of cells) assert.equal(rules.some((r) => c.matches(r)), l === 'ja', `${path} 的「${c.textContent}」：只有日文表格要 line-break:strict，改 theme/event.html 的样式`);
  }
});
test('专题页表格里的金额、日期、时刻和时区不拆行；漏包的拦得住', { skip }, () => {
  for (const [, prefix] of langs) assert.deepEqual(splitGroups(dom(`${prefix}${PATH}`)), [], `${prefix}${PATH}：这些要写成 <span class="nowrap">…</span>`);
  const sample = new JSDOM('<div class="prose"><table><tr><td><span class="nowrap">January 2</span> 11:59 PM PST</td><td>$1,000</td></tr></table></div>').window.document;
  assert.deepEqual(splitGroups(sample), ['11:59 PM PST', '$1,000']);
});
