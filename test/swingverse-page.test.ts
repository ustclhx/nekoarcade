// Swingverse 单页（12-17 主人批准事项 343）：官网 frame-ancestors 只许它自己和 X 嵌入，三语详情页外链「Play on swingverse.app」（新标签、noopener noreferrer）；
// 署名原作者、附 MIT 源码仓库；英日收录、中文不收录；页面写明是 AI 试玩；Astra 专题页第 2 张。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const pages = join(site, 'pages');
const read = (f: string) => readFileSync(f, 'utf8');
const page = (path: string) => parsePage(read(join(pages, pageFile(path)))) as { meta: Record<string, any>; body: string };
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
// 玩家数只照游戏内排行榜写，同一句里带本语言写法的日期（12-17 看到的数）
const PLAYERS_ON: Record<string, RegExp> = { en: /December 17, 2026/, ja: /2026年12月17日/, zh: /2026 年 12 月 17 日/ };
// 英文照排行榜原文写 total players；日中写本语言（不夹英文原词）
const PLAYERS: Record<string, RegExp> = { en: /307,918 total players/, ja: /累計307,918人/, zh: /累计 307,918 名玩家/ };
const REPO = 'https://github.com/earthtojake/swingverse';

test('Swingverse 详情页：三语外链去 swingverse.app 玩、署名作者、附 MIT 源码、写明 AI 试玩；英日收录，中文 noindex', () => {
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.ok(!games.some((g) => g.title === 'Swingverse' || /swingverse/i.test(g.iframe_url)), '官网不许第三方嵌入，Swingverse 不能进 games.json');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/swingverse`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, '2026-12-17', `${path}：放开日写进 content.modified`);
    assert.equal(c.g.url, 'https://swingverse.app', `${path}：主按钮直达官网`);
    assert.equal(c.play_label, ui[l].play_on.replace('{p}', 'swingverse.app'), `${path}：按钮文字按平台生成`);
    assert.equal(c.noreferrer, true, `${path}：去官网的链接加 noreferrer`);
    assert.equal(c.g.author, 'Jake Fitzgerald');
    assert.match(c.g.author_url, /^https:\/\//, `${path}：作者链到作者主页`);
    assert.equal(c.g.source_url, REPO);
    assert.equal(c.g.source_text, ui[l].source_code.replace('{l}', 'MIT'));
    assert.match(c.g.model_src, /^https:\/\//, `${path}：模型出处是作者原话`);
    assert.ok(!('tip' in c), `${path}：没记 WebGPU 要求，不出提示`);
    assert.match(body, AI[l], `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(body, /<iframe/i, `${path} 不放 iframe`);
    assert.doesNotMatch(`${meta.description} ${c.lead} ${body}`, /Codex/i, `${path}：Codex 只出自第三方转述，页面不写`);
    const players = body.split(/(?<=\.)\s+|(?<=。)|\n+/).filter((s) => s.includes('307,918'));
    assert.equal(players.length, 1, `${path}：正文要有一句写游戏内排行榜的累计玩家数 307,918`);
    assert.match(players[0]!, PLAYERS[l]!, `${path}：玩家数要写成 ${PLAYERS[l]!.source}`);
    if (l !== 'en') assert.doesNotMatch(body, /total players/, `${path}：日中正文不夹 total players 原词`);
    assert.match(players[0]!, PLAYERS_ON[l]!, `${path}：写玩家数的那一句要带日期（${PLAYERS_ON[l]!.source}），这个数只代表那天`);
    const head = `${meta.title} ${c.h1}`;
    assert.match(head, /GPT-6\.3 Astra/, path);
    assert.doesNotMatch(head, /official|公式|官方/i, `${path} 不能写得像官方页面`);
    if (l !== 'zh') {
      assert.ok(meta.title.trim().length <= 60, `${path} 标题 ${meta.title.length}`);
      assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length}`);
    }
  }
  const en = page('/games/swingverse').meta;
  assert.match(`${en.title} ${en.content.h1}`, /Swingverse Game/i, '英文 Title / H1 覆盖 swingverse game');
  assert.match(en.content.h1, /^Swingverse\b.*\b(Browser|AI) Game\b/i, '英文 H1 覆盖 swingverse browser game 或 swingverse ai game');
});

test('去原页玩的链接新标签打开；带 noreferrer 的详情页是 rel="noopener noreferrer"，其他详情页不变', () => {
  const R = 'target="_blank" rel="noopener{{#if content.noreferrer}} noreferrer{{/if}}"';
  const detail = read(join(site, 'theme/detail.html'));
  // 英日详情页的去玩链接带 data-go（点了记进「最近开いたゲーム」，事项 351 第 1B 批）
  const GO = '{{#if content.share}} data-go="{{ content.g.id }}"{{/if}}';
  assert.ok(detail.includes(`<a class="outshot" href="{{ content.g.url }}" ${R}${GO}>`), '封面主按钮');
  assert.ok(detail.includes(`<a href="{{ content.g.url }}" ${R}${GO}>{{ content.play_label }}`), '作者框里的「去某某玩」');
  assert.ok(read(join(site, 'theme/partials/facts.html')).includes(`<a href="{{ content.g.url }}" ${R}>`), '信息栏的平台链接');
  // 模板渲染：把条件按 content.noreferrer 展开，主按钮就是这两种写法
  const render = (on: boolean) => R.replace(/\{\{#if content\.noreferrer\}\}(.*?)\{\{\/if\}\}/, on ? '$1' : '');
  assert.equal(render(true), 'target="_blank" rel="noopener noreferrer"');
  assert.equal(render(false), 'target="_blank" rel="noopener"');
  for (const f of readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => /games\/[^/]+\.md$/.test(f))) {
    const { content } = (parsePage(read(join(pages, f))) as { meta: Record<string, any> }).meta;
    const id = f.replace(/\.md$/, '').split('/').pop()!;
    const want = JSON.parse(read(join(site, 'gen/reviews', `${id}.json`))).detail?.noreferrer === true;
    assert.equal('noreferrer' in content, want, `${f}：noreferrer 只给短评写了 detail.noreferrer 的游戏`);
  }
});

test('操控表样式只内联在正文有表格的详情页；全站 style.css 不带；「更多游戏」缩略图懒加载并保留宽高', () => {
  assert.doesNotMatch(read(join(site, 'theme/style.css')), /\.prose (table|th|td)/, '表格样式不进全站共享的 style.css：放在 partials/prose.html 的 content.has_table 条件里');
  const prose = read(join(site, 'theme/partials/prose.html'));
  assert.match(prose, /\{\{#if content\.has_table\}\}<style>\.prose table\{/, 'partials/prose.html 只在 content.has_table 时内联表格样式');
  for (const t of ['detail.html', 'game.html', 'event.html']) assert.ok(read(join(site, 'theme', t)).includes('{{> partials/prose}}'), `${t} 的正文要用 partials/prose（外链和站内玩详情页同一套表格样式）`);
  for (const f of readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))) {
    const { meta, body } = parsePage(read(join(pages, f))) as { meta: Record<string, any>; body: string };
    const hasTable = /^\|(\s*:?-+:?\s*\|)+\s*$/m.test(body);
    assert.equal(meta.content?.has_table === true, hasTable && /^(detail|game|event)\.html$/.test(meta.template), `${f}：has_table 只给正文里有表格的详情页和活动专题页（gen/build.ts 按正文自动判断，不手写）`);
  }
  const style = read(join(site, 'theme/style.css'));
  const toggled = [...prose.matchAll(/(?:classList\.toggle|toggleAttribute)\("([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(toggled.length > 0, 'partials/prose.html 的表格渐隐脚本应通过 classList.toggle / toggleAttribute 切换一个表格专属的类或属性');
  for (const name of toggled) {
    assert.doesNotMatch(style, new RegExp(`(\\.|\\[)${name}(?![\\w-])`), `表格渐隐切换的「${name}」也出现在 theme/style.css 的规则里：会让表格同时命中共享样式（如 .more 改字重和最小高度），换一个表格专属的类名或 data 属性`);
  }
  assert.ok(read(join(site, 'theme/partials/related.html')).includes('<img src="{{ r.cover }}" alt="{{ r.alt }}" aria-hidden="true" width="120" height="95" loading="lazy" decoding="async">'), '「更多游戏」缩略图在正文下方：要懒加载，并保留 width / height 防跳动');
});
