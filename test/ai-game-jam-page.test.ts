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

test('活动专题页只放开主人批准过的：id、日期、批准原文和固定名单一字不差；没有批准原文的都是 noindex', () => {
  const open = events.filter((e) => e.approved !== undefined);
  assert.deepEqual(open.map(({ id, date, approved }) => ({ id, date, approved })), APPROVED, 'catalog/events.json 里写了 approved 的活动和名单不一致：没批准的删掉 approved；新批准的把原文加进本文件的 APPROVED 和 gen/events.ts 的 OWNER_EVENTS');
  assert.deepEqual(eventErrors(events, LISTS), []);
  for (const [l, prefix] of langs)
    for (const f of readdirSync(join(site, 'pages', prefix, 'events'))) {
      const id = f.replace(/\.md$/, ''), { noindex } = page(`${prefix}/events/${id}`).meta as unknown as { noindex: boolean };
      assert.equal(noindex, l === 'zh' || !APPROVED.some((e) => e.id === id), `${prefix}/events/${id}：只有批准过的英日页收录，改 catalog/events.json，不要手改页面`);
    }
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
test('去掉批准原文再生成：三语活动页都变成 noindex，列表页不挂入口卡', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'neko-event-'));
  try {
    const repo = join(tmp, 'repo'), s = 'sites/nekoarcade.com';
    symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
    mkdirSync(join(repo, s), { recursive: true });
    for (const f of readdirSync(join(root, 'catalog')).filter((f) => /\.jsonl?$/.test(f))) cpSync(join(root, 'catalog', f), join(repo, 'catalog', f));
    for (const d of ['gen', 'games']) cpSync(join(root, s, d), join(repo, s, d), { recursive: true });
    writeFileSync(join(repo, 'package.json'), '{"type":"module"}');
    writeFileSync(join(repo, 'catalog/events.json'), JSON.stringify({ events: [{ id: events[0]!.id, date: events[0]!.date }] }));
    // 入口卡没了，这几页的指纹会变：只在临时目录里去掉固定日期
    writeFileSync(join(repo, s, 'gen/pinned-dates.json'), '{}');
    const run = spawnSync(process.execPath, [join(repo, s, 'gen/build.ts')], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    for (const [, prefix] of langs) {
      assert.match(readFileSync(join(repo, s, `pages${prefix}${PATH}.md`), 'utf8'), /"noindex": true/, `${prefix}${PATH} 没有批准原文还放开了收录：查 gen/build.ts 的 noindexOf`);
      assert.doesNotMatch(readFileSync(join(repo, s, `pages${prefix}/new.md`), 'utf8'), /asmongold/i);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('专题页渲染：没有 iframe 和图片，第一屏写明非官方并外链官网；canonical、hreflang、noindex、站点地图、llms.txt 都对', { skip }, () => {
  const NOTICE = { en: /unofficial community guide.*not affiliated/, ja: /非公式ガイド.*主催者ともAsmongoldとも関係ありません/, zh: /非官方的社区指南.*没有关系/ };
  for (const [l, prefix] of langs) {
    const path = `${prefix}${PATH}`, html = rendered!.html.get(path)!, d = dom(path), main = d.querySelector('main')!, seo = seoOf(html);
    assert.equal(main.querySelectorAll('iframe, img, video, embed, object').length, 0, `${path}：不嵌入，也不放主办方的图`);
    const note = main.querySelector('.ev-note')!;
    assert.match(note.textContent!, NOTICE[l], `${path}：H1 下面要写明非官方、和主办方无关`);
    assert.ok([...note.querySelectorAll('a')].some((a) => a.getAttribute('href') === OFFICIAL && a.target === '_blank' && /noopener/.test(a.rel)), `${path}：声明里要外链官网 ${OFFICIAL}`);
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
    assert.match(body, { en: /submissions and voting haven't opened, and the official terms are still a draft/, ja: /提出も投票もまだ始まっておらず、正式な規約も承認待ちの草案/, zh: /提交和投票都还没开放，正式条款仍是待批准的草案/ }[l], path);
    assert.match(body, { en: /AI tools are optional, with no minimum percentage/, ja: /AIを使うかどうかは自由で、最低割合もありません/, zh: /用不用 AI 都可以，没有最低比例/ }[l], path);
    assert.doesNotMatch(all, /itch\.io\/jam|itch\.io (?:game )?jam|(?:organi[sz]ed|run) by Asmongold|Asmongold主催|由 ?Asmongold ?主办/i, path);
    assert.doesNotMatch(body, /<(?:iframe|img)|!\[/, path);
  }
});

// 窄屏表格：金额、日期、时刻连同时区各自写在 <span class="nowrap"> 里，不拆行
const GROUP = /\$[\d,.]+|[\d,]+ ?(?:ドル|美元|gifted subs|件|个赠送订阅)|(?:January|February) \d+|\d+ ?月 ?\d+ ?日|\d{1,2}:\d{2}(?: ?[AP]M)?(?: (?:[A-Z]{2,4}|UTC[+-]\d+))?/g;
const splitGroups = (root: ParentNode) => [...root.querySelectorAll('.prose td')].flatMap((td) => {
  const kept = [...td.querySelectorAll('.nowrap')].map((n) => n.textContent!);
  return (td.textContent!.match(GROUP) ?? []).filter((g) => !kept.some((k) => k.includes(g)));
});
test('专题页表格里的金额、日期、时刻和时区不拆行；漏包的拦得住', { skip }, () => {
  for (const [, prefix] of langs) assert.deepEqual(splitGroups(dom(`${prefix}${PATH}`)), [], `${prefix}${PATH}：这些要写成 <span class="nowrap">…</span>`);
  const sample = new JSDOM('<div class="prose"><table><tr><td><span class="nowrap">January 2</span> 11:59 PM PST</td><td>$1,000</td></tr></table></div>').window.document;
  assert.deepEqual(splitGroups(sample), ['11:59 PM PST', '$1,000']);
});
