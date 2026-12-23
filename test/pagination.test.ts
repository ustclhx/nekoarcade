import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pageFile, pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const pages = join(site, 'pages');
const read = (file: string) => readFileSync(file, 'utf8');
// 分页前 main 的九个列表页，加上之后新增的模型页。改标题或首屏文字时需要明确更新对应的预期。
const firstPages = JSON.parse(read(join(import.meta.dirname, 'fixtures/directory-first-pages.json'))) as
  Record<string, { title: string; description: string; h1: string; lead?: string }>;
const batches = JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { ids: string[] }[];
const released = batches.flatMap((b) => b.ids);
const urls = new Map<string, string>();
for (const lang of ['en', 'ja']) {
  for (const line of read(join(root, 'catalog', `catalog-${lang}.jsonl`)).split('\n').filter(Boolean)) {
    const { id, url } = JSON.parse(line);
    urls.set(id, url);
  }
}
const sectionCards = JSON.parse(read(join(site, 'gen/section-cards.json'))).cards as { url: string; rank: number }[];
const reviews = join(site, 'gen/reviews');
const games = readdirSync(reviews).filter((f) => f.endsWith('.json')).map((file) => {
  const review = JSON.parse(read(join(reviews, file)));
  return { id: file.slice(0, -5), detail: !!review.detail, group: (review.group ?? []) as string[], pin: (review.pin ?? {}) as Record<string, number> };
});

interface Directory {
  h1: string; lead?: string; canonical?: string;
  cards: { href: string }[];
  section?: { title: string; cards: { href: string }[] };
  pagination?: { previous?: { href: string }; next?: { href: string }; pages: { href: string; current: boolean }[] };
}

const expectedPaths: string[] = [];
for (const [path, first] of Object.entries(firstPages)) {
  const prefix = path.match(/^\/(ja|zh)\b/)?.[0] ?? '';
  const model = { 'claude-games': 'claude', 'gpt-6-3-astra-games': 'astra' }[path.split('/').pop()!];
  const hrefOf = (g: (typeof games)[number]) => g.detail ? `${prefix}/games/${g.id}` : urls.get(g.id);
  // Claude 页的置顶（短评 pin.claude）放在列表上方的专区，列表里不再重复（事项 392）
  // 专区 = 置顶的游戏 + 外链卡（gen/section-cards.json，不算收录），合在一起按名次排
  const pinned = model === 'claude' ? games.filter((g) => g.pin.claude !== undefined) : [];
  const top = pinned.map(hrefOf);
  const section = [...pinned.map((g) => ({ rank: g.pin.claude!, href: hrefOf(g) })), ...(model === 'claude' ? sectionCards.map((c) => ({ rank: c.rank, href: c.url })) : [])]
    .sort((a, b) => a.rank - b.rank).map((x) => x.href);
  const expected = games.filter((g) => !model || g.group.includes(model)).map(hrefOf).filter((h) => !top.includes(h));
  const paths = Array.from({ length: Math.max(1, Math.ceil(expected.length / 48)) }, (_, i) => i ? `${path === '/' ? '' : path}/page/${i + 1}` : path);
  expectedPaths.push(...paths.slice(1));

  test(`${path} 保留第一页，按原网址翻页，卡片不丢不重`, () => {
    const hrefs: string[] = [];
    for (const [i, url] of paths.entries()) {
      const { meta } = parsePage(read(join(pages, pageFile(url))));
      const { cards, section: shown, pagination: nav, h1, lead, canonical } = meta.content as Directory;
      const label = prefix === '/ja' ? `${i + 1}ページ目` : prefix === '/zh' ? `第 ${i + 1} 页` : `Page ${i + 1}`;
      const suffix = i ? ` – ${label}` : '';
      const brand = prefix ? ' - Neko Arcade' : ' | Neko Arcade';
      const expectedTitle = i ? first.title.slice(0, -brand.length) + suffix + brand : first.title;
      assert.equal(meta.title, expectedTitle, `${url} 翻页时页码应放在站名分隔符之前，第一页保留原标题`);
      assert.equal(meta.description, first.description + suffix, url);
      assert.equal(h1, first.h1, url);
      assert.equal(lead, first.lead, url);
      assert.equal(canonical, undefined, `${url} 应使用引擎默认的自指规范链接`);
      assert.equal(meta.noindex, i > 0 || prefix === '/zh', `${url} 的收录设置不对，页码页必须排除在站点地图和 IndexNow 之外`);
      assert.equal(cards.length, Math.min(48, expected.length - i * 48), url);
      assert.deepEqual(shown?.cards.map((c) => c.href) ?? [], i ? [] : section, `${url} 的专区：只在第一页，放置顶的游戏`);
      hrefs.push(...cards.map((c) => c.href));
      if (paths.length === 1) {
        assert.equal(nav, undefined, `${url} 只有一页（48 款以内）时不该有翻页导航`);
      } else {
        assert.deepEqual(nav?.pages.map((p) => p.href), paths, url);
        assert.deepEqual(nav?.pages.filter((p) => p.current).map((p) => p.href), [url], url);
        assert.equal(nav?.previous?.href, paths[i - 1], url);
        assert.equal(nav?.next?.href, paths[i + 1], url);
      }
    }
    if (path === (prefix || '/')) {
      const priority = released.map((id) => `${prefix}/games/${id}`);
      assert.deepEqual(hrefs.slice(0, priority.length).sort(), priority.sort(), '首页必须先列出全部已放开的详情页，48 款以内都要留在第一页');
    }
    assert.deepEqual(hrefs.sort(), expected.sort(), `${path} 各页卡片应与收录表和短评一一对应`);
  });
}

test('只生成需要的页码页，不另建第一页，也不给推荐列表分页', () => {
  const actual = readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map(pagePath);
  assert.deepEqual(actual.filter((p) => p.includes('/page/')).sort(), expectedPaths.sort());
});
