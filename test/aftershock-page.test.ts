// Aftershock 单页（12-16 主人批准 item 329）：Spawn 条款不许嵌入，三语详情页外链「去 Spawn 玩」；
// WebGPU 提示由收录表 needs_webgpu 驱动，只出现在需要它的详情页；英日收录、中文不收录；页面写明是 AI 试玩。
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
const URL = 'https://www.spawn.co/@mattshumer/aftershock';
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const AI: Record<string, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 代理/ };

test('Aftershock 详情页：三语外链去 Spawn 玩、带 WebGPU 提示、写明 AI 试玩；英日收录，中文不收录', () => {
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string }[];
  assert.ok(!games.some((g) => g.title === 'Aftershock'), 'Spawn 条款禁止嵌入，Aftershock 不能进 games.json');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/aftershock`;
    const { meta, body } = page(path);
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    assert.equal(meta.content.g.url, URL, `${path}：主按钮直达原页`);
    assert.equal(meta.content.play_label, ui[l].play_on.replace('{p}', 'Spawn'));
    assert.equal(meta.content.tip, ui[l].webgpu_tip, path);
    assert.equal(meta.content.g.author, 'Matt Shumer');
    assert.equal(meta.content.g.author_url, 'https://www.spawn.co/@mattshumer');
    assert.match(meta.content.g.model_src, /^https:\/\/x\.com\/mattshumer_\/status\/\d+$/, `${path}：模型出处是作者原帖`);
    assert.equal(meta.content.g.is_played, true);
    assert.match(body, AI[l], `${path} 正文要写明是 AI 试玩`);
    assert.match(`${meta.title} ${meta.content.h1}`, /GPT-6\.3 Astra/, path);
    assert.doesNotMatch(`${meta.title} ${meta.content.h1}`, /official|公式|官方/i, `${path} 不能写得像 OpenAI 或 Spawn 官方页面`);
  }
  assert.match(page('/games/aftershock').meta.title, /Aftershock Game/);
  assert.match(page('/games/aftershock').meta.content.h1, /3D City Destruction Browser Game/);
});

test('Aftershock 这一页专有的排版：H1 里 GPT-6.3 Astra 不断开、封面铺满、作者框不重复「去 Spawn 玩」；别的详情页都不带这些字段', () => {
  for (const prefix of Object.values(LANGS)) {
    const { meta } = page(`${prefix}/games/aftershock`);
    const c = meta.content;
    assert.ok(!('noreferrer' in c), 'Aftershock 不加 noreferrer（输出不变）');
    assert.ok(!('source_url' in c.g), 'Aftershock 没有源码仓库');
    const parts = c.h1_parts as { text: string; keep?: boolean }[];
    assert.equal(parts.map((p) => p.text).join(''), c.h1, '拆开的 H1 拼回去要和 content.h1 一样');
    const kept = parts.filter((p) => p.keep).map((p) => p.text);
    assert.ok(kept.includes('GPT-6.3 Astra'), `${prefix} H1 里 GPT-6.3 Astra 要整段不断行`);
    if (prefix === '/ja') assert.ok(kept.some((k) => k.includes('都市')), '日文 H1 的「都市」不断开');
    if (prefix === '/zh') assert.ok(kept.some((k) => k.includes('城市')), '中文 H1 的「城市」不断开');
    assert.equal(c.prose_class, 'keys', '正文按键显示成键盘标签');
    assert.equal(c.single_play_link, true);
    assert.equal(c.g.cover_fill, true);
    assert.doesNotMatch(c.embed_note, /Play on|遊ぶ|去 Spawn 玩/, '封面下的说明不再重复「去 Spawn 玩」');
  }
  for (const f of readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => /games\/[^/]+\.md$/.test(f) && !/(aftershock|swingverse|strada-passo-sera|standing-rain|highvale|shuto-edenfall|astra-arcade|tordam|blind-crest|dice-party-royale|ridgeline-mtb|diceparty-pool)\.md$/.test(f))) {
    const { content } = (parsePage(read(join(pages, f))) as { meta: Record<string, any> }).meta;
    for (const k of ['h1_parts', 'prose_class', 'single_play_link', 'noreferrer']) assert.ok(!(k in content), `${f} 不该有 ${k}`);
    assert.ok(!('cover_fill' in content.g), `${f} 不该有 cover_fill`);
    assert.ok(!('source_url' in content.g), `${f} 不该有 source_url（只给收录表写了源码仓库的游戏）`);
  }
});

test('Astra 专题页 Aftershock 卡片用左上留空的实机截图，详情页大图仍是作者封面', () => {
  const covers = JSON.parse(read(join(site, 'gen/covers.json'))) as Record<string, { src: string; card?: string }>;
  assert.match(covers.aftershock!.card ?? '', /^\/_a\/card-aftershock\.[0-9a-f]{10}\.jpg$/);
  for (const prefix of Object.values(LANGS)) {
    const card = (page(`${prefix}/gpt-6-3-astra-games`).meta.content.cards as { title: string; cover: string }[]).find((c) => c.title === 'Aftershock');
    assert.equal(card!.cover, covers.aftershock!.card);
    assert.equal(page(`${prefix}/games/aftershock`).meta.content.g.cover, covers.aftershock!.src);
  }
});

test('WebGPU 提示只出现在收录表 needs_webgpu=true 的详情页，有官方出处，不点名浏览器品牌推荐；其他页面的 content.ui 不带它', () => {
  const needs = new Set<string>();
  for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl'])
    for (const l of read(join(root, 'catalog', f)).split('\n')) if (l.trim()) {
      const g = JSON.parse(l);
      if (!g.needs_webgpu) continue;
      needs.add(g.id);
      assert.match(g.needs_webgpu_source, /^https:\/\//, `${g.id}：needs_webgpu 要记官方出处网址`);
      assert.match(g.needs_webgpu_quote, /WebGPU/, `${g.id}：needs_webgpu_quote 抄写明 WebGPU 的原文`);
    }
  for (const l of Object.keys(LANGS)) assert.doesNotMatch(ui[l].webgpu_tip, /Chrome|Edge/, `${l} 的 WebGPU 提示不点名 Chrome / Edge（官方只说要支持 WebGPU 的浏览器、电脑版 Firefox 不行）`);
  for (const f of readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))) {
    const { meta } = parsePage(read(join(pages, f))) as { meta: Record<string, any> };
    assert.ok(!('webgpu_tip' in (meta.content?.ui ?? {})), `${f} 的 content.ui 带了 webgpu_tip：只放进需要它的详情页的 content.tip`);
    const id = /games\/([^/]+)\.md$/.exec(f)?.[1];
    assert.equal(!!meta.content?.tip, !!id && needs.has(id), `${f}：content.tip 只给 needs_webgpu=true 的游戏`);
  }
});
