// 外链不嵌入的英日单页（事项 424 起）共用的检查：作者没有公开许可，三语详情页只外链官网（新标签、noopener noreferrer）；
// 署名作者，不写得像官方页面；英日收录、中文不收录；写明 AI 试玩；触屏列逐行登记。每款自己的规则写在各自的 test/<id>-page.test.ts。
// 模型说法的强弱由 test/model-claims.test.ts 管，封面和卡片图的真实宽高由 test/covers.test.ts 管。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { pageFile, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { hostIs, unlicensedRepo } from '../sites/nekoarcade.com/gen/license.ts';
import { HUMAN } from './claims.ts';

const root = join(import.meta.dirname, '..');
export const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
export const page = (path: string) => parsePage(read(join(site, 'pages', pageFile(path)))) as { meta: Record<string, any>; body: string };
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
export const LANGS = { en: '', ja: '/ja', zh: '/zh' } as const;
type Lang = keyof typeof LANGS;
const AI: Record<Lang, RegExp> = { en: /AI agent/, ja: /AIエージェント/, zh: /AI 试玩/ };
export const UNCONFIRMED: Record<Lang, string> = { en: 'Unconfirmed', ja: '未確認', zh: '未确认' };
const PHONE_OK = /Phone OK|スマホOK/i;

// 触屏列的一行：键盘那一格里的按键，和触屏格三语文字。没在触屏上实测到的写 'unconfirmed'，三语都必须是「未确认」
export type TouchRow = [keys: string, cell: 'unconfirmed' | Record<Lang, string>];
// 投稿日期和表单里写 AI 工具的那一行原文
export interface Submitted { date: string; quote: string }
// 三语正文里「作者投稿自述」的说法
const SELF_REPORT: Record<Lang, RegExp> = { en: /self-reported by the creator: in a submission to Neko Arcade/, ja: /作者の自己申告[^]{0,40}Neko Arcadeへ届いた投稿/, zh: /作者投稿自述/ };
export interface Game {
  id: string; name: string; official: string; author: string; authorUrl: string; model: string; hub?: string; released: string;
  lists: string[]; // 卡片要出现在哪些列表第 1 页（英日）
  touch: TouchRow[] | 'computer-only'; // computer-only：手机上完全不能玩，操作表没有触屏列，资料栏写「仅限电脑」
  onsite?: true; // 主人批准站内直玩的（事项 436 起）：卡片带「站内直玩」小标
  submitted?: Submitted; // 模型出处只有本站 /submit 投稿表单的才登记（事项 510 起）
  never?: RegExp; // 卡片的标题、短评、模型里不许出现的写法
}
export const rowOf = (id: string) => read(join(root, 'catalog/catalog-en.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((g) => g.id === id);

// 网页里所有带地址的属性，解析成网址（省略协议的按 https 算），挑出指向某个主机或其子域的
export const linksTo = (html: string, host: string) => [...new JSDOM(html).window.document.querySelectorAll('[href],[src],[action],[srcset],[poster]')]
  .flatMap((e) => ['href', 'src', 'action', 'srcset', 'poster'].map((a) => (e.getAttribute(a) ?? '').trim())).filter(Boolean)
  .map((u) => (/^\/\//.test(u) ? `https:${u}` : u)).filter((u) => hostIs(u, host));

// 模型出处：默认必须有公开网址。出处只有本站投稿表单的逐款登记 submitted，登记了就反过来要求——资料栏不放「来源」链接（没有读者能打开的出处），
// 收录表写着投稿日期和表单原文，三语正文写明是作者投稿自述
export function sourceErrors(g: Pick<Game, 'id' | 'model' | 'submitted'>, l: Lang, page: { src: string; body: string }, evidence: string): string[] {
  const s = g.submitted;
  if (!s) return /^https:\/\//.test(page.src) ? [] : [`${g.id}：模型出处要有网址，写进收录表 model_evidence；出处只有本站 /submit 投稿表单的，在 test/${g.id}-page.test.ts 登记 submitted（投稿日期和表单原文）`];
  const errors: string[] = [];
  if (!/^\d{4}-\d\d-\d\d$/.test(s.date) || !s.quote.startsWith('AI tools: ') || !s.quote.includes(g.model)) errors.push(`${g.id}：submitted 要写投稿日期和表单里「AI tools: …」那一行原文，原文里要有 ${g.model}`);
  if (!evidence.includes(`作者 ${s.date} 通过本站 /submit 投稿`) || !evidence.includes(s.quote)) errors.push(`${g.id}：收录表 model_evidence 要写「作者 ${s.date} 通过本站 /submit 投稿」和表单原文「${s.quote}」`);
  if (page.src) errors.push(`${g.id}：出处是投稿表单，资料栏不能有「来源」链接（现在是 ${page.src}），model_evidence 里别写 http 开头的网址`);
  if (!SELF_REPORT[l].test(page.body)) errors.push(`${g.id}：${l} 正文要写明模型说法是作者投稿自述`);
  return errors;
}

export function checkDetail(g: Game) {
  const row = rowOf(g.id);
  assert.equal(row.embed, 'no', '作者没有公开许可，embed 只能是 no');
  assert.ok(unlicensedRepo(row), 'license 要写「无许可」，改成 embed=yes 才会被拦住');
  assert.equal(row.url, g.official);
  const games = JSON.parse(read(join(site, 'games/games.json'))) as { title: string; iframe_url: string }[];
  // 同一个官网上主人另批了站内玩的别的游戏（diceparty.eu 上的 Dice Party Royale）不算：只认 catalog/frame-urls.json 登记的那个地址
  const others = new Set((JSON.parse(read(join(root, 'catalog/frame-urls.json'))).urls as { id: string; url: string }[]).filter((f) => f.id !== g.id).map((f) => f.url));
  assert.ok(!games.some((x) => x.title === row.title || (hostIs(x.iframe_url, new URL(g.official).hostname) && !others.has(x.iframe_url))), '不能进 games.json（站内玩）');
  for (const [l, prefix] of Object.entries(LANGS) as [Lang, string][]) {
    const path = `${prefix}/games/${g.id}`;
    const { meta, body } = page(path);
    const c = meta.content;
    assert.equal(meta.template, 'detail.html', `${path} 外链页用 detail.html`);
    assert.equal(meta.noindex, l === 'zh', `${path}：英日收录、中文不收录`);
    if (l !== 'zh') assert.equal(c.modified, g.released);
    assert.equal(c.g.url, g.official);
    assert.equal(c.play_label, ui[l]!.play_official);
    assert.deepEqual([c.g.author, c.g.author_url, c.g.model], [g.author, g.authorUrl, g.model]);
    assert.deepEqual(sourceErrors(g, l, { src: c.g.model_src, body }, row.model_evidence), [], path);
    assert.equal(c.crumb?.href, g.hub && `${prefix}${g.hub}`, `${path}：面包屑中间一级只给归在模型页的游戏`);
    assert.equal(c.h1, g.name, `${path}：H1 只写游戏名`);
    assert.ok(meta.title.length <= 60, `${path} 标题 ${meta.title.length} 字，不超过 60`);
    assert.ok(meta.description.length <= 160, `${path} 描述 ${meta.description.length} 字，不超过 160`);
    for (const [where, text] of Object.entries({ 标题: meta.title, 描述: meta.description, 正文: `${c.lead} ${body}` }))
      for (const name of [g.name, g.model]) assert.ok(text.includes(name), `${path} 的${where}要有 ${name}`);
    const all = [meta.title, meta.description, c.h1, c.lead, c.embed_note, body].join('\n');
    assert.ok(body.includes(`href="${g.authorUrl}"`), `${path} 正文要署名作者并链到作者主页 ${g.authorUrl}`);
    assert.match(body, AI[l], `${path} 正文要写明是 AI 试玩`);
    assert.doesNotMatch(all, HUMAN, `${path}：试玩是 AI 做的，不能写人工实测`);
    assert.doesNotMatch(body, /<iframe|\bMIT\b|open[- ]source game|オープンソースのゲーム|开源游戏/i, `${path}：不嵌入，也不能写成开源`);
    assert.doesNotMatch(`${meta.title} ${c.h1}`, /official|公式|官方|官网/i, `${path} 的标题不能写得像官方页面`);
    if (row.mobile !== 'yes') assert.doesNotMatch(all, PHONE_OK, `${path}：mobile=${row.mobile}，不能写 Phone OK / スマホOK`);
    if (g.touch === 'computer-only') assert.deepEqual(touchColumn(body), [], `${path}：手机上完全不能玩，操作表不要触屏列，表下写一句不支持触屏`);
    else assert.deepEqual(touchColumn(body), g.touch.map(([k, cell]) => [k, cell === 'unconfirmed' ? UNCONFIRMED[l] : cell[l]]),
      `${path} 操作表的触屏列：没在触屏上实测到的一律写「${UNCONFIRMED[l]}」；有了触屏证据，先改 test/${g.id}-page.test.ts 的登记`);
  }
}

// 渲染后网页里某个 h2 到下一个 h2 之间：看得见的文字、每个列表项的文字，和每个链接的 [文字, 地址]
export function sectionOf(html: string, h2: string): { text: string; items: string[]; links: [string, string][] } {
  const flat = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
  const head = [...new JSDOM(html).window.document.querySelectorAll('h2')].filter((h) => flat(h) === h2);
  assert.equal(head.length, 1, `网页里要正好有一个「${h2}」标题`);
  const parts: Element[] = [];
  for (let e = head[0]!.nextElementSibling; e && e.tagName !== 'H2'; e = e.nextElementSibling) parts.push(e);
  assert.ok(parts.length && parts.every((e) => !e.querySelector('[hidden]') && !e.hasAttribute('hidden')), `「${h2}」一节要有内容，且不能藏起来`);
  return { text: parts.map(flat).join('\n'), items: parts.flatMap((e) => [...e.querySelectorAll('li')].map(flat)), links: parts.flatMap((e) => [...e.querySelectorAll('a')].map((a): [string, string] => [flat(a), a.getAttribute('href') ?? ''])) };
}

// 第 3 列叫 Touch / タッチ / 触屏 的表（可以有几张），逐行取「键盘格里的按键 → 触屏格」；触屏格是「—」的行（手柄）不算
export function touchColumn(body: string): [string, string][] {
  const out: [string, string][] = [];
  let on = false;
  for (const line of body.split('\n')) {
    if (!line.startsWith('| ')) { on = false; continue; }
    const cells = line.slice(2, -2).split(' | ');
    if (/^(Touch|タッチ|触屏)$/.test(cells[2] ?? '')) { on = true; continue; }
    if (on && !/^-+$/.test(cells[0]!) && cells[2] !== '—') out.push([[...cells[1]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]).join(' '), cells[2]!]);
  }
  return out;
}

export function checkCards(g: Game) {
  const row = rowOf(g.id);
  for (const prefix of ['', '/ja'])
    for (const list of g.lists) {
      const { cards, section } = page(`${prefix}${list}` || '/').meta.content as { cards: Record<string, any>[]; section?: { cards: Record<string, any>[] } };
      const mine = [...(section?.cards ?? []), ...cards].filter((c) => c.id === g.id);
      assert.equal(mine.length, 1, `${prefix}${list || '/'} 第 1 页要正好有一张 ${g.name}`);
      const c = mine[0]!;
      assert.deepEqual([c.href, c.external, c.tags.on, !!c.tags.phone], [`${prefix}/games/${g.id}`, false, !!g.onsite, row.mobile === 'yes'], `${prefix}${list || '/'}`);
    }
}

type IndexRow = { h: string; t: string; m: string; b: string };
const catalogIndex = (l: 'en' | 'ja') => JSON.parse(read(join(site, `data/catalog/${l}.json`))).value as IndexRow[];
// 三语渲染后的每一页列表和英日筛选索引：用详情链接认出这款的卡片。text 是访客看到的整张卡（含图片替代文字和读屏说明），索引是这一条的全部文字
export interface OwnCard { where: string; model: string; texts: string[]; text: string }
export function ownCards(g: Game, rendered: Map<string, string>, index: (l: 'en' | 'ja') => IndexRow[] = catalogIndex): OwnCard[] {
  const found: OwnCard[] = [], seen = new Set<string>();
  for (const [path, html] of rendered) {
    if (!html.includes(`/games/${g.id}"`)) continue;
    for (const c of new JSDOM(html).window.document.querySelectorAll('article.card')) {
      const a = c.querySelector('.card-title a')!;
      if (!new RegExp(`^(/ja|/zh)?/games/${g.id}$`).test(a.getAttribute('href')!)) continue;
      const spoken = [c, ...c.querySelectorAll('*')].flatMap((e) => ['alt', 'aria-label', 'title'].map((n) => e.getAttribute(n) ?? ''));
      found.push({ where: path, model: c.querySelector('.card-model')!.textContent!.trim(), texts: [a.textContent!, c.querySelector('.card-blurb')!.textContent!], text: [c.textContent!, ...spoken].join(' ') });
      seen.add(path);
    }
  }
  for (const prefix of Object.values(LANGS)) for (const list of g.lists) {
    const path = `${prefix}${list}` || '/';
    if (rendered.has(path)) assert.ok(seen.has(path), `${path} 没认出 ${g.name} 的卡片：卡片模板改了就跟着改这里的选择器`);
  }
  for (const [l, prefix] of [['en', ''], ['ja', '/ja']] as const) {
    const rows = index(l).filter((x) => x.h === `${prefix}/games/${g.id}`);
    assert.equal(rows.length, 1, `data/catalog/${l}.json 要正好有一条 ${g.name}`);
    found.push({ where: `data/catalog/${l}.json`, model: rows[0]!.m, texts: [rows[0]!.t, rows[0]!.b], text: Object.values(rows[0]!).filter((v) => typeof v === 'string').join(' ') });
  }
  return found;
}

// 卡片和索引显示的模型必须是登记的那个
export function checkModels(g: Game, rendered: Map<string, string>) {
  for (const { where, model, texts } of ownCards(g, rendered)) {
    assert.equal(model, g.model, `${where} 的 ${g.name} 卡片：模型必须显示 ${g.model}`);
    if (g.never) for (const t of [model, ...texts]) assert.doesNotMatch(t, g.never, `${where} 的 ${g.name} 卡片`);
  }
}

// 资料栏「手机」那一格，三语
const COMPUTER_ONLY: Record<Lang, [label: string, text: string]> = { en: ['On phones', 'Computer only'], ja: ['スマホ', 'パソコン専用'], zh: ['手机', '仅限电脑'] };

export function checkRendered(g: Game, rendered: Map<string, string>) {
  const cover = JSON.parse(read(join(site, 'gen/covers.json')))[g.id] as { src: string; w: number; h: number };
  for (const [l, prefix] of Object.entries(LANGS) as [Lang, string][]) {
    const path = `${prefix}/games/${g.id}`;
    const html = rendered.get(path)!;
    const d = new JSDOM(html).window.document;
    assert.equal(d.querySelectorAll('iframe,[data-gf-frame],[data-gf-src]').length, 0, `${path}：不许有站内框`);
    assert.equal(d.querySelector('a.outshot')?.getAttribute('href'), g.official);
    assert.equal(d.querySelector('a.outshot .btn')?.textContent?.trim(), `${ui[l]!.play_official} ↗`);
    const img = d.querySelector('a.outshot img')!;
    assert.deepEqual([img.getAttribute('src'), img.getAttribute('width'), img.getAttribute('height')], [cover.src, String(cover.w), String(cover.h)], `${path}：封面宽高要等于图片真实宽高（gen/covers.json 的 w、h）`);
    assert.equal(img.getAttribute('alt'), ui[l]!.cover_alt!.replace('{t}', g.name), `${path}：封面 alt`);
    if (g.touch === 'computer-only') {
      const [label, text] = COMPUTER_ONLY[l];
      const cells = [...d.querySelectorAll('.facts > div')].filter((x) => x.querySelector('dt')?.textContent?.trim() === label).map((x) => x.querySelector('dd')?.textContent?.trim());
      assert.deepEqual(cells, [text], `${path} 资料栏的「${label}」：手机上完全不能玩，要写「${text}」（gen/reviews/${g.id}.json 的 computer_only）`);
    }
    const out = [...d.querySelectorAll('.d-head a, .d-play a, .d-prose a, .d-facts a')].filter((a) => /^https?:/.test(a.getAttribute('href') ?? ''));
    assert.ok(out.length >= 5, path);
    for (const a of out) assert.deepEqual([a.getAttribute('target'), a.getAttribute('rel')], ['_blank', 'noopener noreferrer'], `${path} 的 ${a.getAttribute('href')}：正文里的写成 <a href="…" target="_blank" rel="noopener noreferrer">`);
  }
}
