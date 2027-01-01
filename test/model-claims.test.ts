// 模型说法和作者原话一样强（事项 404 审查退回过，事项 418 推广到以后每一款）：收录表 model_basis 记作者说得多明确，
// 不是 stated（明说用它做的），三语详情页和全站卡片都不许写成「用 GPT-6.3 Astra / Claude 做的」。2026-12-24 起放开收录的都管。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { MADE_WITH } from './claims.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const rows = new Map(['en', 'ja'].flatMap((l) => read(join(root, `catalog/catalog-${l}.jsonl`)).split('\n').filter(Boolean).map((x) => JSON.parse(x) as { id: string; model_basis?: string })).map((r) => [r.id, r]));
const ids = (JSON.parse(read(join(root, 'catalog/index-batches.json'))).batches as { date: string; ids: string[] }[]).filter((b) => b.date >= '2026-12-24').flatMap((b) => b.ids);
const page = (path: string) => parsePage(read(join(site, 'pages', pageFile(path)))) as { meta: Record<string, any>; body: string };

test('2026-12-24 起放开的每一款都写了 model_basis；highvale、shuto-edenfall、astra-arcade、tordam、blind-crest、dice-party-royale、ridgeline-mtb、diceparty-pool 归这条管', () => {
  for (const id of ['highvale', 'shuto-edenfall', 'astra-arcade', 'tordam', 'blind-crest', 'dice-party-royale', 'ridgeline-mtb', 'diceparty-pool']) assert.ok(ids.includes(id), id);
  for (const id of ids) assert.ok(['stated', 'tag', 'mention'].includes(rows.get(id)?.model_basis ?? ''), `收录表里的 ${id} 要写 model_basis：stated（作者明说用它做的）、tag（只打了标签）、mention（只提了一句）`);
});

// 明说（stated）的可以写「GPT-6.3 Astra製」「built with」；只打标签、只提一句的一律拦住
const overclaims = (basis: string | undefined, text: string) => basis !== 'stated' && MADE_WITH.test(text);

test('作者没明说用它做的：三语标题、描述、H1、导语、正文、卡片都不写成下定论的说法', () => {
  for (const id of ids) {
    const blurb = JSON.parse(read(join(site, 'gen/reviews', `${id}.json`))).blurb as Record<string, string>;
    for (const [l, prefix] of Object.entries({ en: '', ja: '/ja', zh: '/zh' })) {
      const { meta, body } = page(`${prefix}/games/${id}`);
      const c = meta.content;
      for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, H1: c.h1, 导语: c.lead, 说明: c.embed_note, 正文: body, 卡片: blurb[l]! }))
        assert.ok(!overclaims(rows.get(id)?.model_basis, text), `${prefix}/games/${id} 的${where}：作者没有明说用它做的，写「作者标注 / 作者说」，改 gen/reviews/${id}.json`);
    }
  }
});

test('下定论的模型说法拦得住，照作者强弱写的不误报', () => {
  for (const s of ['GPT-6.3 Astra製ドライブゲーム', 'GPT-6.3 Astraで作られた', 'a driving game made with GPT-6.3 Astra', 'Built with GPT-6.3 Astra', '用 GPT-6.3 Astra 做的驾驶游戏',
    'Claude Opus 5.6製の3v3シューター', 'Claudeで作られた', 'built with Claude Opus 5.6', 'made by Anthropic\'s Claude Opus 5.6', '用 Claude Opus 5.6 做的射击游戏', 'built with GPT-6 Astra', '用 GPT-6 Astra 做的']) assert.match(s, MADE_WITH);
  for (const s of ['GPT-6.3 Astraのドライブゲーム', 'tagged GPT-6.3 Astra by its author', '作者用标签标注了 GPT-6.3 Astra', 'GPT-6.3 Astraに触れている根拠は、このタグだけです', 'tagged Claude Opus 5.6 by its maker', '作者提到了 Claude Opus 5.6', 'Claude Opus 5.6のシューター']) assert.doesNotMatch(s, MADE_WITH);
});

test('同一个日文标题：作者明说时放行，只打标签、只提一句、没写依据时都拦住', () => {
  const title = page('/ja/games/shuto-edenfall').meta.title as string;
  assert.match(title, /GPT-6\.3 Astra製/);
  assert.equal(overclaims('stated', title), false);
  for (const basis of ['tag', 'mention', undefined]) assert.equal(overclaims(basis, title), true, String(basis));
});
