// Spawn 站内玩（12-16 主人批准 item 329 Aftershock）：框架地址只认 Spawn 官方嵌入的形状；
// 「在 Spawn 打开」按钮和 WebGPU 提示只出现在 Spawn 嵌入的详情页；Aftershock 英日收录、中文不收录。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { frameUrlOf, isSpawnFrame } from '../sites/nekoarcade.com/gen/frame.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const pages = join(site, 'pages');
const read = (f: string) => readFileSync(f, 'utf8');
const page = (path: string) => parsePage(read(join(pages, pageFile(path)))) as { meta: Record<string, any>; body: string };
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const OK = 'https://www.spawn.co/embed/card/@mattshumer/aftershock';

test('Spawn 嵌入地址：只认 https://www.spawn.co/embed/card/@<作者>/<游戏>', () => {
  assert.equal(frameUrlOf('x', 'yes', `${OK} 实测能加载`), OK);
  assert.equal(frameUrlOf('x', 'yes', `实测：${OK}。`), OK);
  assert.ok(isSpawnFrame(OK));
  assert.equal(frameUrlOf('x', 'no', OK), '', 'embed 不是 yes 的一律外链');
  const bad = [
    'http://www.spawn.co/embed/card/@mattshumer/aftershock',
    'https://spawn.co/embed/card/@mattshumer/aftershock',
    'https://www.spawn.co/embed/@mattshumer/aftershock',
    'https://www.spawn.co/embed/card/mattshumer/aftershock',
    'https://www.spawn.co/embed/card/@mattshumer/aftershock?autoplay=1',
    'https://www.spawn.co/embed/card/@mattshumer/aftershock/extra',
    'https://www.spawn.co/embed/card/@mattshumer',
  ];
  for (const u of bad) {
    assert.ok(!isSpawnFrame(u), u);
    if (/spawn\.co\/embed/.test(u)) assert.throws(() => frameUrlOf('x', 'yes', u), /形状不对/, u);
    else assert.equal(frameUrlOf('x', 'yes', u), '', u);
  }
  // 游戏原页面、别的网站都不算嵌入地址
  assert.equal(frameUrlOf('x', 'yes', 'https://www.spawn.co/@mattshumer/aftershock'), '');
  // itch.io 的照旧
  assert.equal(frameUrlOf('x', 'yes', 'https://itch.io/embed-upload/20389762 直接加载'), 'https://itch.io/embed-upload/20389762');
});

const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
test('Aftershock 详情页：三语都是站内玩，带「在 Spawn 打开」和 WebGPU 提示；英日收录，中文不收录', () => {
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  assert.equal(games.find((g) => g.title === 'Aftershock')?.iframe_url, OK, 'games.json 里 Aftershock 的框架地址应是 Spawn 官方嵌入');
  for (const [l, prefix] of Object.entries(LANGS)) {
    const path = `${prefix}/games/aftershock`;
    const { meta } = page(path);
    assert.equal(meta.template, 'game.html', path);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    assert.deepEqual(meta.content.spawn, { open: ui[l].spawn_open, tip: ui[l].spawn_tip }, path);
    assert.equal(meta.content.g.url, 'https://www.spawn.co/@mattshumer/aftershock', `${path}：「在 Spawn 打开」链原页`);
    assert.match(meta.content.g.author, /Matt Shumer/);
    assert.match(`${meta.title} ${meta.content.h1}`, /GPT-6\.3 Astra/, path);
    assert.doesNotMatch(`${meta.title} ${meta.content.h1}`, /official|公式|官方/i, `${path} 不能写得像 OpenAI 或 Spawn 官方页面`);
  }
  assert.match(page('/games/aftershock').meta.title, /Aftershock Game/);
  assert.match(page('/games/aftershock').meta.content.h1, /Aftershock Browser Game/);
});

test('Spawn 专用的字段只出现在 Spawn 嵌入的详情页，其他页面的 content.ui 不带 Spawn 文字', () => {
  const walk = (d: string): string[] => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => join(d, f));
  for (const f of walk(pages)) {
    const { meta } = parsePage(read(f)) as { meta: Record<string, any> };
    const ui = meta.content?.ui ?? {};
    for (const k of ['spawn_open', 'spawn_tip', 'spawn_embed_note']) assert.ok(!(k in ui), `${f} 的 content.ui 带了 ${k}：Spawn 文字只放进 Spawn 详情页的 content.spawn`);
    if (meta.content?.spawn) assert.ok(/\/games\/aftershock\.md$/.test(f), `${f} 不是 Spawn 嵌入的游戏，却有 content.spawn`);
  }
});
