// 「能否嵌入」只认作者原话、作者给的嵌入代码或平台公开条文；「能在框架里加载」是另一回事，记在 frame_loads。
// 出过的事：51 款只凭 itch.io/embed-upload/编号 能加载就标了 embed=yes（2026-12-04 saas总管 抽查退回）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { OWNER_APPROVED, SUBMIT_ALLOWS, embedProblem, unlicensedRepo, type AuthorConsent, type FrameEntry } from '../sites/nekoarcade.com/gen/license.ts';

const dir = join(import.meta.dirname, '..', 'catalog');
const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^catalog-.*\.jsonl$/.test(f)) : [];
const BASIS = ['author_words', 'author_embed_code', 'platform_terms', 'owner_approved'];
// 主人逐款同意的名单：只有名单里的才能写 owner_approved（2026-12-04 主人同意原预览里的 17 款）
const approvals = existsSync(join(dir, 'owner-approvals.json')) ? (JSON.parse(readFileSync(join(dir, 'owner-approvals.json'), 'utf8')) as { embed?: { date: string; ids: string[] } }) : {};
// 允许站内嵌入的官方地址名单（事项 364 起）：每条是主人逐款批准的一款游戏的官网地址，写了批准原文和响应头实测；gen/build.ts 的 frameOf 只认名单里的地址和 itch.io embed-upload
const frameUrls = (JSON.parse(readFileSync(join(dir, 'frame-urls.json'), 'utf8')) as { urls: FrameEntry[] }).urls;
const listedFrame = (id: string) => frameUrls.find((f) => f.id === id);

// Spawn 服务条款 4(j) 禁止 frame、4(o) 禁止聚合站（12-16 saas总管 定）：原页或框架地址的主机是 spawn.co 或它的子域，就不许 embed=yes。
// 按解析后的主机名判断，respawn.com 这类名字里带 spawn 的不算。
const isHost = (url: string, host: string) => {
  // 主机名末尾的点（DNS 根，spawn.co.）去掉再比
  try { const h = new URL(url).hostname.toLowerCase().replace(/\.+$/, ''); return h === host || h.endsWith(`.${host}`); } catch { return false; }
};
const isSpawnHost = (url: string) => isHost(url, 'spawn.co');
const urlsIn = (text: string) => text.match(/https?:\/\/[^\s"'<>)）」”]+/gi) ?? [];
const onHost = (host: string) => (r: { url?: string; frame_loads_evidence?: string }) => [r.url ?? '', ...urlsIn(r.frame_loads_evidence ?? '')].some((u) => isHost(u, host));
const onSpawn = onHost('spawn.co');
// Swingverse 官网只许自己和 X 嵌入（12-17 saas总管 定，事项 343）：响应头 content-security-policy: frame-ancestors 'self' https://x.com https://twitter.com https://*.x.com https://*.twitter.com
// （2026-12-17 curl -sIL https://swingverse.app 实测）。原页或框架地址在 swingverse.app 或它的子域，就不许 embed=yes。
const onSwingverse = onHost('swingverse.app');

test('Spawn 判定按主机名：spawn.co 和子域算，名字相似的别的域名不算', () => {
  for (const u of ['https://spawn.co/@a/b', 'https://www.spawn.co/@mattshumer/aftershock', 'https://wall.spawn.co/w/1', 'https://WWW.SPAWN.CO/x']) assert.ok(isSpawnHost(u), u);
  for (const u of ['https://respawn.com/example-game', 'https://spawn.com/x', 'https://notspawn.co/x', 'https://spawn.co.example.com/x', 'https://example.com/?u=spawn.co', 'spawn.co']) assert.ok(!isSpawnHost(u), u);
  assert.ok(onSpawn({ url: 'https://example.com/g', frame_loads_evidence: '实测 https://www.spawn.co/embed/card/@a/b 能加载' }), '框架地址在 Spawn 也算');
  assert.ok(!onSpawn({ url: 'https://respawn.com/example-game', frame_loads_evidence: 'https://itch.io/embed-upload/1 能加载' }));
  // 主机名带末尾的点、证据里协议写成大写，都还是 Spawn
  assert.ok(isSpawnHost('https://www.spawn.co./@mattshumer/aftershock'), '主机名末尾带点');
  assert.ok(isSpawnHost('https://spawn.co./x'));
  assert.ok(onSpawn({ url: 'https://www.spawn.co./@a/b' }), '原页主机名末尾带点');
  assert.ok(onSpawn({ url: 'https://example.com/g', frame_loads_evidence: '实测 HTTPS://WWW.SPAWN.CO/embed/card/@a/b 能加载' }), '证据里协议大写');
  assert.ok(onSpawn({ url: 'https://example.com/g', frame_loads_evidence: '实测 Https://wall.spawn.co/w/1 能加载' }), '证据里协议大小写混写');
});

test('swingverse.app 判定按主机名：本域和子域算，名字相似的别的域名不算', () => {
  for (const u of ['https://swingverse.app', 'https://swingverse.app/?map=sunset', 'https://www.swingverse.app/', 'https://SWINGVERSE.APP./x']) assert.ok(onSwingverse({ url: u }), u);
  for (const u of ['https://github.com/earthtojake/swingverse', 'https://swingverse.app.example.com/', 'https://notswingverse.app/', 'https://example.com/?u=swingverse.app']) assert.ok(!onSwingverse({ url: u }), u);
  assert.ok(onSwingverse({ url: 'https://example.com/g', frame_loads_evidence: '实测 HTTPS://swingverse.app/ 被 frame-ancestors 拦下' }), '框架地址在 swingverse.app 也算');
});

// 仓库没有开源许可的不许站内嵌入（12-23 事项 392）：公开了仓库的（写了 source_url 或 license，或游戏就放在 GitHub 上），license 是开源许可证的 SPDX 名才可以 embed=yes；
// 空着、「无许可」、名单外的写法都不行。唯一的例外：没有公开仓库的，主人逐款批准、又有作者同意嵌入这个地址的投稿记录。名单和判定和生成脚本共用 gen/license.ts 一份
const rows = files.flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)));

test('没有开源许可的条目：embed 不许为 yes（没有公开仓库、主人批准和作者投稿都齐的除外）；standing-rain、highvale、shuto-edenfall、astra-arcade、tordam 归这条管', () => {
  for (const r of rows.filter((r) => r.embed === 'yes')) assert.equal(embedProblem(r, listedFrame(r.id)), '', `收录表里的 ${r.id} 写了 embed=yes`);
  const sr = rows.find((r) => r.id === 'standing-rain');
  assert.ok(sr && unlicensedRepo(sr), 'standing-rain 的仓库 RezAIT00/agent-demos 没有许可证，license 要写「无许可」');
  for (const id of ['highvale', 'shuto-edenfall', 'astra-arcade', 'tordam']) {
    const r = rows.find((x) => x.id === id);
    assert.ok(r && unlicensedRepo(r), `${id} 没有公开许可，license 要写「无许可」`);
    assert.equal(r.embed, 'no', `${id} 没有作者同意嵌入的原话，只能外链`);
  }
  // 写法变体：空、无许可、随手写的都算没有；有 SPDX 名的、没有仓库的不归这条管
  const src = 'https://github.com/a/b';
  for (const license of [undefined, '', '无许可', 'none', 'All rights reserved', 'CC-BY-NC-4.0', 'AGPL-2.9', 'GPL-9.9', 'mit', 'MIT ']) assert.ok(unlicensedRepo({ url: 'https://example.com/g', source_url: src, license }), String(license));
  assert.ok(unlicensedRepo({ url: 'https://a.github.io/g/' }), '放在 GitHub Pages、没记许可证的也算');
  assert.ok(!unlicensedRepo({ url: 'https://a.github.io/g/', source_url: src, license: 'MIT' }));
  assert.ok(!unlicensedRepo({ url: 'https://a.itch.io/g' }));
});

test('没有许可也能站内嵌入的例外拦得住：公开了仓库的、投稿记录不全或对不上的、缺主人批准的，都不行', () => {
  const p = { id: 'g', url: 'https://example.com/play', license: '无许可' };
  const consent: AuthorConsent = { via: '本站 /submit 投稿', date: '2026-12-31', embed: 'creator allows embedding', allowed_url: 'https://example.com/embed/?lang=en', quote: 'Embed: creator allows embedding (https://example.com/embed/?lang=en&utm_campaign=x)' };
  const f: FrameEntry = { id: 'g', url: 'https://example.com/embed/?lang=en', approved: '主人批准事项 1：示例站内直玩（2026-12-31）', checked: '', author_consent: consent };
  assert.equal(embedProblem(p, f), '', '三样都齐的放行');
  // 公开了仓库却没有许可：批准和投稿都齐也拦
  for (const repo of [{ source_url: 'https://github.com/a/b' }, { url: 'https://a.github.io/g/' }, { url: 'https://github.com/a/b' }, { license: 'All rights reserved' }]) assert.match(embedProblem({ ...p, ...repo }, f), /仓库没有开源许可/, JSON.stringify(repo));
  const { author_consent, ...noConsent } = f;
  const c = (x: Partial<AuthorConsent>): FrameEntry => ({ ...f, author_consent: { ...consent, ...x } });
  for (const [name, bad, want] of [
    ['没有投稿记录', noConsent, /author_consent（/],
    ['原话是拒绝嵌入', c({ quote: 'The creator refuses external embedding.' }), /author_consent\.quote/],
    ['原话把允许改成不允许', c({ quote: 'Embed: not creator allows embedding (https://example.com/embed/?lang=en)' }), /author_consent\.quote/],
    ['投稿选的是只要链接', c({ embed: 'link only', quote: 'Embed: link only' }), /author_consent\.embed.*author_consent\.quote/],
    ['原话没写允许哪个地址', c({ quote: 'Embed: creator allows embedding' }), /author_consent\.quote/],
    ['出处只写日期', c({ via: '2026-12-31' }), /author_consent\.via/],
    ['没有投稿日期', c({ date: '' }), /author_consent\.date/],
    ['投稿日期不存在', c({ date: '2026-02-30' }), /author_consent\.date/],
    ['原话同意的是另一个地址', c({ quote: 'Embed: creator allows embedding (https://example.com/other/)' }), /原话里同意的是 https:\/\/example\.com\/other\//],
    ['记录里同意的是另一个地址', c({ allowed_url: 'https://example.com/other/' }), /author_consent\.allowed_url/],
    ['登记的地址带追踪参数', { ...c({ allowed_url: 'https://example.com/embed/?lang=en&utm_campaign=x' }), url: 'https://example.com/embed/?lang=en&utm_campaign=x' }, /author_consent\.allowed_url/],
    ['没有主人批准', { ...f, approved: '' }, /approved（/],
    ['主人批准还是占位', { ...f, approved: '主人批准事项 TBD：示例站内直玩' }, /approved（/],
    ['批准只有编号没有原文', { ...f, approved: '主人批准事项 1：' }, /approved（/],
    ['名单里没有这一款', undefined, /approved（.*author_consent/],
    ['拿别的游戏的批准来用', { ...f, id: 'other' }, /approved（.*author_consent/],
  ] as [string, FrameEntry | undefined, RegExp][]) assert.match(embedProblem(p, bad), want, name);
});

test('官网名单里的条目必须写明许可状态：空着的不放行，写了开源许可证却没写仓库地址的也不放行；名单外的 itch.io 上传照旧', () => {
  const f: FrameEntry = { id: 'g', url: 'https://example.com/embed/', approved: '主人批准事项 1：示例站内直玩（2026-12-31）', checked: '' };
  const p = { id: 'g', url: 'https://example.com/play' };
  for (const license of [undefined, '', ' ', null as unknown as undefined]) assert.match(embedProblem({ ...p, license }, f), /收录表却没写 license/, `license 是 ${JSON.stringify(license)}，也没有投稿记录`);
  assert.match(embedProblem({ ...p, license: 'MIT' }, f), /没写 source_url/);
  for (const source_url of ['', '仓库地址待补']) assert.match(embedProblem({ ...p, license: 'MIT', source_url }, f), /没写 source_url/);
  assert.equal(embedProblem({ ...p, license: 'MIT', source_url: 'https://github.com/a/b' }, f), '', '有公开许可证的走原流程');
  assert.match(embedProblem({ ...p, license: '无许可' }, f), /author_consent/, '写了「无许可」的要有投稿记录');
  assert.equal(embedProblem({ id: 'i', url: 'https://a.itch.io/g' }), '', '名单外的 itch.io 上传不用写 license');
});

test('投稿里「允许嵌入」的写法和表单一致：表单改了字，gen/license.ts 的 SUBMIT_ALLOWS 要跟着改', () => {
  assert.ok(readFileSync(join(import.meta.dirname, '../sites/nekoarcade.com/theme/script.js'), 'utf8').includes(`'Embed: ' + (allow ? '${SUBMIT_ALLOWS}' : 'link only')`));
});

for (const f of files) {
  test(`${f}：能否嵌入的依据合格`, () => {
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const r = JSON.parse(line);
      const where = `${f} 里的 ${r.id}`;
      if (onSpawn(r)) assert.notEqual(r.embed, 'yes', `${where}：Spawn 上的游戏不许站内嵌入，把 embed 改成 no——Spawn 服务条款 4(j) 禁止 frame、4(o) 禁止聚合站（https://www.spawn.co/terms-of-service）`);
      if (onSwingverse(r)) assert.notEqual(r.embed, 'yes', `${where}：swingverse.app 的游戏不许站内嵌入，把 embed 改成 no——官网响应头 frame-ancestors 只许它自己和 x.com / twitter.com 嵌入（2026-12-17 curl -sIL https://swingverse.app 实测）`);
      if (r.embed !== 'yes') continue;
      assert.ok(BASIS.includes(r.embed_basis), `${where}：embed=yes 要写 embed_basis（${BASIS.join(' / ')}）；只是能在框架里加载的，embed 写 no，加载情况记在 frame_loads`);
      if (r.embed_basis === 'owner_approved') {
        const listed = listedFrame(r.id);
        assert.ok((approvals.embed?.date && approvals.embed.ids.includes(r.id)) || OWNER_APPROVED.test(listed?.approved ?? ''), `${where}：owner_approved 只给 catalog/owner-approvals.json 名单里的游戏（主人逐款同意、写了日期），或 catalog/frame-urls.json 里登记了主人批准原文的官方地址；都不在的要先问主人`);
        if (listed) assert.ok(urlsIn(r.frame_loads_evidence ?? '').some((u) => u.replace(/[，。；]+$/, '') === listed.url), `${where}：frame_loads_evidence 要写名单里这个地址（${listed.url}）的实测结果`);
        assert.equal(r.frame_loads, 'yes', `${where}：主人同意站内玩的也要实测能在框架里加载（frame_loads=yes）`);
        continue;
      }
      assert.ok(typeof r.embed_quote === 'string' && r.embed_quote.trim().length >= 8, `${where}：embed=yes 要在 embed_quote 里抄下作者原话或条文原文`);
      const url = String(r.embed_source ?? '');
      assert.ok(/^https:\/\//.test(url), `${where}：embed_source 写原话或条文所在的网址`);
      assert.ok(!/itch\.io\/embed-upload\//.test(url) && !/itch\.zone/.test(url), `${where}：游戏文件地址能加载不算依据，embed_source 要指向作者说明或平台条文`);
    }
  });
}

// 站内玩多一款，这两页的统计数字就过时（事项 364、436 都要跟着改）
test('评分说明页和版权页三语写的站内玩数量（合计、itch.io、官网）和 games.json 一致', () => {
  const site = join(import.meta.dirname, '../sites/nekoarcade.com');
  const urls = (JSON.parse(readFileSync(join(site, 'games/games.json'), 'utf8')) as { iframe_url: string }[]).map((g) => g.iframe_url);
  const itch = urls.filter((u) => u.startsWith('https://itch.io/embed-upload/')).length, own = urls.length - itch;
  const word = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][own] ?? String(own);
  const want: Record<string, RegExp[]> = {
    en: [new RegExp(`\\bfor ${urls.length} games\\b`, 'i'), new RegExp(`\\b${itch} (itch\\.io )?uploads\\b`), new RegExp(`\\b${word} (games?['’]s? official sites?|official game sites?)`)],
    ja: [new RegExp(`(?<!\\d)${urls.length}作品`), new RegExp(`アップロード${itch}作品`), new RegExp(`公式サイト${own}作品`)],
    zh: [new RegExp(`有 ${urls.length} 款`), new RegExp(`(?<!\\d)${itch} 款(是)? itch\\.io`), new RegExp(`(?<!\\d)${own} 款(是)?游戏官网`)],
  };
  for (const [l, res] of Object.entries(want)) for (const p of ['how-we-rate', 'copyright']) {
    const text = readFileSync(join(site, `gen/src/${l}/${p}.md`), 'utf8');
    for (const re of res) assert.match(text, re, `gen/src/${l}/${p}.md 的站内玩数量过时了：现在共 ${urls.length} 款，itch.io ${itch} 款，官网 ${own} 款`);
  }
});

// 数字只在上面两页维护；其他入口页说到站内玩时不写数量，也不说成只有 itch.io 一种（首页常见问题漏改过两次）
test('除评分说明页和版权页外，站点页面说到站内玩时不写数量、不只提 itch.io；首页常见问题链到评分说明页', () => {
  const src = join(import.meta.dirname, '../sites/nekoarcade.com/gen/src');
  const ON = /inside our page|inside ours|on the page|author's own|ページ内|サイト内の枠|作者自身|本站页面|本站的框|页面里直接|作者自己/;
  const wrong = (t: string) => t.split(/(?<=[。；;\n])|(?<=\.)\s/).filter((x) => ON.test(x) && (/\d+ ?(games|uploads|show|作品|款|本)/.test(x) || /author's own itch\.io|作者自身がitch\.io|作者自己在 ?itch\.io/.test(x)));
  for (const l of ['en', 'ja', 'zh']) for (const f of readdirSync(join(src, l)).filter((f) => f.endsWith('.md') && !['how-we-rate.md', 'copyright.md'].includes(f)))
    assert.deepEqual(wrong(readFileSync(join(src, l, f), 'utf8')), [], `gen/src/${l}/${f}：站内玩的数量只写在评分说明页和版权页，这里改成链接过去`);
  for (const [l, prefix] of [['en', ''], ['ja', '/ja'], ['zh', '/zh']] as const) assert.match(readFileSync(join(src, l, 'index.md'), 'utf8'), new RegExp(`"href": "${prefix}/how-we-rate"`), `${l} 首页常见问题要链到评分说明页`);
  for (const t of ["For 17 games we show the author's own itch.io upload inside our page.", 'most link out to play, and 17 show the author\'s own upload on the page.', '17作品だけは、作者自身がitch.ioにアップロードしたものをページ内で表示しています。', '有 17 款在页面里直接展示作者自己上传的版本。']) assert.equal(wrong(t).length, 1, `这条检查要拦得住「${t}」`);
});

test('允许站内嵌入的官方地址名单：每条有主人批准原文和响应头实测，不能是 Spawn 或 swingverse.app，一款只登记一次', () => {
  const ids = new Set<string>();
  for (const f of frameUrls) {
    const where = `catalog/frame-urls.json 的 ${f.id}`;
    assert.ok(!ids.has(f.id), `${where} 登记了两次`);
    ids.add(f.id);
    assert.match(f.url, /^https:\/\//, `${where}：地址要 https`);
    assert.ok(!isHost(f.url, 'spawn.co') && !isHost(f.url, 'swingverse.app'), `${where}：Spawn 条款禁止 frame，swingverse.app 只许自己和 X 嵌入，不能进名单`);
    assert.match(f.approved, OWNER_APPROVED, `${where}：approved 照抄主人的批准记录，编号后面要有原文`);
    for (const r of rows.filter((x) => x.id === f.id)) assert.ok(r.license, `${where}：收录表要写明 license（SPDX 名或「无许可」）`);
    assert.ok(/X-Frame-Options/.test(f.checked) && /frame-ancestors/.test(f.checked), `${where}：checked 要写 X-Frame-Options 和 CSP frame-ancestors 的实测`);
  }
});
