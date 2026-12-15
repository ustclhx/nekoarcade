import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (file: string) => readFileSync(file, 'utf8');
const page = (pages: string, path: string) => parsePage(read(join(pages, pageFile(path)))).meta as {
  title: string; description: string; noindex: boolean;
  content: { h1: string; tab: string; cards: { href: string; score: string; external: boolean; basis: string }[]; models?: { name: string; href: string }[] };
};
const PATHS = { en: '/gpt-6-3-astra-games', ja: '/ja/gpt-6-3-astra-games', zh: '/zh/gpt-6-3-astra-games' };
// 首页的标题、H1、描述不能因为加模型页被改动（和 main 上一致）
const firstPages = JSON.parse(read(join(import.meta.dirname, 'fixtures/directory-first-pages.json'))) as Record<string, { title: string; description: string; h1: string }>;

test('三语 Astra 模型页都生成：中文不收录，英日收录（进站点地图、按同一路径互为 hreflang），标题和描述不超长', () => {
  const pages = join(site, 'pages');
  for (const [lang, path] of Object.entries(PATHS)) {
    const meta = page(pages, path);
    assert.equal(meta.noindex, lang === 'zh', `${path} 的收录设置不对：中文不收录，英日收录`);
    assert.equal(meta.content.tab, 'astra', `${path} 顶部要高亮 Astra 标签`);
    assert.ok(meta.title.length <= 60, `${path} 的 title 有 ${meta.title.length} 个字，最多 60`);
    assert.ok(meta.description.length <= 160, `${path} 的 description 有 ${meta.description.length} 个字，最多 160`);
  }
  assert.match(page(pages, PATHS.en).title, /GPT-6\.3 Astra Games/);
  assert.equal(page(pages, PATHS.en).content.h1, 'Games Made with GPT-6.3 Astra');
  assert.match(page(pages, PATHS.ja).title, /GPT-6\.3 Astra ゲーム/);
  for (const path of ['/', '/ja', '/zh']) {
    const meta = page(pages, path);
    assert.deepEqual({ title: meta.title, description: meta.description, h1: meta.content.h1 }, firstPages[path], `${path} 的标题、描述、H1 不能改`);
  }
});

test('Astra 游戏没有详情页时：卡片外链到作者页、不显示编辑分；首页按模型找出现 Astra', () => {
  // 在临时目录里复制一份生成器和收录表，加一条假的 Astra 游戏再生成，不碰真实收录表
  const tmp = mkdtempSync(join(tmpdir(), 'neko-astra-'));
  try {
    const repo = join(tmp, 'repo');
    symlinkSync(join(root, '..', 'gefeisites-sites'), join(tmp, 'gefeisites-sites'));
    cpSync(join(root, 'catalog'), join(repo, 'catalog'), { recursive: true });
    cpSync(join(site, 'gen'), join(repo, 'sites/nekoarcade.com/gen'), { recursive: true });
    mkdirSync(join(repo, 'sites/nekoarcade.com/games'), { recursive: true });
    cpSync(join(site, 'games/games.json'), join(repo, 'sites/nekoarcade.com/games/games.json'));
    const { play, review } = JSON.parse(read(join(import.meta.dirname, 'fixtures/astra-game.json')));
    appendFileSync(join(repo, 'catalog/catalog-en.jsonl'), `${JSON.stringify(play)}\n`);
    writeFileSync(join(repo, 'sites/nekoarcade.com/gen/reviews', `${play.id}.json`), JSON.stringify(review));
    execFileSync(process.execPath, [join(repo, 'sites/nekoarcade.com/gen/build.ts')], { stdio: 'pipe' });
    const pages = join(repo, 'sites/nekoarcade.com/pages');
    for (const [lang, path] of Object.entries(PATHS)) {
      const { cards } = page(pages, path).content;
      assert.equal(cards.length, 1, `${path} 应只有这一张 Astra 卡片`);
      assert.equal(cards[0].href, play.url, `${path} 的卡片应外链到作者游戏页`);
      assert.equal(cards[0].external, true);
      assert.equal(cards[0].score, '', `${path} 没试玩的不能有编辑分`);
      const ui = JSON.parse(read(join(site, 'gen/ui.json')));
      assert.equal(cards[0].basis, ui[lang].basis_collected);
    }
    for (const prefix of ['', '/ja', '/zh']) {
      const models = page(pages, prefix || '/').content.models;
      assert.deepEqual(models?.map((m) => m.href), [`${prefix}/claude-games`, `${prefix}/gpt-6-3-astra-games`]);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
