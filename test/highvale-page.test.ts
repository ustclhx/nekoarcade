// Highvale 单页（12-24 主人批准事项 404）：作者没有公开许可，三语详情页只外链官网（新标签、noopener noreferrer），不站内嵌入；
// Vale Free Drive 是同一作者三天后发的另一款姊妹作，不是 Highvale 的别名或入口：单独一节写，不写成同一个游戏，不链它的离线安装包；
// 署名作者 @Morax_Hub 和 GPT-6.3 Astra；英日收录、中文不收录；写明 AI 试玩；Astra、Vibe coded、首页、新收录第 1 页都有卡。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { unlicensedRepo } from '../sites/nekoarcade.com/gen/license.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const page = (path: string) => parsePage(read(join(site, 'pages', pageFile(path)))) as { meta: Record<string, any>; body: string };
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const ID = 'highvale';
const cover = JSON.parse(read(join(site, 'gen/covers.json')))[ID] as { src: string; w: number; h: number };
const OFFICIAL = 'https://highvale.basicdough1.chatgpt.site/';
const FREE_DRIVE = 'https://vale-drive.basicdough1.chatgpt.site/';
const row = read(join(root, 'catalog/catalog-en.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((g) => g.id === ID);
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
// 模型依据只有发布帖的标签：标题、描述、导语、正文都不许写成已经确定「用 GPT-6.3 Astra 做的」
const MADE_WITH = /Astra\s*製|Astraで(作|制作|開発)|(made|built|created|developed|powered) (with|by|using|in) (OpenAI's )?GPT-6\.3 Astra|(用|由)\s*GPT-6\.3 Astra\s*(做|制作|开发|生成)|Astra\s*(做的|制作的)/i;
const HUMAN = /hand-tested|human (editor|tester)s? (played|tested)|we \(humans\)|人工实测|真人(试玩|实测)|人が実際に|人間が(遊|プレイ)/i;
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;

test('Highvale 详情页：三语外链官网、不嵌入、署名 @Morax_Hub 和 GPT-6.3 Astra、写明 AI 试玩；英日收录，中文 noindex', () => {
  assert.equal(row.embed, 'no', '作者没有公开许可，embed 只能是 no');
  assert.ok(unlicensedRepo(row), 'license 要写「无许可」，改成 embed=yes 才会被拦住');
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.ok(!games.some((g) => g.title === row.title || /basicdough1/i.test(g.iframe_url)), 'Highvale 不能进 games.json（站内玩）');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, '2026-12-24');
    assert.equal(c.g.url, OFFICIAL);
    assert.equal(c.play_label, ui[l]!.play_official);
    assert.equal(c.g.author, 'Morax Hub');
    assert.equal(c.g.author_url, 'https://x.com/Morax_Hub');
    assert.equal(c.g.model, 'GPT-6.3 Astra');
    assert.match(c.g.model_src, /^https:\/\//, `${path}：模型出处要有网址`);
    assert.equal(c.crumb?.href, `${prefix}/gpt-6-3-astra-games`);
    assert.equal(c.h1, 'Highvale', `${path}：H1 只写游戏名`);
    assert.ok(meta.title.length <= 60, `${path} 标题 ${meta.title.length} 字，不超过 60`);
    // 依据只有发布帖的标签：描述和正文写「作者标注」，不直接写成用它做的
    assert.match(meta.description, { en: /tagged GPT-6\.3 Astra by its author/, ja: /GPT-6\.3 Astraのタグ/, zh: /作者.*标签标注了 GPT-6\.3 Astra/ }[l]!, path);
    assert.doesNotMatch([meta.title, meta.description, c.h1, c.lead, body].join('\n'), MADE_WITH, `${path}：依据只有作者的标签，不能写成确定用 GPT-6.3 Astra 做的，改 gen/reviews/${ID}.json`);
    assert.ok(body.includes('#gptastra63') && body.includes('https://x.com/Morax_Hub/status/2132847604715110525'), `${path} 正文要写明标签并链原帖`);
    for (const [where, text] of Object.entries({ 标题和描述: `${meta.title} ${meta.description}`, 正文: `${c.lead} ${body}` }))
      for (const name of ['Highvale', 'Vale Free Drive', 'GPT-6.3 Astra']) assert.ok(text.includes(name), `${path} 的${where}要有 ${name}`);
    const vale = body.split(/^## /m).filter((s) => s.split('\n')[0]!.includes('Vale Free Drive'));
    assert.equal(vale.length, 1, `${path}：Vale Free Drive 要单独一节`);
    assert.match(vale[0]!, { en: /separate game/, ja: /別のゲーム/, zh: /另一款游戏/ }[l]!, `${path}：Vale Free Drive 是独立的姊妹作，要写明不是同一个游戏`);
    assert.ok(vale[0]!.includes(FREE_DRIVE) && vale[0]!.includes('https://x.com/Morax_Hub/status/2134058203474481416'), `${path}：这一节要有它的官网和模型出处`);
    assert.doesNotMatch(body, /\.(apk|zip|exe)\b/i, `${path} 不链离线安装包`);
    assert.match(body, /@Morax_Hub/, `${path} 正文要署名作者`);
    assert.match(body, AI[l]!, `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(`${meta.description} ${c.lead} ${body}`, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe|\bMIT\b|open[- ]source game|オープンソースのゲーム|开源游戏/i, `${path}：不嵌入，也不能写成开源`);
    assert.doesNotMatch(`${meta.title} ${c.h1}`, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
  }
});

test('Highvale 卡片：英日 Astra、Vibe coded、首页、新收录第 1 页都有，链站内详情页，没有「站内直玩」小标，手机小标只在 mobile=yes 时出', () => {
  for (const prefix of ['', '/ja'])
    for (const list of ['/gpt-6-3-astra-games', '/vibe-coded-games', '', '/new']) {
      const card = (page(`${prefix}${list}` || '/').meta.content.cards as Record<string, any>[]).find((c) => c.id === ID);
      assert.ok(card, `${prefix}${list || '/'} 第 1 页没有 Highvale`);
      assert.deepEqual([card.href, card.external, card.tags.on, !!card.tags.phone], [`${prefix}/games/${ID}`, false, false, row.mobile === 'yes'], `${prefix}${list || '/'}`);
    }
});

test('渲染后：没有播放器和 iframe；首屏大按钮去 Highvale 官网，正文另链姊妹作 Vale Free Drive；所有出站链接都是新标签、noopener noreferrer', { skip }, () => {
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/${ID}`;
    const d = new JSDOM(rendered!.html.get(path)!).window.document;
    assert.equal(d.querySelectorAll('iframe,[data-gf-frame],[data-gf-src]').length, 0, `${path}：不许有站内框`);
    assert.equal(d.querySelector('a.outshot')?.getAttribute('href'), OFFICIAL);
    assert.equal(d.querySelector('a.outshot .btn')?.textContent?.trim(), `${ui[l]!.play_official} ↗`);
    const img = d.querySelector('a.outshot img')!;
    assert.deepEqual([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')], [cover.src, String(cover.w), String(cover.h)], `${path}：封面宽高要等于图片真实宽高（gen/covers.json 的 w、h）`);
    assert.ok(d.querySelector(`.d-prose a[href="${FREE_DRIVE}"]`), `${path} 正文要链 Vale Free Drive 官网`);
    const out = [...d.querySelectorAll('.d-head a, .d-play a, .d-prose a, .d-facts a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    assert.ok(out.length >= 5, path);
    for (const a of out) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 的 ${a.getAttribute('href')}：正文里的写成 <a href="…" target="_blank" rel="noopener noreferrer">`);
  }
});

test('下定论的模型说法拦得住，现在的写法不误报', () => {
  for (const s of ['GPT-6.3 Astra製ドライブゲーム', 'GPT-6.3 Astraで作られた', 'a driving game made with GPT-6.3 Astra', 'Built with GPT-6.3 Astra', '用 GPT-6.3 Astra 做的驾驶游戏']) assert.match(s, MADE_WITH);
  for (const s of ['GPT-6.3 Astraのドライブゲーム', 'tagged GPT-6.3 Astra by its author', '作者用标签标注了 GPT-6.3 Astra', 'GPT-6.3 Astraに触れている根拠は、このタグだけです']) assert.doesNotMatch(s, MADE_WITH);
});
