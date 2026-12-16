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
  assert.match(page('/games/aftershock').meta.content.h1, /Aftershock Browser Game/);
});

test('WebGPU 提示只出现在收录表 needs_webgpu=true 的详情页，其他页面的 content.ui 不带它', () => {
  const needs = new Set<string>();
  for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl'])
    for (const l of read(join(root, 'catalog', f)).split('\n')) if (l.trim()) { const g = JSON.parse(l); if (g.needs_webgpu) needs.add(g.id); }
  for (const f of readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))) {
    const { meta } = parsePage(read(join(pages, f))) as { meta: Record<string, any> };
    assert.ok(!('webgpu_tip' in (meta.content?.ui ?? {})), `${f} 的 content.ui 带了 webgpu_tip：只放进需要它的详情页的 content.tip`);
    const id = /games\/([^/]+)\.md$/.exec(f)?.[1];
    assert.equal(!!meta.content?.tip, !!id && needs.has(id), `${f}：content.tip 只给 needs_webgpu=true 的游戏`);
  }
});
