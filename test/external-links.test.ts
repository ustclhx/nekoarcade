// 新标签打开的链接都要带 rel="noopener noreferrer"（事项 392 审查：Rimlight 卡的封面和标题漏了 noreferrer）。
// 早就有的模板链接只写了 noopener，旧页面输出不改，按「模板文件 + 样式类 + href 表达式」一条条记成欠账：
// 补好一条就从名单里划掉；新加的链接一条也不许漏，也不能顶替同一位置的旧欠账
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'parse5';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const site = join(import.meta.dirname, '../sites/nekoarcade.com');
const FIX = '写成 target="_blank" rel="noopener noreferrer"（后面可以再加 nofollow 等）';

// 欠账：写成 {{#if …}} noreferrer{{/if}} 的也算，因为条件不成立时就漏了
const DEBT = [
  'theme/detail.html a.outshot → {{ content.g.url }}',
  'theme/detail.html a → {{ content.g.author_url }}',
  'theme/detail.html a → {{ content.g.url }}',
  'theme/detail.html a → {{ content.g.source_url }}',
  'theme/directory.html a.hs-row → {{ b.href }}',
  'theme/game.html a.btn → {{ content.g.url }}',
  'theme/game.html a.btn-line → {{ content.g.url }}',
  'theme/game.html a → {{ content.g.author_url }}',
  'theme/game.html a → {{ content.g.url }}',
  'theme/game.html a → {{ content.g.source_url }}',
  'theme/partials/card.html a.card-shot → {{ c.href }}',
  'theme/partials/card.html a → {{ c.href }}',
  'theme/partials/card.html a → {{ c.source }}',
  'theme/partials/facts.html a → {{ content.g.author_url }}',
  'theme/partials/facts.html a → {{ content.g.model_src }}',
  'theme/partials/facts.html a → {{ content.g.url }}',
  'theme/partials/facts.html a → {{ content.g.community_src }}',
  'theme/partials/related.html a.rel → {{ r.href }}',
  'theme/partials/social.html a.btn-line → {{ content.share.line_href }}',
  "theme/script.js a.sv-a → ' + esc(g.x ? g.h : NK.U(g.h)) + '",
  "theme/script.js a.card-shot → ' + esc(g.h) + '",
  "theme/script.js a → ' + esc(g.h) + '",
  "theme/script.js a → ' + esc(g.src) + '",
];

const files = (dir: string, ext: RegExp) => readdirSync(join(site, dir), { recursive: true, encoding: 'utf8' }).filter((f) => ext.test(f)).map((f) => join(dir, f)).sort();
const sources = () => new Map([...files('theme', /\.(html|js)$/), ...files('gen/src', /\.md$/), ...files('pages', /\.md$/)].map((f) => [f, readFileSync(join(site, f), 'utf8')]));
const complete = (rel: string) => ['noopener', 'noreferrer'].every((x) => rel.toLowerCase().split(/\s+/).includes(x));

interface Link { sig: string; ok: boolean; line: number; at: number } // at：标签名后面的位置，渲染检查在这里插记号
// 主题脚本把 target 和 rel 放在 var ext 里再拼进标签：先把 ext 的内容代回每个用到它的标签，才知道是哪条链接（不增减行，行号不变）
function inline(src: string): string {
  const decl = /\bvar (\w+) = ([^,;\n]*_blank[^,;\n]*)/g, all = [...src.matchAll(decl)];
  let out = src.slice(0, all[0]?.index);
  all.forEach((m, i) => {
    const rest = src.slice(m.index + m[0].length, all[i + 1]?.index);
    out += `var ${m[1]} = 0${rest.replace(new RegExp(`\\+ ${m[1]}\\b`, 'g'), () => `+ (${m[2]})`)}`;
  });
  return out;
}
// 一份源码里所有新标签链接
function links(file: string, src: string): Link[] {
  const js = file.endsWith('.js'), text = js ? inline(src) : src;
  // 遮住 {{ }}，长度不变：里面的 > 不会被当成标签结束；条件的开头和结尾留记号，条件里的 noreferrer 不作数
  const mask = js ? text : text.replace(/\{\{[^}]*\}\}/g, (m) => (/^\{\{#/.test(m) ? '\u0001' : /^\{\{\//.test(m) ? '\u0003' : '\u0002').padEnd(m.length, '\u0002'));
  return [...mask.matchAll(/target\s*=\s*\\?["']?_blank/gi)].map((m) => {
    const from = Math.max(mask.lastIndexOf('<', m.index), 0);
    const end = mask.slice(m.index).search(/>/), to = end < 0 ? mask.length : m.index + end;
    const value = (name: string) => {
      const v = new RegExp(`(?<![\\w-])${name}\\s*=\\s*"([^"]*)"`, 'id').exec(mask.slice(from, to))?.indices?.[1];
      return v ? [text, mask].map((t) => t.slice(from + v[0], from + v[1])) : ['', ''];
    };
    let rel = value('rel')[1]!.replaceAll('\u0002', '');
    for (let was = ''; was !== rel;) rel = (was = rel).replace(/\u0001[^\u0001\u0003]*\u0003/g, '');
    const name = /^<[a-z]+/i.exec(mask.slice(from))?.[0] ?? '', cls = value('class')[0]!.trim().split(/\s+/).filter(Boolean).map((c) => `.${c}`).join('');
    return { sig: `${file} ${name.slice(1)}${cls} → ${value('href')[0]}`, ok: complete(rel), line: text.slice(0, m.index).split('\n').length, at: from + name.length };
  });
}
// 和欠账逐条对：返回多出来的（要改源码）和已经补好的（要划掉欠账）。
// 签名和旧欠账一样的只许有登记的那一条：旧的补好了又照样加一条不合格的，也算多出来
function sourceProblems(srcs: Map<string, string>) {
  const extra: string[] = [], owed = new Set(DEBT), left = new Set<string>();
  for (const [f, src] of srcs) {
    const all = links(f, src);
    for (const l of all) {
      if (l.ok) continue;
      left.add(l.sig);
      if (!owed.has(l.sig) || all.filter((x) => x.sig === l.sig).length > 1) extra.push(`sites/nekoarcade.com/${f}:${l.line} 的「${l.sig.slice(f.length + 1)}」`);
    }
  }
  return { extra, paid: DEBT.filter((d) => !left.has(d)) };
}

test('源码里新标签打开的链接都写全 noopener noreferrer（旧欠账逐条登记，只许减少）', () => {
  for (const [x, ok] of [
    ['<a href="x" target="_blank" rel="noopener">', false], ['<a href="x" target="_blank">', false], ['<a rel="noreferrer" target="_blank">', false],
    ['<a target="_blank" rel="noopener{{#if a}} noreferrer{{/if}}">', false], ['<a target="_blank" rel="noopener{{#if a}}{{else}} noreferrer {{/if}}">', false],
    ['<a href="{{ a }}" target="_blank"><i rel="noopener noreferrer">', false],
    ['<a href="{{ a }}"{{#if b}} target="_blank" rel="noopener noreferrer nofollow"{{/if}}>', true], ['<a rel="noopener noreferrer"\n target="_blank">', true],
  ] as const) assert.deepEqual(links('x.html', x).map((l) => l.ok), [ok], x);
  assert.equal(new Set(DEBT).size, DEBT.length, 'DEBT 里有重复的行');
  const { extra, paid } = sourceProblems(sources());
  assert.deepEqual(extra, [], `这些新标签链接没写全 rel：${FIX}。不要加进 DEBT，那里只记早就有的`);
  assert.deepEqual(paid, [], '这些欠账已经补好（或改了样式类、href）：从 test/external-links.test.ts 的 DEBT 里删掉');
});

// 复现第 2 轮审查：补好旧的源码链接，同时在同一位置加一条只带 noopener 的
const DETAIL = 'theme/detail.html';
const OLD = '<a href="{{ content.g.source_url }}" target="_blank" rel="noopener">{{ content.g.source_text }} ↗</a>';
const swapped = (href: string) => {
  const src = readFileSync(join(site, DETAIL), 'utf8');
  assert.equal(src.split(OLD).length, 2, '复现用例要改的旧链接变了，更新 OLD');
  return src.replace(OLD, () => `${OLD.replace('"noopener"', '"noopener noreferrer"')} · <a href="${href}" target="_blank" rel="noopener">x</a>`);
};
test('补好一条旧链接、同时在同一位置加一条不合格的新链接：源码检查要失败', () => {
  for (const href of ['{{ content.g.model_src }}', 'https://example.com/new', '{{ content.g.source_url }}']) {
    const { extra } = sourceProblems(sources().set(DETAIL, swapped(href)));
    assert.equal(extra.length, 1, href);
    assert.ok(extra[0]!.includes(`→ ${href}」`), extra[0]);
  }
  // 脚本里照用现成的 ext 变量加一条，也是新链接
  const js = 'theme/script.js', src = readFileSync(join(site, js), 'utf8'), at = `'<h3 class="card-title">`;
  assert.equal(src.split(at).length, 2);
  assert.equal(sourceProblems(sources().set(js, src.replace(at, () => `'<a href="' + esc(g.y) + '"' + ext + '>x</a>' + ${at}`))).extra.length, 1);
});

type El = { tagName?: string; attrs?: { name: string; value: string }[]; childNodes?: El[] };
const attr = (e: El, n: string) => e.attrs?.find((a) => a.name === n)?.value ?? '';
// 渲染一份临时副本：主题里每条新标签链接先插上签名编号，渲染后就知道网页上的链接出自模板的哪一条；
// 没有编号的来自正文、数据或引擎，必须写全
const MARK = 'data-link-sig';
async function pageProblems(changed: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'neko-links-'));
  try {
    for (const f of readdirSync(site)) if (f !== 'theme') symlinkSync(join(site, f), join(dir, f));
    cpSync(join(site, 'theme'), join(dir, 'theme'), { recursive: true });
    const sigs: string[] = [];
    for (const f of files('theme', /\.html$/)) {
      let src = changed[f] ?? readFileSync(join(site, f), 'utf8');
      for (const l of links(f, src).reverse()) src = `${src.slice(0, l.at)} ${MARK}="${sigs.push(l.sig) - 1}"${src.slice(l.at)}`;
      writeFileSync(join(dir, f), src);
    }
    const wrong: { path: string; sig: string; href: string }[] = [];
    let section = 0, marked = 0;
    for (const [path, html] of (await renderSite(dir)).html) {
      const walk = (e: El, inSection: boolean) => {
        const here = inSection || attr(e, 'class').split(/\s+/).includes('hl');
        if (['a', 'area', 'form'].includes(e.tagName ?? '') && attr(e, 'target').toLowerCase() === '_blank') {
          const n = attr(e, MARK), sig = n ? sigs[+n]! : '';
          if (here) section++;
          if (n) marked++;
          if (!complete(attr(e, 'rel')) && (here || !DEBT.includes(sig))) wrong.push({ path, sig, href: attr(e, 'href') });
        }
        for (const c of e.childNodes ?? []) walk(c, here);
      };
      walk(parse(html) as unknown as El, false);
    }
    return { wrong, section, marked };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
test('渲染后每一页：新标签打开的链接都带 noopener 和 noreferrer（只放过登记的旧链接，Claude 页专区一处不许漏）', { skip }, async () => {
  const { wrong, section, marked } = await pageProblems();
  assert.ok(section > 0, '没查到专区的外链卡，检查可能没扫到');
  assert.ok(marked > 1000, `只有 ${marked} 个链接认得出模板位置，签名编号可能没插上`);
  assert.deepEqual(wrong.slice(0, 20).map((w) => `${w.path} 的 ${w.href}：${w.sig ? `改 sites/nekoarcade.com/${w.sig}（专区外链卡在卡片数据里加 noreferrer）` : '不在主题模板里，改 gen/src 或 gen/reviews 的正文'}`), [], `${wrong.length} 个新标签链接漏了 noopener 或 noreferrer：${FIX}`);
});
test('补好一条旧链接、同时在同一位置加一条不合格的新链接：渲染检查要失败', { skip }, async () => {
  const { wrong } = await pageProblems({ [DETAIL]: swapped('https://example.com/new') });
  for (const id of ['standing-rain', 'swingverse']) for (const l of ['', '/ja', '/zh']) assert.ok(wrong.some((w) => w.path === `${l}/games/${id}`), `${l}/games/${id}`);
  assert.deepEqual([...new Set(wrong.map((w) => w.sig))], [`${DETAIL} a → https://example.com/new`]);
});
