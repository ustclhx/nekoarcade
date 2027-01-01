// DiceParty Pool 单页（2027-01-01 主人批准事项 510）：纯外链不嵌入，共用检查在 test/outlink-page.ts。
// 模型出处是作者在本站 /submit 的投稿自述，官网没有公开说明，三语都要写明；含可选外观内购，导语下单独一行、按钮下的说明、正文和卡片都要写。
// 同一作者的 Dice Party Royale 页不许提商城和内购，那条检查只管它自己的页面（test/dice-party-royale-page.test.ts），和本页相反。
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';
import { checkCards, checkDetail, checkModels, checkRendered, LANGS, linksTo, ownCards, page, rowOf, sectionOf, site, sourceErrors, type Game } from './outlink-page.ts';

const OFFICIAL = 'https://diceparty.eu/pool/play/?lang=en', POOL = 'https://diceparty.eu/pool/', TERMS = 'https://diceparty.eu/pool/terms?lang=en', AI_PAGE = 'https://diceparty.eu/ai/';
const GAME: Game = {
  id: 'diceparty-pool', name: 'DiceParty Pool', official: OFFICIAL,
  author: 'Where2Go LTD', authorUrl: 'https://where2go.bg/en', model: 'Claude Code', hub: '/claude-games', released: '2027-01-01',
  lists: ['', '/new'], // Claude 页按分数排，这款 3.4 分排在第 2 页，下面单独查
  submitted: { date: '2027-01-01', quote: 'AI tools: Claude Code, ChatGPT (pictures)' },
  // 2027-01-01 模拟触屏（390×844）打了 10 杆；加塞只在电脑上试过
  touch: [
    ['', { en: 'Drag on the table', ja: '台の上をドラッグ', zh: '在球台上拖动' }],
    ['', { en: 'Pull down the power bar, then release', ja: 'パワーバーを下に引いて離す', zh: '按住力度条往下拉，松手出杆' }],
    ['', { en: 'Not tested', ja: '未確認', zh: '未实测' }],
  ],
};
const langs = Object.entries(LANGS) as [keyof typeof LANGS, string][];
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
const htmlOf = (prefix: string) => marked.parse(page(`${prefix}/games/${GAME.id}`).body, { async: false });

test('DiceParty Pool 详情页：三语外链官网、不嵌入、署名 Where2Go LTD、写明 AI 试玩；英日收录，中文 noindex', () => {
  checkDetail(GAME);
  const row = rowOf(GAME.id);
  assert.deepEqual([row.source_url, row.mobile, row.model_basis, row.scores], [undefined, 'partial', 'stated', { fun: 4, polish: 4, mobile: 3, ai_use: 2 }]);
  const frames = JSON.parse(readFileSync(join(site, '../../catalog/frame-urls.json'), 'utf8')).urls as { id: string }[];
  assert.ok(!frames.some((f) => f.id === GAME.id), '主人定的是不做站内嵌入，不登记站内框地址');
});

// 内购说明：每一处都要写「可选、只是外观」；按钮下的说明还要列全卖什么、明码标价、没有抽奖、不影响输赢
const OPTIONAL = { en: /[Oo]ptional cosmetic purchases/, ja: /見た目(?:だけの|を変えるだけの)任意の課金/, zh: /含可选外观内购/ };
const DETAILS = {
  en: [/euros/, /diamonds/, /theme packs/, /cues/, /30-day VIP/, /season pass/, /[Pp]rices are shown/, /no loot boxes or random draws/, /nothing you buy helps you win/],
  ja: [/ユーロ/, /ダイヤ/, /テーマパック/, /キュー/, /30日間のVIP/, /シーズンパス/, /価格は明示/, /ガチャはなく/, /勝敗にも影響しません/],
  zh: [/欧元/, /钻石/, /外观主题包/, /球杆/, /30 天 VIP/, /赛季通行证/, /明码标价/, /没有抽奖或开箱/, /不影响输赢/],
};
type Places = { 导语下的提示: string; 按钮下的说明: string; 正文: string; 卡片: string };
const purchaseErrors = (l: keyof typeof LANGS, p: Places) => [
  ...Object.entries(p).filter(([, t]) => !OPTIONAL[l].test(t)).map(([k]) => `${l} 的${k}没写明含可选外观内购`),
  ...DETAILS[l].filter((r) => !r.test(p.按钮下的说明)).map((r) => `${l} 的按钮下的说明少了 ${r}`),
];
const places = (l: keyof typeof LANGS, prefix: string): Places => {
  const { meta, body } = page(`${prefix}/games/${GAME.id}`);
  const { blurb } = JSON.parse(readFileSync(join(site, `gen/reviews/${GAME.id}.json`), 'utf8')) as { blurb: Record<string, string> };
  return { 导语下的提示: meta.content.paid ?? '', 按钮下的说明: meta.content.embed_note, 正文: body, 卡片: blurb[l]! };
};
test('DiceParty Pool 内购：三语的导语下的提示、按钮下的说明、正文、卡片都写明含可选外观内购；少了任何一处都拦得住；不写金币入场和价格表', () => {
  for (const [l, prefix] of langs) {
    const ok = places(l, prefix), path = `${prefix}/games/${GAME.id}`;
    assert.deepEqual(purchaseErrors(l, ok), [], `${path}：改 gen/reviews/${GAME.id}.json 再 npm run build`);
    for (const k of Object.keys(ok) as (keyof Places)[]) assert.ok(purchaseErrors(l, { ...ok, [k]: ok[k].replace(new RegExp(OPTIONAL[l], 'g'), '') }).length, `${path}：${k}去掉内购说明要拦住`);
    for (const r of DETAILS[l]) assert.equal(purchaseErrors(l, { ...ok, 按钮下的说明: ok.按钮下的说明.replace(r, '') }).length, 1, `${path}：按钮下的说明少了 ${r} 要拦住`);
    assert.ok(linksTo(htmlOf(prefix), 'diceparty.eu').includes(TERMS), `${path}：内购一节要链到游戏条款`);
    assert.match(ok.正文, { en: /VIP and the season pass are single payments that don't renew/, ja: /VIPとシーズンパスは1回払いで自動更新されない/, zh: /VIP 和赛季通行证是一次性付款，不会自动续费/ }[l], `${path}：条款原文写明 VIP 和赛季通行证都不续费，两样都要写`);
    assert.doesNotMatch(Object.values(ok).join('\n'), /\bcoins?\b|コイン|金币|[€$]\s?\d|\d\s?(?:ユーロ|欧元|euros?)/i, `${path}：不写金币入场，也不写具体价格`);
  }
});

// 首屏内购提示：收录表登记了 purchases 的，导语下面、封面上面单独一行；导语里不再重复
const PAID = { en: 'Optional cosmetic purchases', ja: '見た目だけの任意の課金があります。', zh: '含可选外观内购' };
const paidErrors = (l: keyof typeof LANGS, html: string): string[] => {
  const d = new JSDOM(html).window.document, lines = [...d.querySelectorAll('.paid')];
  if (lines.length !== 1) return [`内购提示有 ${lines.length} 行，应是 1 行`];
  const p = lines[0]!;
  return [
    ...(p.textContent === PAID[l] ? [] : [`内购提示写成了「${p.textContent}」`]),
    ...(p.previousElementSibling?.previousElementSibling?.matches('.lead') && p.parentElement!.matches('.d-head') && p.parentElement!.nextElementSibling?.matches('.d-play') ? [] : ['内购提示要在导语和封面之间']),
    ...(OPTIONAL[l].test(d.querySelector('.lead')!.textContent!) ? ['导语里不再写内购'] : []),
  ];
};
test('首屏内购提示：登记了 purchases 的详情页三语都有单独一行，在导语下面、封面上面；没登记的页面都没有', { skip }, () => {
  const registered = new Set(['catalog-en.jsonl', 'catalog-ja.jsonl'].flatMap((f) => readFileSync(join(site, '../../catalog', f), 'utf8').split('\n').filter((x) => x.trim()).map((x) => JSON.parse(x) as { id: string; purchases?: string }).filter((g) => g.purchases).map((g) => g.id)));
  assert.ok(registered.has(GAME.id), '收录表要写 purchases: cosmetic');
  for (const [path, html] of rendered!.html) {
    const l = path.startsWith('/ja') ? 'ja' : path.startsWith('/zh') ? 'zh' : 'en', id = /\/games\/([^/]+)$/.exec(path)?.[1];
    if (!id || !registered.has(id)) { assert.ok(!html.includes('class="paid"') && !html.includes('.paid{'), `${path}：没登记 purchases，不该有内购提示`); continue; }
    assert.deepEqual(paidErrors(l, html), [], path);
    assert.match(html, /\.paid\{font-size:16px;font-weight:700;max-width:70ch;margin:8px 0 0\}/, `${path}：16px 加粗，和导语隔 8px，颜色跟正文`);
    assert.equal(paidErrors(l, html.replace(/<p class="paid">[^<]*<\/p>/, '')).length, 1, `${path}：去掉这一行要拦住`);
    assert.equal(paidErrors(l, html.replace(/(<p class="lead">[^<]*)/, `$1 ${PAID[l]}`)).length, 1, `${path}：导语里又写一遍要拦住`);
  }
  for (const [l, prefix] of langs) assert.ok(rendered!.html.get(`${prefix}/games/${GAME.id}`)!.includes(`<p class="paid">${PAID[l]}</p>`), `${prefix}/games/${GAME.id} 首屏要有「${PAID[l]}」`);
});

const MADE_H2 = { en: 'How DiceParty Pool was made', ja: 'DiceParty Poolの制作背景', zh: 'DiceParty Pool 是怎么做出来的' };
test('DiceParty Pool 怎么做出来的：三语写明是作者投稿自述（Claude Code 写代码、ChatGPT 画图），官网没有公开说明', () => {
  for (const [l, prefix] of langs) {
    const path = `${prefix}/games/${GAME.id}`, { text, links } = sectionOf(htmlOf(prefix), MADE_H2[l]);
    assert.deepEqual(sourceErrors(GAME, l, { src: '', body: text }, rowOf(GAME.id).model_evidence), [], `${path}：自述的说法要写在这一节`);
    assert.match(text, { en: /Claude Code wrote the code and ChatGPT made the pictures/, ja: /コードはClaude Codeで、画像はChatGPTで作った/, zh: /Claude Code 写代码、ChatGPT 画图/ }[l], path);
    assert.ok(text.includes(GAME.submitted!.quote), `${path}：要照抄表单原文`);
    assert.match(text, { en: /official site has no public statement/, ja: /公式サイトには、本作でのAI利用について公開された説明がありません/, zh: /官网没有公开说明/ }[l], path);
    for (const u of [GAME.authorUrl, POOL, AI_PAGE]) assert.ok(links.some((a) => a[1] === u), `${path} 这一节要链到 ${u}`);
  }
});
test('模型出处检查拦得住：登记了投稿却带「来源」链接、登记了但正文缺自述、没登记又没网址、登记内容和收录表对不上', () => {
  const evidence = rowOf(GAME.id).model_evidence as string, other = { id: 'by-the-way', model: GAME.model };
  for (const [l, prefix] of langs) {
    const body = page(`${prefix}/games/${GAME.id}`).body, one = (errors: string[], want: RegExp) => { assert.equal(errors.length, 1, `${l} ${want}`); assert.match(errors[0]!, want); };
    one(sourceErrors(GAME, l, { src: POOL, body }, evidence), /不能有「来源」链接/);
    one(sourceErrors(GAME, l, { src: '', body: body.replace(/self-reported by the creator|自己申告|作者投稿自述/g, '') }, evidence), /作者投稿自述/);
    one(sourceErrors(other, l, { src: '', body }, evidence), /模型出处要有网址/);
    assert.deepEqual(sourceErrors(other, l, { src: 'https://example.com/post', body: '' }, ''), [], '没登记、有网址的照旧放行');
    one(sourceErrors({ ...GAME, submitted: { ...GAME.submitted!, date: '2027-01-02' } }, l, { src: '', body }, evidence), /model_evidence 要写/);
    one(sourceErrors({ ...GAME, submitted: { ...GAME.submitted!, quote: 'AI tools: ' } }, l, { src: '', body }, evidence), /投稿日期和表单/);
  }
});

test('DiceParty Pool 如实写明：手机要横着拿、没试过的玩法和对战；小屏提示条、按钮文字截断、倒计时不停三处毛病都写', () => {
  const want = {
    en: [/turn the phone sideways/, /no upright layout/, /not a real phone/, /block part of the table/, /were clipped/, /clock keeps running while the Spin window is open/, /didn't try Hard, Rotation, Straight pool, Tournaments, Play with Friends or Real player matches/],
    ja: [/スマホを横に持つ必要/, /縦向き用の画面はなく/, /実機ではなく/, /メッセージが台の中央に重なり/, /途中で切れて/, /Spinの画面を開いている間も30秒の制限時間は減り続けます/, /Hard、Rotation、Straight pool、Tournaments、Play with FriendsやReal playerによる対人戦は試していません/],
    zh: [/把手机横过来拿/, /没有竖屏排版/, /不是真机/, /提示条会压住球台/, /按钮文字被截断/, /打开 Spin 窗口时，30 秒出杆倒计时不会暂停/, /Hard 难度、Rotation、Straight pool、Tournaments，以及 Play with Friends 和 Real player 真人对战都没有试/],
  };
  for (const [l, prefix] of langs) for (const r of want[l]) assert.match(page(`${prefix}/games/${GAME.id}`).body, r, `${prefix}/games/${GAME.id}`);
});

// 玩法表：球数、球号、杆数、局数、分数连同单位写在一个 nowrap 组里，窄屏不拆行
const GROUP = /3 min 21 s|3分21秒|3 分 21 秒|\d+(?:[–～]\d+)? ?(?:points?|shots|full game|reds|colours|点|ショット|ゲーム完走|個|回連続|番|分|杆|局|颗|号球)(?!\d)/g;
const GROUPS = { en: 7, ja: 9, zh: 9 };
const splitGroups = (html: string, count: number): string[] => {
  const root = new JSDOM(html).window.document;
  const cells = [...root.querySelectorAll('td')], kept = (c: Element) => [...c.querySelectorAll('.nowrap')].map((n) => n.textContent!);
  // 一个 nowrap 只抵一组：同一格里有两个「8 号球」时，漏包一个也认得出
  const found = cells.flatMap((c) => {
    const left = kept(c);
    return (c.textContent!.match(GROUP) ?? []).map((g) => { const i = left.findIndex((k) => k.includes(g)); return { g, ok: i >= 0 && left.splice(i, 1).length === 1 }; });
  });
  return found.length === count ? found.filter((x) => !x.ok).map((x) => x.g) : [`认出 ${found.length} 组，应是 ${count} 组`];
};
test('DiceParty Pool 玩法表：三语的球数、杆数、局数、分数和单位不拆行；漏包的拦得住', () => {
  for (const [l, prefix] of langs) {
    const html = htmlOf(prefix);
    assert.deepEqual(splitGroups(html, GROUPS[l]), [], `${prefix}/games/${GAME.id}：写成 <span class="nowrap">…</span>`);
    const spans = (html.match(/<td[^>]*>[^]*?<\/td>/g) ?? []).flatMap((c) => c.match(/<span class="nowrap">[^<]*<\/span>/g) ?? []).filter((s) => s.match(GROUP));
    assert.equal(spans.length, GROUPS[l]);
    for (const s of spans) assert.equal(splitGroups(html.replace(s, s.replace(/<[^>]*>/g, '')), GROUPS[l]).length, 1, `「${s}」去掉 nowrap 要拦住`);
  }
});

test('DiceParty Pool 卡片：英日首页、新收录第 1 页都有，英日 Claude 页也正好一张；链站内详情页，没有「站内直玩」小标；手机要横握，不带 Phone OK / スマホOK 小标', () => {
  checkCards(GAME);
  for (const prefix of ['', '/ja']) {
    const dir = join(site, 'pages', prefix, 'claude-games/page');
    const paths = ['', ...readdirSync(dir).map((f) => `/page/${f.replace(/\.md$/, '')}`)].map((p) => `${prefix}/claude-games${p}`);
    const mine = paths.flatMap((p) => (page(p).meta.content.cards as { id: string; href: string; external: boolean }[]).filter((c) => c.id === GAME.id));
    assert.deepEqual(mine.map((c) => [c.href, c.external]), [[`${prefix}/games/${GAME.id}`, false]], `${prefix}/claude-games 的各页里要正好有一张`);
  }
});
test('DiceParty Pool 卡片：三语列表和英日筛选索引里模型都显示 Claude Code，都带内购说明', { skip }, () => {
  checkModels(GAME, rendered!.html);
  for (const c of ownCards(GAME, rendered!.html)) {
    const l = /^\/zh|^data/.test(c.where) ? (c.where.startsWith('data') ? (c.where.endsWith('ja.json') ? 'ja' : 'en') : 'zh') : c.where.startsWith('/ja') ? 'ja' : 'en';
    assert.match(c.text, OPTIONAL[l], `${c.where} 的卡片要写明含可选外观内购`);
  }
});

const frameErrors = (html: string) => [...new JSDOM(html).window.document.querySelectorAll('iframe,[data-gf-frame],[data-gf-src]')].map((e) => e.outerHTML);
test('DiceParty Pool 渲染后：页面里没有 iframe；内购说明就在按钮下面；官网链接不带 utm；英日互相 hreflang 加 x-default，中文不进站点地图和 llms.txt', { skip }, () => {
  checkRendered(GAME, rendered!.html);
  const base = 'https://nekoarcade.com', self = `/games/${GAME.id}`;
  for (const [l, prefix] of langs) {
    const path = `${prefix}${self}`, html = rendered!.html.get(path)!, d = new JSDOM(html).window.document;
    assert.doesNotMatch(html, /<iframe/i, `${path}：页面里不许有 iframe`);
    assert.deepEqual(frameErrors(html), [], path);
    assert.equal(frameErrors(html.replace('</h1>', `</h1><iframe src="${OFFICIAL}"></iframe>`)).length, 1, `${path}：塞进 iframe 要拦住`);
    assert.match(d.querySelector('.d-play .embed-note')!.textContent!, OPTIONAL[l], `${path}：按钮下面要看得到内购说明`);
    assert.ok(d.querySelector('.d-facts')!.textContent!.includes({ en: 'Playable, with rough spots', ja: '遊べるが一部操作しにくい', zh: '能玩，有些操作别扭' }[l]), `${path}：手机要横握、提示条压台面，资料栏不能写成触屏顺畅`);
    assert.doesNotMatch(d.querySelector('.d-facts')!.innerHTML, /\/pool\/"/, `${path}：资料栏的模型后面不放「来源」链接`);
    const out = [...new Set(linksTo(html, 'diceparty.eu'))];
    assert.deepEqual(out.sort(), [AI_PAGE, POOL, OFFICIAL, TERMS].sort(), `${path}：官网链接只用登记的这几个，不带 utm`);
    assert.doesNotMatch(html, /utm_/i, path);
    const strict = [...d.querySelectorAll('style')].some((s) => /\.prose\{line-break:strict\}/.test(s.textContent!));
    assert.equal(strict, l === 'ja', `${path}：只有日文页用严格禁则，小假名不落在行首（theme/partials/prose.html）`);
    const seo = seoOf(html);
    assert.deepEqual(seo.canonical, [`${base}${path}`], path);
    assert.deepEqual(seo.hreflang.sort(), l === 'zh' ? [] : [`en ${base}${self}`, `ja ${base}/ja${self}`, `x-default ${base}${self}`], path);
    assert.equal(rendered!.sitemap.includes(`<loc>${base}${path}</loc>`), l !== 'zh', path);
    assert.equal(rendered!.llms.includes(`${base}${path}`), l !== 'zh', path);
  }
});

// 有了出处只在投稿里的游戏，讲「模型怎么知道的」的几页就不能再说成都有公开网页可点
const SAYS_SUBMISSION = { en: /in a submission to us|told us in a submission/, ja: /当サイトへの掲載申請/, zh: /投稿给本站|投稿时告诉本站/ };
test('Claude 页（含翻页）、Vibe coded 页、评分说明页：三语讲模型出处时都写到作者投稿给本站这种情况', () => {
  for (const [l, prefix] of langs) for (const p of ['/claude-games', '/claude-games/page/2', '/claude-games/page/3', '/how-we-rate', ...(l === 'zh' ? [] : ['/vibe-coded-games'])]) {
    const { meta, body } = page(`${prefix}${p}`), faq = meta.content.faq as { a: string }[] | undefined;
    assert.match(body, SAYS_SUBMISSION[l], `${prefix}${p} 的正文`);
    if (faq) assert.match(faq[0]!.a, SAYS_SUBMISSION[l], `${prefix}${p} 的常见问题第 1 条`);
  }
});
