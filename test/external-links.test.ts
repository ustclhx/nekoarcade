// 新标签打开的链接都要带 rel="noopener noreferrer"（事项 392 审查：Rimlight 卡的封面和标题漏了 noreferrer）。
// 早就有的模板位置只写了 noopener，旧页面输出不改，记成下面两份欠账：只许减少，补好一处就从名单里划掉；新加的链接一处也不许漏
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'parse5';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const site = join(import.meta.dirname, '../sites/nekoarcade.com');
const FIX = '写成 target="_blank" rel="noopener noreferrer"（后面可以再加 nofollow 等）';

// 欠账一：源码里没写全的处数。写成 {{#if …}} noreferrer{{/if}} 的也算，因为条件不成立时就漏了
const SOURCE_DEBT: Record<string, number> = {
  'theme/detail.html': 4,
  'theme/directory.html': 1,
  'theme/game.html': 5,
  'theme/partials/card.html': 3,
  'theme/partials/facts.html': 4,
  'theme/partials/related.html': 1,
  'theme/partials/social.html': 1,
  'theme/script.js': 3,
};
// 欠账二：渲染后哪些位置漏了（上级和链接自己的样式类）→ 在哪个模板改
const PAGE_DEBT: Record<string, string> = {
  'article.card > a.card-shot': 'theme/partials/card.html（封面，卡片数据加 noreferrer）',
  'h3.card-title > a': 'theme/partials/card.html（标题，卡片数据加 noreferrer）',
  'div.d-play > a.outshot': 'theme/detail.html（大图，页面数据加 noreferrer）',
  'p.card-src > a': 'theme/partials/card.html（来源，卡片数据加 noreferrer）',
  'p.credit-by > a': 'theme/detail.html 和 theme/game.html（作者）',
  'p.credit-links > a': 'theme/detail.html 和 theme/game.html（原页面、源码）',
  'dd > a': 'theme/partials/facts.html（作者、模型出处、原页面、社区）',
  'div.stage-bar > a.btn-line': 'theme/game.html（原页面按钮）',
  'div.sh-g > a.btn-line': 'theme/partials/social.html（LINE 分享）',
};

const files = (dir: string, ext: RegExp) => readdirSync(join(site, dir), { recursive: true, encoding: 'utf8' }).filter((f) => ext.test(f)).map((f) => join(dir, f)).sort();
const complete = (rel: string) => ['noopener', 'noreferrer'].every((x) => rel.toLowerCase().split(/\s+/).includes(x));
// 没写全的行号：只看 target="_blank" 所在的这一个标签；脚本里的标签拼在字符串里，不跨行看
function missing(src: string, js = false): number[] {
  // 模板条件换成记号，条件里的 noreferrer 不作数；其他 {{ }} 去掉，免得里面的 > 被当成标签结束
  const text = js ? src : src.replace(/\{\{[^}]*\}\}/g, (m) => (/^\{\{[#/]if|^\{\{else/.test(m) ? '\u0001' : ''));
  const out: number[] = [];
  for (const m of text.matchAll(/target\s*=\s*\\?["']?_blank/gi)) {
    const from = Math.max(text.lastIndexOf('<', m.index), js ? text.lastIndexOf('\n', m.index) : -1, 0);
    const end = text.slice(m.index).search(js ? /[>\n]/ : />/);
    const tag = text.slice(from, end < 0 ? undefined : m.index + end);
    if (!complete(/\brel\s*=\s*\\?["']([^"'\\]*)/i.exec(tag)?.[1]?.replace(/\u0001[^\u0001]*\u0001/g, '') ?? '')) out.push(text.slice(0, m.index).split('\n').length);
  }
  return out;
}

test('源码里新标签打开的链接都写全 noopener noreferrer（旧欠账只许减少）', () => {
  for (const [x, n] of [
    ['<a href="x" target="_blank" rel="noopener">', 1], ['<a href="x" target="_blank">', 1], ['<a rel="noreferrer" target="_blank">', 1],
    ['<a target="_blank" rel="noopener{{#if a}} noreferrer{{/if}}">', 1], ['<a href="{{ a }}" target="_blank"><i rel="noopener noreferrer">', 1],
    ['<a href="{{ a }}"{{#if b}} target="_blank" rel="noopener noreferrer nofollow"{{/if}}>', 0], ['<a rel="noopener noreferrer"\n target="_blank">', 0],
  ] as const) assert.equal(missing(x).length, n, x);
  assert.equal(missing(`' target="_blank" rel="noopener"' + x`, true).length, 1);
  assert.equal(missing(`' target="_blank" rel="noopener noreferrer"' + x`, true).length, 0);

  const found: Record<string, number> = {};
  for (const f of [...files('theme', /\.(html|js)$/), ...files('gen/src', /\.md$/), ...files('pages', /\.md$/)]) {
    const lines = missing(readFileSync(join(site, f), 'utf8'), f.endsWith('.js')), owed = SOURCE_DEBT[f] ?? 0;
    if (lines.length) found[f] = lines.length;
    assert.ok(lines.length <= owed, `sites/nekoarcade.com/${f} 有 ${lines.length} 处新标签链接没写全 rel（旧欠账 ${owed} 处），在第 ${lines.join('、')} 行里找新加的那处，${FIX}`);
  }
  assert.deepEqual(found, SOURCE_DEBT, '欠账补好了：把 test/external-links.test.ts 的 SOURCE_DEBT 改成现在的处数（没有了就删掉那行），免得再涨回去');
});

type El = { tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: El[] };
const attr = (e: El, n: string) => e.attrs?.find((a) => a.name === n)?.value ?? '';
const label = (e: El) => `${e.tagName}${attr(e, 'class').split(/\s+/).filter(Boolean).map((c) => `.${c}`).join('')}`;
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
test('渲染后每一页：新标签打开的链接都带 noopener 和 noreferrer（旧欠账只许减少，Claude 页专区一处不许漏）', { skip }, async () => {
  const wrong: string[] = [], used = new Set<string>();
  let section = 0;
  for (const [path, html] of (await renderSite(site)).html) {
    const walk = (e: El, up: string, inSection: boolean) => {
      const here = inSection || attr(e, 'class').split(/\s+/).includes('hl');
      if (['a', 'area', 'form'].includes(e.tagName ?? '') && attr(e, 'target').toLowerCase() === '_blank') {
        if (here) section++;
        if (!complete(attr(e, 'rel'))) {
          const at = `${up} > ${label(e)}`;
          if (!here && PAGE_DEBT[at]) used.add(at);
          else wrong.push(`${path} 的 ${attr(e, 'href')}，位置「${at}」：${PAGE_DEBT[at] ? `改 ${PAGE_DEBT[at]}` : '在 theme 里找这个样式类所在的模板改；正文里的在 gen/src 或 gen/reviews 改'}`);
        }
      }
      for (const c of e.childNodes ?? []) walk(c, e.tagName ? label(e) : up, here);
    };
    walk(parse(html) as unknown as El, '', false);
  }
  assert.ok(section > 0, '没查到专区的外链卡，检查可能没扫到');
  assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} 个新标签链接漏了 noopener 或 noreferrer：${FIX}`);
  assert.deepEqual([...used].sort(), Object.keys(PAGE_DEBT).sort(), '这些位置已经补好：从 test/external-links.test.ts 的 PAGE_DEBT 里删掉，免得再漏');
});
