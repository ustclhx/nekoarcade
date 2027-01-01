// 站内玩的数量只在评分说明页和版权页维护（test/catalog-embed.test.ts 拿它们和 games.json 对）。
// 其他页面的文字不写死游戏数量，也不说成只有 itch.io 一种：首页常见问题漏改过两次。
// 查的是访客看到的字：生成后的页面（不装引擎也跑），装了引擎再查渲染出来的网页。
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import { parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite } from '../sites/nekoarcade.com/gen/render.ts';

const site = join(import.meta.dirname, '../sites/nekoarcade.com');
const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
const KEEP = /^(\/ja|\/zh)?\/(how-we-rate|copyright)$/; // 数字在这两页维护
const DETAIL = /\/(?:games|events)\/[^/]+$/; // 活动专题页讲的是比赛自己的名额（前 30 名），和详情页一样只管站内玩的数量

// 数字：阿拉伯数字（含全角）、英文数词、汉字数词。模型版本号（5.2、GPT-6.3）、日期和时长在下面先去掉
const EN = 'two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty(?:-\\w+)?|(?:a |one )?(?:dozens?|hundred)';
const HAN = '[二两三四五六七八九十百〇]+';
const NUM = `(?:\\d+|\\b(?:${EN})\\b|${HAN})`;
// 数字后面跟着游戏的量词，不管句子里有没有说在哪里玩
const GAMES = new RegExp([
  `(?:\\d+|\\b(?:${EN})\\b)\\+?(?: (?:of|the|these|those|our|other|more|free|browser|playable|on-?site|embedded|ai|itch\\.io)){0,4} (?:games?|titles?|uploads?|entries playable)\\b`,
  `(?:\\d+|${HAN})\\+? ?(?:多|余|以上の)?(?:作品|タイトル|本(?!当|来|人|站|页)|種類のゲーム|個のゲーム|つのゲーム|款|个游戏|個游戏|部游戏|部作品)`,
  `ゲーム(?:は|が|を|数は)?(?:\\d+|${HAN})(?:個|つ|本|種類)`, `游戏(?:有|共|共有|一共|数量是?)? ?(?:\\d+|${HAN}) ?(?:个|款|部)`,
].join('|'), 'i');
// 说到在本站里玩的常用说法。同一句里再有任何数字就算写了数量（「99 are playable here」没有量词也拦得住）
const ONSITE = new RegExp([
  "play(?:s|ed|able|ing)?(?: \\w+){0,3} (?:right )?(?:here|on-?site)\\b", '(?:play|load|run|open|embed|show|host)\\w*[^.]{0,60} (?:on|in|inside|within) (?:this|our|the) (?:site|page|website|frame)', '\\bon-?site\\b', "inside (?:our|this) page|inside ours|on the page|author's own|without leaving|on Neko Arcade|embedded",
  '(?:サイト|ページ)(?:内|上)', '(?:この|当|本)(?:サイト|ページ)(?:内|上)?(?:で|に|の枠)', 'ここで(?:も|は|そのまま|直接|すぐ)*(?:遊|プレイ|あそ)', '作者自身', '埋め込', 'Neko Arcade(?:内|上)?で(?:も|は|そのまま|直接)*(?:遊|プレイ)',
  '站内', '(?:本站|本页|这里|这个网站|网站里|页面里|页面内)[^，。]{0,12}(?:玩|开局|展示|加载|打开|嵌入)', '(?:玩|展示|加载|嵌入)[^，。]{0,8}(?:本站|本页|页面里|页面内)', '本站页面|本站的框|作者自己|嵌入|内嵌|不用跳转|Neko Arcade ?(?:上|里)',
].join('|'), 'i');
const ITCH_ONLY = /(?:only|just|だけ|のみ|只有|只是|仅)[^。.]{0,40}itch\.io|itch\.io[^。.]{0,24}(?:\bonly\b|だけ|のみ|才)|author's own itch\.io|作者自身がitch\.io|作者自己在 ?itch\.io/i;
// 和站内玩无关、确实要写数量的句子，逐句登记：Astra Worlds 官方图库的作品数，和图库里能找到的两款
const ALLOWED = ['Two games we list are in that gallery, both by Token Gremlin:', '2026年12月28日時点で公式ギャラリーには980作品が掲載されており、受賞作はまだ発表されていません。', 'このサイトで紹介しているうち、公式ギャラリーに載っているのはToken Gremlinさんによる次の2本です。'];

const half = (t: string) => t.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
const plain = (t: string) => t.replace(/GPT-?\d[\d.]*|(?:Fable|Opus|Sonnet|Haiku) \d[\d.]*/gi, '模型').replace(/\d+\s*(?:年|月|日|時間|分|小时|分钟|天|歳|岁|minutes?|hours?|days?|years?)(?:以上|間)?/g, '');
const sentences = (t: string) => half(t).split(/(?<=[。！？；;!?])|(?<=\.)\s/).map((x) => x.trim()).filter(Boolean);
/** 写了站内玩数量，或把站内玩说成只有 itch.io 的句子。strict（列表页和说明页）：不管有没有说到站内玩，写死游戏数量就算；详情页和界面字只管说到站内玩的数量，正文讲的是那一款自己的事 */
export const wrong = (text: string, strict = true) => sentences(text).filter((x) => {
  if (ALLOWED.includes(x)) return false;
  const t = plain(x), on = ONSITE.test(t);
  return strict ? (on && ITCH_ONLY.test(t)) || GAMES.test(t) || (on && new RegExp(NUM, 'i').test(t)) : on && GAMES.test(t);
});

// 一段网页拆成一块块文字：标题、段落、列表项各算一块，句子不跨块
const BLOCK = 'p,li,h1,h2,h3,h4,summary,td,th,dt,dd,button,label,figcaption,div,section,details,ul,ol,table,tr,br';
function blocks(root: Element): string[] {
  const c = root.cloneNode(true) as Element;
  for (const e of c.querySelectorAll(BLOCK)) { e.before('\u0001'); e.after('\u0001'); }
  return (c.textContent ?? '').split('\u0001').map((x) => x.trim()).filter(Boolean);
}
const html = (s: string) => new JSDOM(`<main>${s}</main>`).window.document.querySelector('main')!;
// 按数据算出来的部分不查：卡片、招牌上的合计、筛选工具、翻页、界面字（ui 另查）、给作者抄的徽章代码
const DATA_KEYS = new Set(['ui', 'cards', 'tools', 'pagination', 'sign', 'modified', 'g', 'related', 'scores', 'badge']);
const strings = (v: unknown, key = ''): string[] => (DATA_KEYS.has(key) ? [] : typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => strings(x, Array.isArray(v) ? key : k)) : []);

const pagesDir = join(site, 'pages');
const pages = readdirSync(pagesDir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => {
  const { meta, body } = parsePage(readFileSync(join(pagesDir, f), 'utf8')) as { meta: Record<string, any>; body: string };
  return { path: `/${f.replace(/\.md$/, '').replace(/^index$/, '')}`, texts: [meta.title, meta.description, ...strings(meta.content), ...blocks(html(marked.parse(body, { async: false })))] as string[] };
}).filter((p) => !KEEP.test(p.path));
const FIX = '站内玩的数量只写在评分说明页和版权页，这里改成链接过去；和站内玩无关、确实要写的数量，逐句登记到本文件的 ALLOWED';

test('除评分说明页和版权页外，生成的页面和界面字不写死游戏数量，也不把站内玩说成只有 itch.io；首页常见问题链到评分说明页', () => {
  assert.deepEqual(pages.flatMap((p) => p.texts.flatMap((t) => wrong(t, !DETAIL.test(p.path))).map((t) => `${p.path}：${t}`)), [], FIX);
  const ui = JSON.parse(readFileSync(join(site, 'gen/ui.json'), 'utf8')) as Record<string, Record<string, unknown>>;
  for (const [l, all] of Object.entries(ui)) for (const [k, v] of Object.entries(all)) if (typeof v === 'string') assert.deepEqual(wrong(v, false), [], `gen/ui.json 的 ${l}.${k}：${FIX}`);
  for (const [l, prefix] of Object.entries(LANGS)) {
    const { meta } = parsePage(readFileSync(join(pagesDir, l === 'en' ? 'index.md' : `${l}.md`), 'utf8')) as { meta: Record<string, any> };
    assert.ok((meta.content.faq as { href?: string }[]).some((f) => f.href === `${prefix}/how-we-rate`), `${l} 首页常见问题要链到评分说明页`);
  }
});

const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? (await renderSite(site)).html : new Map<string, string>();
const PARTS = '.prose,.faq,.rules';
const seen = (page: string) => [...new JSDOM(page).window.document.querySelectorAll(PARTS)].flatMap(blocks);
test('渲染后的网页：正文、规则和常见问题里也不写死游戏数量；只在渲染后的常见问题里多一句，三语都拦得住', { skip }, () => {
  assert.deepEqual([...rendered].filter(([path]) => !KEEP.test(path) && !DETAIL.test(path)).flatMap(([path, page]) => seen(page).flatMap((t) => wrong(t)).map((t) => `${path}：${t}`)), [], FIX);
  for (const [path, bad] of [['/', 'You can play 99 games on this site.'], ['/ja', '99作品はサイト内で遊べます。'], ['/zh', '现在有 99 款游戏可以站内玩。']] as const) {
    const d = new JSDOM(rendered.get(path)!), link = d.window.document.querySelector('.faq a[href$="/how-we-rate"]')!;
    link.before(` ${bad} `);
    assert.deepEqual(seen(d.serialize()).flatMap((t) => wrong(t)), [bad], `${path} 常见问题里的「${bad}」要拦住`);
  }
});

test('数量检查拦得住三语的常用说法，不误报现有文字的写法', () => {
  for (const t of [
    "For 17 games we show the author's own itch.io upload inside our page.", "Most link out to play, and 17 show the author's own upload on the page.",
    '99 games play here.', 'You can play 99 of them right here.', '99 are playable on this site.', 'There are 99 on-site games.', 'Twenty games run inside our page.', 'Seventeen titles are embedded.', 'We host 20 free browser games.', '20 load in a frame on Neko Arcade.', 'Play 20 without leaving.', "Only itch.io uploads play on this site.",
    '17作品だけは、作者自身がitch.ioにアップロードしたものをページ内で表示しています。', '99作品はサイト内で遊べます。', '現在99本がこのサイトで遊べます。', 'ここで遊べるゲームは20個です。', '２０タイトルを当サイトで直接プレイできます。', '二十作品をページ上で公開中です。', 'サイト内で遊べるのは20だけです。', 'サイト内で遊べるのはitch.ioの作品だけです。',
    '有 17 款在页面里直接展示作者自己上传的版本。', '现在有 99 款游戏可以站内玩。', '站内直玩的游戏有 20 个。', '有２０款可以在本站直接玩。', '二十款能在这里玩。', '20 个游戏不用跳转。', '本页能玩的有 20 种。', '两款内嵌在页面里。', '站内玩的只有 itch.io 上传。',
  ]) assert.deepEqual(wrong(t), [half(t)], `要拦得住「${t}」`);
  for (const t of [
    "Some load the author's own version inside our page, with the author's name and a link to the original.", 'Some we have played in a browser for at least five minutes and scored, and their cards say so.', 'Games made with Claude Fable 5.2 are listed here with the full model name on their card.', 'This site is not aimed at children under 13.',
    '一部は作者自身が公開しているものをページ内で表示しています。', 'ブラウザで5分以上遊んで評価した作品は、カードにその旨を表示しています。', '一部の3D作品はWebGPUに対応したブラウザが必要です。',
    '有一部分在页面里直接加载作者自己公开的版本。', '在浏览器里玩过 5 分钟以上并打了分的，卡片上会写明。', '本站不面向 13 岁以下的儿童。',
  ]) assert.deepEqual(wrong(t), [], `不该误报「${t}」`);
});
