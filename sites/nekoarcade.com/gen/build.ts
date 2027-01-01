// 生成 nekoarcade.com 的页面：node sites/nekoarcade.com/gen/build.ts
// 输入：catalog/catalog-*.jsonl（收录表）、gen/reviews/<id>.json（卡片概括和详情页文字，只有写了的才上卡片）、
//       gen/ui.json（三语界面文字）、gen/src/**/*.md（手写页面，不含 content.ui）。
// 输出：pages/**/*.md（每页带上这种语言的 content.ui；目录页带卡片；详情页带游戏信息），games/games.json（站内玩的游戏）。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { NO_LICENSE, OPEN_LICENSES, OWNER_APPROVED, embedProblem, hostIs, type FrameEntry } from './license.ts';
import { eventErrors, eventIdOf, openEventPaths, type EventEntry } from './events.ts';
import { parsePage, serializePage, pagePath, pageFile } from '../../../../gefeisites-sites/scripts/lib/layout.ts';

const here = dirname(new URL(import.meta.url).pathname);
const site = join(here, '..');
const root = join(site, '..', '..');

type Lang = 'en' | 'ja' | 'zh';
const LANGS: Lang[] = ['en', 'ja', 'zh'];
const PREFIX: Record<Lang, string> = { en: '', ja: '/ja', zh: '/zh' };

interface Play {
  id: string; title: string; author: string; author_url: string; url: string; platform: string; lang: string;
  model: string; model_evidence: string; embed: string; embed_evidence: string; cover_url: string; mobile: string | null;
  played_at: string | null; play_minutes: number; scores: { fun: number; polish: number; mobile: number; ai_use: number } | null; status: string;
  played?: boolean; needs_webgpu?: boolean; needs_webgpu_source?: string; needs_webgpu_quote?: string; intro_url?: string; source_url?: string; license?: string; related_urls?: string[]; frame_loads?: string; frame_loads_evidence?: string; embed_basis?: string; embed_quote?: string; embed_source?: string;
  community?: { rating: number | null; rating_count: number; comments_count?: number; sources?: string[] } | null;
  purchases?: 'cosmetic'; // 内购：登记了的，详情页导语下面单独一行写明（ui.json 的 paid_cosmetic）；没有内购的不写
  genres?: string[]; // 玩法：GENRES 里的 1～2 个，逐款人工判断（首页筛选用）
}
interface Review {
  added: string; // 收录日期 YYYY-MM-DD
  model?: string; // 展示用的模型写法（不写用试玩记录里的）
  group?: string[]; // 归到哪些模型页：MODELS 里的 group（claude、astra）
  pin?: Record<string, number>; // 在哪些页置顶（claude 页的置顶放在列表上方的专区）、排第几（{ astra: 1 } = Astra 页第 1 张）：键是 PIN_PAGES 里的 key（模型页要 group 里有，vibe 页要已放开收录并试玩过），同一页的名次不能重复
  blurb: Record<Lang, string>;
  detail?: {
    cover?: string; h1: Record<Lang, string>;
    h1_keep?: Record<Lang, string[]>; // H1 里不许断行的几段（如 GPT-6.3 Astra、3D都市破壊），每段整体换行
    prose_class?: string; // 正文加的样式类（keys：行内代码显示成键盘按键）
    note?: Record<Lang, string>; // 换掉封面下的通用外链说明
    single_play_link?: boolean; // 封面按钮已经够用：作者框里不再重复「去某某玩」
    noreferrer?: boolean; // 去原页玩的链接加 rel="noopener noreferrer"（不把本站地址带给对方）
    noreferrer_all?: boolean; // 作者、模型出处、玩家评论的链接也加 noreferrer（事项 404 起的新页面；旧页面输出不改）
    computer_only?: boolean; // 手机上打不开、完全不能玩的：资料栏「手机」写「仅限电脑」，不用 mobile=no 通用的「建议用电脑」（事项 424 起；旧页面输出不改）
    title: Record<Lang, string>; description: Record<Lang, string>; lead: Record<Lang, string>; body: Record<Lang, string>;
  };
  cover?: string; // 卡片图（素材地址），不写用作者封面
}

const plays = new Map<string, Play>();
const playRows: Play[] = []; // 两份收录表的每一行（嵌入检查逐行做，不管有没有短评）
for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl']) {
  const p = join(root, 'catalog', f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) if (line.trim()) { const g = JSON.parse(line) as Play; plays.set(g.id, g); playRows.push(g); }
}
// 每款一份：gen/reviews/<id>.json（卡片概括、收录日期、详情页文字）
const reviews = Object.fromEntries(readdirSync(join(here, 'reviews')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(here, 'reviews', f), 'utf8'))])) as Record<string, Review>;
const ui = JSON.parse(readFileSync(join(here, 'ui.json'), 'utf8')) as Record<Lang, Record<string, string>>;
const badgeImg = JSON.parse(readFileSync(join(here, 'badges', 'badges.json'), 'utf8')) as Record<'en' | 'ja', string>;
const covers = (existsSync(join(here, 'covers.json')) ? JSON.parse(readFileSync(join(here, 'covers.json'), 'utf8')) : {}) as Record<string, { src: string; pos?: string; fit?: string; card?: string; w?: number; h?: number; card_w?: number; card_h?: number }>;
// 卡片和详情页用的封面：本站存好的那份优先（gen/covers.ts），没有就空着走占位，不盗链
const coverOf = (id: string) => covers[id]?.src ?? '';
// 卡片图：covers.json 的 card（本站素材，左上留给机台号和分数）优先，没有就用封面
const cardCoverOf = (id: string) => covers[id]?.card ?? coverOf(id);
// 卡片图的真实宽高：covers.json 记了 card_w、card_h 的才传（旧条目照旧输出 630×500；12-26 起收录的必须记，test/covers.test.ts 管着）
const cardSizeOf = (id: string) => { const c = covers[id]; return c?.card && c.card_w && c.card_h ? { w: c.card_w, h: c.card_h } : undefined; };

const overall = (s: NonNullable<Play['scores']>) => ((s.fun * 2 + s.polish + s.mobile + s.ai_use) / 5).toFixed(1);
// 平台名：「官网」是游戏自己的官方网站（按语言写成 Official Site / 公式サイト / 官网）；作者自建站和其他取域名
const platformName = (p: Play, l: Lang) => (p.platform === '官网' ? ui[l].platform_official! : p.platform === '其他' || p.platform === '作者自建站' ? new URL(p.url).hostname.replace(/^www\./, '') : p.platform);
const playLabel = (p: Play, l: Lang) => (p.platform === '官网' ? ui[l].play_official! : sub(ui[l].play_on, '{p}', platformName(p, l)));
// 模型依据里作者原帖的网址（卡片「来源」链接和详情页都用它）
const sourceOf = (p: Play) => (/https?:\/\/\S+/.exec(p.model_evidence) ?? [''])[0].replace(/[)）。]+$/, '');
// 录屏地址：视频文件，或 YouTube、X 上的视频链接
const isRecording = (url: string) => {
  const u = new URL(url);
  const host = u.hostname.replace(/^(www\.|m\.|mobile\.)/, '');
  return /\.(mp4|webm|mov)$/i.test(u.pathname) || ['youtube.com', 'youtu.be'].includes(host) || (['x.com', 'twitter.com'].includes(host) && /\/video\//.test(u.pathname));
};
const modelText = (m: string, l: Lang) => (m === '未注明' ? ui[l].model_unknown : m.replace(/、/g, ' / '));

// 模型页：卡片按短评的 group 归页；首页「按模型找」只列有游戏的，至少两个才显示
const MODELS = [
  // section：这一页置顶的游戏（短评 pin）不混进下面的列表，单独放在列表上方的专区里；专区标题写明了模型，只收收录表 model 含这个模型的（事项 392）
  { group: 'claude', path: '/claude-games', name: 'Claude', section: { title: 'hl_claude', model: 'Claude Opus 5.6' } },
  { group: 'astra', path: '/gpt-6-3-astra-games', name: 'GPT-6.3 Astra' },
] as { group: string; path: string; name: string; section?: { title: string; model: string } }[];
// 收录表 model 里写着这个模型（词边界匹配，Claude Opus 5.60 这类不算）
const hasModel = (model: string, want: string) => new RegExp(`(^|[^\\w.-])${want.replace(/\./g, '\\.')}(?![\\w-]|\\.\\d)`).test(model);
const groupOf = (r: Review, group: string) => r.group?.includes(group) ?? false;
const batches = (JSON.parse(readFileSync(join(root, 'catalog', 'index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[] }[] }).batches;
const released = new Set(batches.flatMap((b) => b.ids));
// 能置顶的页（短评 pin 的键）：模型页只能置顶归在这一页的游戏；Vibe coded 专题页只能置顶已放开收录、试玩过的（事项 364）
const PIN_PAGES: { key: string; path: string; may: (id: string, r: Review, played: boolean) => boolean; why: string }[] = [
  ...MODELS.map((m) => ({
    key: m.group, path: m.path,
    may: (id: string, r: Review) => groupOf(r, m.group) && (!m.section || hasModel(plays.get(id)!.model, m.section.model)),
    why: m.section ? `group 里没有 ${m.group}，或收录表 model 没写 ${m.section.model}：这一页的置顶放在「${m.section.model}」专区，只收作者写明用它做的` : 'group 里没有：只能在自己归属的模型页置顶',
  })),
  { key: 'vibe', path: '/vibe-coded-games', may: (id, _r, played) => released.has(id) && played, why: '它还没放开收录或没试玩：Vibe coded 页只收已放开收录、玩过并打分的' },
];
// 玩法固定 7 类（事项 351，saas总管 12-18 定）：每款 1～2 个，写在收录表 genres；显示名在 gen/ui.json 的 g_<值>
const GENRES = ['action', 'puzzle', 'arcade', 'sim', 'casual', 'roguelike', 'escape'] as const;
// 首页筛选的 AI 模型组：Claude、Astra 按短评 group；OpenAI 系、Gemini 按收录表 model（作者原话）
const FILTER_MODELS = [
  { v: 'claude', test: (e: Entry) => groupOf(e.r, 'claude') },
  { v: 'openai', test: (e: Entry) => /ChatGPT|Codex|OpenAI|GPT(?!-6\.3 Astra)/.test(e.p.model) },
  { v: 'gemini', test: (e: Entry) => /Gemini|Nano Banana|Antigravity/i.test(e.p.model) },
  { v: 'astra', test: (e: Entry) => groupOf(e.r, 'astra') },
];
// 卡片小标、首页工具条、徽章只给英文和日文（中文页保持原样）
const TAGGED = (l: Lang) => l !== 'zh';

// score：只有试玩过（played: true）的才有编辑分，没试玩的是空字符串
interface Entry { id: string; p: Play; r: Review; score: string; no: string; played: boolean; pop: number }
const entries: Entry[] = [];
for (const [id, r] of Object.entries(reviews)) {
  const p = plays.get(id);
  if (!p) throw new Error(`reviews.json 里的 ${id} 在试玩记录里找不到`);
  for (const g of r.group ?? []) if (!MODELS.some((m) => m.group === g)) throw new Error(`${id} 的 group 写了 ${g}，只能是 ${MODELS.map((m) => m.group).join('、')}`);
  const isPlayed = p.played === true && !!p.scores;
  for (const [g, n] of Object.entries(r.pin ?? {})) {
    const pg = PIN_PAGES.find((x) => x.key === g);
    if (!pg) throw new Error(`${id} 的 pin 写了 ${g}：只能是 ${PIN_PAGES.map((x) => x.key).join('、')}`);
    if (!pg.may(id, r, isPlayed)) throw new Error(`${id} 的 pin 写了 ${g}，但 ${pg.why}`);
    if (!Number.isInteger(n) || n < 1) throw new Error(`${id} 的 pin.${g} 写了 ${n}：写从 1 开始的名次（1 = 第一张）`);
  }
  // 有源码仓库的：只收 https 地址，并写明许可证
  if (p.source_url !== undefined && (!/^https:\/\/\S+$/.test(p.source_url) || !p.license)) throw new Error(`${id} 写了 source_url，但不是 https 地址或没写 license：两项一起在收录表补齐（仓库没有许可证的，license 写「${NO_LICENSE}」）`);
  if (p.license !== undefined && p.license !== NO_LICENSE && !OPEN_LICENSES.includes(p.license)) throw new Error(`${id} 的 license 写的是「${p.license}」：写仓库许可证的 SPDX 名（${OPEN_LICENSES.join('、')}），没有许可证写「${NO_LICENSE}」`);
  // 等核实资料的占位（«待补…»）不许生成上线
  const hole = /«待补[^»]*»/.exec(JSON.stringify([r, p]));
  if (hole) throw new Error(`${id} 还有占位 ${hole[0]}：等核实资料补进收录表 / gen/reviews/${id}.json 再生成`);
  // Astra 页只收作者本人写明用 GPT-6.3 Astra 做、能打开玩的，卡片要能链到作者原帖（主人要求标明信息来源）
  if (r.group?.includes('astra')) {
    // 以收录表的 model 为准（不认短评里的展示名），词边界匹配：GPT-6.3 Astral 这类不算
    if (!/(^|[^\w.-])GPT-6\.3 Astra(?![\w-])/.test(p.model)) throw new Error(`${id} 归在 astra 页，但收录表 model 写的是「${p.model}」：要照作者原话写明 GPT-6.3 Astra，作者没写明就别归 astra`);
    if (!/^https:\/\//.test(sourceOf(p))) throw new Error(`${id} 归在 astra 页，但 model_evidence 里没有 https 开头的出处网址：在收录表 model_evidence 里补上作者说明用 GPT-6.3 Astra 的那条帖子网址`);
    if (!/^https:\/\/\S+$/.test(p.url ?? '') || p.status === 'broken' || p.status === 'skipped') throw new Error(`${id} 归在 astra 页，但游戏地址不是 https 开头的绝对网址或状态是 ${p.status}：只收能在浏览器打开玩的，打不开的从 gen/reviews 删掉这一款`);
    if (isRecording(p.url)) throw new Error(`${id} 归在 astra 页，但游戏地址 ${p.url} 是录屏：只收能在浏览器直接玩的，把 url 换成可玩的游戏页，没有就别收`);
  }
  if (p.status !== 'ok') throw new Error(`${id} 收录状态是 ${p.status}，不能上卡片`);
  const gs = p.genres ?? [];
  if (gs.length < 1 || gs.length > 2 || new Set(gs).size !== gs.length || gs.some((g) => !(GENRES as readonly string[]).includes(g)))
    throw new Error(`${id} 的 genres 写的是 ${JSON.stringify(p.genres)}：在收录表写 1～2 个，只能是 ${GENRES.join('、')}（逐款看标题、作者简介和试玩记录判断）`);
  const played = isPlayed;
  if (!played && p.scores) throw new Error(`${id} 没标已试玩却有编辑分`);
  entries.push({ id, p, r, score: played ? overall(p.scores!) : '', no: '', played, pop: p.community?.rating_count ?? 0 });
}
// 同一页的置顶名次不能重复
for (const m of PIN_PAGES) {
  const taken = new Map<number, string>();
  for (const e of entries) {
    const n = e.r.pin?.[m.key];
    if (n === undefined) continue;
    if (taken.has(n)) throw new Error(`${taken.get(n)} 和 ${e.id} 都写了 pin.${m.key} = ${n}：同一页的置顶名次不能重复`);
    taken.set(n, e.id);
  }
}
// 置顶：pin 写了这一页的按名次排在最前（头牌），其余照常按分数
const pinnedFirst = (key: string) => (a: Entry, b: Entry) => {
  const x = a.r.pin?.[key] ?? Infinity, y = b.r.pin?.[key] ?? Infinity;
  return x === y ? 0 : x < y ? -1 : 1;
};
// 机台号：按收录日期、再按 id，固定下来
entries.sort((a, b) => a.r.added.localeCompare(b.r.added) || a.id.localeCompare(b.id)).forEach((e, i) => (e.no = String(i + 1).padStart(2, '0')));

// 没试玩、又没有任何玩家评论或评分的，只能说「来自作者原帖」，不能写「作者和玩家」
const hasPlayerVoice = (p: Entry['p']) => (p.community?.comments_count ?? 0) > 0 || (p.community?.rating_count ?? 0) > 0;
const href = (e: Entry, l: Lang) => (e.r.detail ? `${PREFIX[l]}/games/${e.id}` : e.p.url);
// 封面图的替代文字：游戏名 + 封面说明（ui.json 的 cover_alt，详情页封面同一句）
// 文案占位符换成数据：用回调，游戏名、作者名里的 $& 之类不被当成替换符号
const sub = (s: string, k: string, v: string) => s.replace(k, () => v);
const coverAlt = (e: Entry, l: Lang) => sub(ui[l].cover_alt, '{t}', e.p.title);
const card = (e: Entry, l: Lang) => ({
  no: e.no, title: e.p.title, author: e.p.author, model: modelText(e.r.model ?? e.p.model, l), score: e.score, basis: e.played ? ui[l].basis_played : hasPlayerVoice(e.p) ? ui[l].basis_collected : ui[l].basis_author,
  cover: cardCoverOf(e.id), alt: coverAlt(e, l), ...(covers[e.id]?.pos ? { cover_pos: covers[e.id]!.pos } : {}), ...(cardSizeOf(e.id) ? { cover_w: cardSizeOf(e.id)!.w, cover_h: cardSizeOf(e.id)!.h } : {}), href: href(e, l), external: !e.r.detail, platform: platformName(e.p, l), ext: sub(ui[l].on_site, '{p}', platformName(e.p, l)), blurb: e.r.blurb[l],
  // 没试玩的 Astra 游戏：卡片上标出信息来源（作者原帖）
  ...(!e.played && groupOf(e.r, 'astra') ? { source: sourceOf(e.p), source_text: ui[l].source_post } : {}),
  // 收藏按钮（事项 351 第 1B 批，英日）：id 给书签按钮；直接外跳的卡片点开就记进「最近开いた」（go）
  ...(TAGGED(l) ? { tags: tagsOf(e, l), id: e.id, save: sub(ui[l].sv_card!, '{t}', e.p.title), ...(!e.r.detail ? { go: e.id } : {}) } : {}),
});
// 卡片小标：在哪里玩（只按 frameOf）+ 手机（只认 mobile=yes）。直接外跳的卡标题已有 ↗，外部小标不再带箭头
function tagsOf(e: Entry, l: Lang) {
  const t = ui[l];
  const on = !!(e.r.detail && frameOf(e));
  return {
    // 站内玩、手机的小标文字本身就说清了；外部小标的 ↗ 读屏念不清，换成一句说明
    // 有站内详情、最终去外站玩的：小标带 ↗，读屏念「在作者的网站上玩」（窄屏放不下时样式藏起箭头）。直接外跳的卡标题已有 ↗，小标只写「外部」
    on, play: on ? t.tag_on : t.tag_off, ...(!on && e.r.detail ? { play_sr: t.tag_off_sr, arrow: true } : {}),
    ...(e.p.mobile === 'yes' ? { phone: t.tag_phone } : {}),
  };
}
// 试玩过的按编辑分排在前；没试玩的排在后面，按社区评分人数
const byScore = (a: Entry, b: Entry) => Number(b.played) - Number(a.played) || (+b.score || 0) - (+a.score || 0) || b.pop - a.pop || a.no.localeCompare(b.no);
// 新收录：按收录日期，同一天的已放开收录的详情页排前（事项 364：加新卡时已放开的页不被挤出第 1 页），再按机台号
const byNew = (a: Entry, b: Entry) => b.r.added.localeCompare(a.r.added) || Number(released.has(b.id)) - Number(released.has(a.id)) || b.no.localeCompare(a.no);

// 站内玩：只有收录表 embed=yes 的（作者原话 / 嵌入代码 / 平台条文，或主人逐款同意，test/catalog-embed.test.ts 管着依据），
// 框架地址用收录表 frame_loads_evidence 里实测能加载的那个地址，不手写，而且要在「允许站内嵌入的地址」名单里：
//   itch.io 作者本人上传的 embed-upload 地址；或 catalog/frame-urls.json 给这一款登记的官方地址（主人逐款批准、记了响应头实测，事项 364 起）。
// 名单外的地址一律不出站内框，卡片小标「站内直玩」和 games.json 都只按这里判断
const frameUrls = (JSON.parse(readFileSync(join(root, 'catalog', 'frame-urls.json'), 'utf8')) as { urls: FrameEntry[] }).urls;
// 证据里的网址：协议大小写都认（禁止嵌入的主机按解析后的主机名判断）
const urlsIn = (text: string): string[] => text.match(/https?:\/\/[^\s"'<>)）」”，。；]+/gi) ?? [];
// 不许站内嵌入的平台：原页或证据里的地址在这些主机或子域上，embed=yes 直接报错
const FRAME_BANNED = [
  { host: 'spawn.co', why: 'Spawn 服务条款 4(j) 禁止 frame、4(o) 禁止聚合站（https://www.spawn.co/terms-of-service）' },
  { host: 'swingverse.app', why: '官网响应头 frame-ancestors 只许它自己和 x.com / twitter.com 嵌入（2026-12-17 curl -sIL 实测）' },
];
// 名单里的官方地址要是规范写法：完整 https、不带用户名密码、主机名小写且没有结尾的点、和浏览器解析后的写法一字不差
function urlProblem(u: string): string {
  let x: URL;
  try { x = new URL(u); } catch { return '不是完整网址'; }
  if (x.protocol !== 'https:') return '要 https 开头';
  if (x.username || x.password || u.includes('@')) return '不能带用户名或密码（@）';
  const raw = /^https:\/\/([^/?#]*)/.exec(u)?.[1] ?? '';
  if (raw !== x.host || x.hostname.endsWith('.')) return '主机名要全小写、不带结尾的点';
  if (x.href !== u) return `要写成规范写法 ${x.href}`;
  return '';
}
// 欠账名单：apex-formula 的 embed=yes 依据是 MIT 许可证，但没测过外站框架加载（frame_loads_evidence「未测外站框架加载」），一直外链。
// 补测后按名单流程登记，或改回 embed=no，再从这里删掉；不许往里加
const EMBED_DEBT = ['apex-formula'];
const EMBED_FIX = '：改回 embed=no（外链去原页玩），或补齐 catalog/frame-urls.json 里这一款的主人批准原文和响应头实测，并在收录表写上 embed_basis=owner_approved、frame_loads=yes、embed_quote（照抄批准原文）、embed_source=catalog/frame-urls.json，frame_loads_evidence 写上同一个地址的实测结果';
// 官网名单的一条记录：单独核对，不因为这一款证据里另有 itch.io 地址就跳过
function officialCheck(f: (typeof frameUrls)[number], p: Play): string {
  const where = `catalog/frame-urls.json 里 ${f.id} 的 ${f.url}`;
  const bad = urlProblem(f.url);
  if (bad) throw new Error(`${where}：${bad}${EMBED_FIX}`);
  for (const b of FRAME_BANNED) if (hostIs(f.url, b.host)) throw new Error(`${where}：${b.host} 不许站内嵌入（${b.why}）。把 embed 改回 no，并从名单删掉这一条`);
  if (urlProblem(p.url) || new URL(p.url).origin !== new URL(f.url).origin) throw new Error(`${where}：名单地址要在这款游戏收录表 url（${p.url}）的同一个官网上（同一个 https 主机）${EMBED_FIX}`);
  if (!OWNER_APPROVED.test(f.approved ?? '')) throw new Error(`${where}：approved 要照抄主人的批准记录（「主人批准事项 N：…」）${EMBED_FIX}`);
  if (p.embed_basis !== 'owner_approved') throw new Error(`${where}：官网名单只收主人批准的，收录表 embed_basis 要是 owner_approved（现在是 ${p.embed_basis ?? '空'}）${EMBED_FIX}`);
  if (p.embed_quote !== f.approved || p.embed_source !== 'catalog/frame-urls.json') throw new Error(`${where}：收录表 embed_quote 要一字不差照抄名单里的批准原文，embed_source 写 catalog/frame-urls.json${EMBED_FIX}`);
  const checked = f.checked ?? '';
  if (!checked.includes('frame-ancestors') || !checked.includes('X-Frame-Options') || !urlsIn(checked).includes(f.url)) throw new Error(`${where}：checked 要写对这个地址（一字不差）的响应头实测（X-Frame-Options、CSP frame-ancestors 都查过）${EMBED_FIX}`);
  if (p.frame_loads !== 'yes') throw new Error(`${where}：收录表 frame_loads 要是 yes（实测能在框里加载）${EMBED_FIX}`);
  if (!urlsIn(p.frame_loads_evidence ?? '').includes(f.url)) throw new Error(`${where}：收录表 frame_loads_evidence 里要写着这个地址（一字不差）的实测结果${EMBED_FIX}`);
  return f.url;
}
// 每行 embed=yes 的收录在这里定下站内框地址，找不到合格地址就报错（不再悄悄退回外链）
function frameCheck(p: Play): string {
  if (p.embed !== 'yes') return '';
  const f = frameUrls.find((x) => x.id === p.id);
  // 没有开源许可的不许站内嵌入（事项 392），唯一的例外见 gen/license.ts 的 embedProblem
  const blocked = embedProblem(p, f);
  if (blocked) throw new Error(`${p.id} 写了 embed=yes，但${blocked}`);
  const evidence = p.frame_loads_evidence ?? '';
  for (const b of FRAME_BANNED)
    if ([p.url, ...urlsIn(evidence)].some((u) => hostIs(u, b.host))) throw new Error(`${p.id} 写了 embed=yes，但原页或证据地址在 ${b.host}：${b.why}。把 embed 改回 no`);
  if (f) return officialCheck(f, p);
  const itch = /https:\/\/itch\.io\/embed-upload\/\d+/.exec(evidence);
  if (itch) return itch[0];
  // 欠账（事项 364 加这条检查时已有的，只许减少）：写了 embed=yes 却没有实测框架地址的，暂时照旧外链
  if (EMBED_DEBT.includes(p.id)) return '';
  throw new Error(`${p.id} 写了 embed=yes，但没有合格的站内嵌入地址（证据里没有 itch.io embed-upload 地址，catalog/frame-urls.json 也没登记这一款）${EMBED_FIX}`);
}
{
  const seen = new Set<string>();
  for (const f of frameUrls) {
    if (seen.has(f.id)) throw new Error(`catalog/frame-urls.json 里 ${f.id} 登记了两次：一款只登记一个官方地址`);
    seen.add(f.id);
    const p = plays.get(f.id);
    if (!p || p.embed !== 'yes') throw new Error(`catalog/frame-urls.json 里 ${f.id} 的 ${f.url}：收录表里这一款要 embed=yes；改回外链的游戏把这一条从名单删掉`);
  }
}
for (const id of EMBED_DEBT) {
  const p = plays.get(id);
  if (!p || p.embed !== 'yes' || /https:\/\/itch\.io\/embed-upload\/\d+/.test(p.frame_loads_evidence ?? '') || frameUrls.some((f) => f.id === id)) throw new Error(`gen/build.ts 的 EMBED_DEBT 里 ${id} 已经不欠账了（改成了 embed=no 或有了合格地址）：把它从欠账名单删掉`);
}
// 两份收录表的每一行都过一遍（包括没有短评的）；站内框、卡片小标、games.json 都只用这一份结果
for (const p of playRows) frameCheck(p);
const frames = new Map([...plays].map(([id, p]) => [id, frameCheck(p)] as const));
const frameOf = (e: Entry) => frames.get(e.id) ?? '';
// /best 必须保留的已放开详情页（随源码提交的名单 gen/best-keep.json，不读生成目录里的旧输出）
const bestKeep = new Set((JSON.parse(readFileSync(join(here, 'best-keep.json'), 'utf8')) as { ids: string[] }).ids);
// /new 第 1 页必须保留的已放开详情页（gen/new-keep.json，同样随源码提交）
const newKeep = new Set((JSON.parse(readFileSync(join(here, 'new-keep.json'), 'utf8')) as { ids: string[] }).ids);
const gamesFile = join(site, 'games', 'games.json');
const oldGames = existsSync(gamesFile) ? (JSON.parse(readFileSync(gamesFile, 'utf8')) as { id?: string; title: string }[]) : [];
const gameIds = Object.fromEntries(entries.map((e) => [e.id, oldGames.find((g) => g.title === e.p.title)?.id]).filter(([, v]) => v)) as Record<string, string>;

// H1 里不许断行的一段拆出来，模板用 nowrap 包住；每种语言的 H1 都要含这一段
const h1Parts = (id: string, h1: string, keep: string[]) => {
  const parts: { text: string; keep?: true }[] = [];
  let rest = h1;
  for (const k of keep) {
    const i = rest.indexOf(k);
    if (i < 0) throw new Error(`${id} 的 detail.h1_keep「${k}」不在 H1「${h1}」里（要按在 H1 里出现的先后写）`);
    if (i > 0) parts.push({ text: rest.slice(0, i) });
    parts.push({ text: k, keep: true });
    rest = rest.slice(i + k.length);
  }
  if (rest) parts.push({ text: rest });
  return { h1_parts: parts };
};

// 输出
const pagesDir = join(site, 'pages');
rmSync(pagesDir, { recursive: true, force: true });
// 收录节奏（saas总管 12-04）：中文版全部不收录；详情页只放开 catalog/index-batches.json 里列过的（英日成对），其余在线但不收录。
// 每页都明确写 noindex（true / false）：引擎 page_upsert 省略的字段保留旧值，不写就改不回来。（batches、released 在文件前部读入）
// 放开收录那天就是这页的内容更新日期（站点地图 lastmod），增长官按放开日统计收录周期（saas总管 12-07）。中文版不收录，不改。
const releasedOn = new Map(batches.flatMap((b) => b.ids.map((id) => [id, b.date] as const)));
const releaseDateOf = (path: string) => (path.startsWith('/zh/') ? undefined : releasedOn.get(/\/games\/([^/]+)$/.exec(path)?.[1] ?? ''));
// 活动专题页（catalog/events.json）：有主人批准原文、这种语言的源稿又写了 finished: true 的才放开（gen/events.ts）；中文页照旧一律不收录
const events = (JSON.parse(readFileSync(join(root, 'catalog', 'events.json'), 'utf8')) as { events: EventEntry[] }).events;
const eventProblems = eventErrors(events, ['/', '/new', '/vibe-coded-games']);
if (eventProblems.length) throw new Error(eventProblems.join('\n'));
const openEvents = openEventPaths(events, (id, l) => {
  const f = join(here, 'src', l, 'events', `${id}.md`);
  if (!existsSync(f)) throw new Error(`catalog/events.json 的 ${id} 缺 gen/src/${l}/events/${id}.md：英日中三版都要有`);
  return parsePage(readFileSync(f, 'utf8'));
});
// 列表页上的活动入口卡（只在第 1 页）
const eventCards = (local: string, l: Lang) => events.filter((e) => e.card_on?.includes(local || '/') && openEvents.has(`${PREFIX[l]}/events/${e.id}`)).map((e) => ({ href: `${PREFIX[l]}/events/${e.id}`, text: e.card![l] }));
// 页码页用引擎的 noindex：链接可跟随，不进站点地图和 IndexNow。默认规范链接就是当前页。
const noindexOf = (path: string) => path === '/zh' || path.startsWith('/zh/') || /\/page\/\d+$/.test(path) ||
  (/\/games\/([^/]+)$/.test(path) && !released.has(/\/games\/([^/]+)$/.exec(path)![1]!)) ||
  (/\/events\//.test(path) && !openEvents.has(path));
// 固定日期（gen/pinned-dates.json）：引擎在没写 content.modified 时，把标题、描述、正文、content 最后变动那天当内容更新日期
// （站点地图 lastmod、法务页上显示的日期）。只改导览、增长官要求日期不变的页，在这里写死原来的日期，
// 并记下当时内容的指纹：内容真变了而日期没处理，生成直接失败。
const pinned = JSON.parse(readFileSync(join(here, 'pinned-dates.json'), 'utf8')) as Record<string, { modified: string; fingerprint: string }>;
const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v);
// 和引擎判断「内容变没变」同一口径：标题、描述、正文、content（content.modified 本身不算）
const fingerprintOf = (meta: Record<string, unknown>, body: string) => {
  const { modified, ...content } = (meta.content ?? {}) as Record<string, unknown>;
  return createHash('sha256').update(JSON.stringify(stable({ title: meta.title, description: meta.description, body, content }))).digest('hex').slice(0, 16);
};
const pinsUsed = new Set<string>();
const write = (path: string, meta: Record<string, unknown>, body: string) => {
  meta = { ...meta, noindex: noindexOf(path) };
  body = body.endsWith('\n') ? body : `${body}\n`;
  const day = releaseDateOf(path);
  if (day) meta = { ...meta, content: { ...(meta.content as Record<string, unknown>), modified: day } };
  const pin = pinned[path];
  if (pin) {
    if ((meta.content as Record<string, unknown>)?.modified !== undefined) throw new Error(`${path} 既有固定日期又自己写了 content.modified：两处只留一处`);
    const fp = fingerprintOf(meta, body);
    if (fp !== pin.fingerprint) throw new Error(`${path} 的内容变了（指纹 ${pin.fingerprint} → ${fp}），gen/pinned-dates.json 里还写死着 ${pin.modified}：内容真更新了就删掉这一条，让引擎记新的更新日期；要写死新日期就把 modified 改成新日期、fingerprint 改成 ${fp}。站点地图 lastmod 会跟着变，可收录页先过增长官，再刷新 test/fixtures/seo-freeze`);
    meta = { ...meta, content: { ...(meta.content as Record<string, unknown>), modified: pin.modified } };
    pinsUsed.add(path);
  }
  const f = join(pagesDir, pageFile(path));
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, serializePage(meta, body));
};
const uiFor = (l: Lang) => {
  // 翻页文案只写进有分页的列表，来源链接文字只写进对应的卡片，WebGPU 提示、内购提示、「仅限电脑」只写进需要它的详情页。
  // 招牌补充语（日文「ダウンロード不要」）只写进首页第一页的招牌，面包屑和侧栏分类链接按游戏单独写进 content。
  // 首页工具条、徽章、详情页分享、模型页专区的文字（t_、g_、m_、b_、sh_、hl_ 开头）只写进用到的地方；
  // 卡片小标（tag_）和收藏抽屉（sv_）的文字页头抽屉要用，英日每页都带（中文没有这些字段，页面不变）
  const { pagination, page_number, previous, next, previous_label, next_label, source_post, webgpu_tip, paid_cosmetic, mobile_computer_only, source_code, source_nolicense, platform_official, play_official, sign_note, crumb_claude, crumb_astra, more_claude, more_astra, more_all, ...rest } = ui[l];
  const common = Object.fromEntries(Object.entries(rest).filter(([k]) => !/^(t|g|m|b|sh|hl)_/.test(k)));
  // 收藏抽屉读首页同一份轻量索引（只在打开抽屉时读）
  return { ...common, prefix: PREFIX[l], home: PREFIX[l] || '/', ...(TAGGED(l) ? { sv_src: `/_d/catalog/${l}`, sv_max: String(SAVED_MAX) } : {}) };
};

// 正文里有 Markdown 表格
const hasTable = (body: string) => /^\|(\s*:?-+:?\s*\|)+\s*$/m.test(body);
const PAGE_SIZE = 48;
// 收藏和最近打开各自的上限（theme/script.js 读页头抽屉模板上的 data-max）
const SAVED_MAX = 50;
const pageLabel = (l: Lang, n: number) => ui[l].page_number.replace('{n}', String(n));
function pagination(path: string, l: Lang, current: number, count: number) {
  const url = (n: number) => n === 1 ? path : `${path === '/' ? '' : path}/page/${n}`;
  const t = ui[l];
  return {
    label: t.pagination,
    previous: current > 1 ? { href: url(current - 1), text: t.previous, label: t.previous_label ?? t.previous } : undefined,
    pages: Array.from({ length: count }, (_, i) => ({
      href: url(i + 1), number: i + 1, label: pageLabel(l, i + 1), current: i + 1 === current,
    })),
    next: current < count ? { href: url(current + 1), text: t.next, label: t.next_label ?? t.next } : undefined,
  };
}

// 手写页面：gen/src/<lang>/<path>.md（目录页的标题、描述、H1、导语、正文、FAQ 也写在这里，卡片由这里补）
const srcDir = join(here, 'src');
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const LIST: Record<string, (l: Lang) => Entry[]> = {
  // 首页（事项 351）：已放开收录的详情页排最前（按分数），接着是没放开但能站内玩的（第 1 页放不下的顺延到第 2 页最前）；其余按分数。
  // 中文首页保持原来的顺序
  '': (l) => {
    const tier = (e: Entry) => (released.has(e.id) ? 0 : l !== 'zh' && e.r.detail && frameOf(e) ? 1 : 2);
    return [...entries].sort((a, b) => tier(a) - tier(b) || byScore(a, b));
  },
  // 专题页：pin.vibe 的头牌排最前，后面接按分数精选的 12 款已放开收录、玩过并打分的（头牌不占这 12 个位置，原有的不被挤掉）
  '/vibe-coded-games': () => {
    const pool = entries.filter((e) => released.has(e.id) && e.played);
    const pins = pool.filter((e) => e.r.pin?.vibe !== undefined).sort(pinnedFirst('vibe'));
    return [...pins, ...pool.filter((e) => e.r.pin?.vibe === undefined).sort(byScore).slice(0, 12)];
  },
  // 模型页：短评 pin 写了这一页的按名次排在最前（头牌），其余照常按分数。有专区的页，置顶的放在专区里（sectionOf），列表不再重复
  ...Object.fromEntries(MODELS.map((m) => [m.path, () => entries.filter((e) => groupOf(e.r, m.group) && !(m.section && e.r.pin?.[m.group] !== undefined)).sort((a, b) => pinnedFirst(m.group)(a, b) || byScore(a, b))])),
  // 新收录（事项 392）：按收录日期。第 1 页先给 gen/new-keep.json 名单里的已放开详情页留位，其余位置按日期补满，页内仍按日期排——
  // 加新卡时被挤到第 2 页的只会是名单外的
  '/new': () => {
    const all = [...entries].sort(byNew);
    const kept = all.filter((e) => released.has(e.id) && newKeep.has(e.id)).slice(0, PAGE_SIZE);
    const first = new Set([...kept, ...all.filter((e) => !kept.includes(e)).slice(0, PAGE_SIZE - kept.length)]);
    return [...all.filter((e) => first.has(e)), ...all.filter((e) => !first.has(e))];
  },
  // 推荐（事项 364）：3.6 分以上的试玩游戏取 20 张。先保留 gen/best-keep.json 名单里仍够格（试玩过、3.6 分以上）的已放开详情页，
  // 再按分数补足 20 张（同分时已放开的排前），最后按同一顺序排——分数更高的新卡进来，也不会挤掉原来榜上的已放开页
  '/best': () => {
    const order = (a: Entry, b: Entry) => (+b.score || 0) - (+a.score || 0) || Number(released.has(b.id)) - Number(released.has(a.id)) || byScore(a, b);
    const pool = entries.filter((e) => e.played && +e.score >= 3.6).sort(order);
    const kept = pool.filter((e) => released.has(e.id) && bestKeep.has(e.id)).slice(0, 20);
    return [...kept, ...pool.filter((e) => !kept.includes(e)).slice(0, 20 - kept.length)].sort(order);
  },

};
// 专区里的外链卡（gen/section-cards.json）：没有作者署名、模型只有第三方报道的作品，不算收录，只在专区放一张卡，写明模型据外部报道并附来源
interface SectionCard { id: string; section: string; rank: number; title: string; maker: string; url: string; model: string; source: { name: string; url: string }; checked: string; cover: string; blurb: Record<Lang, string> }
const sectionCards = (JSON.parse(readFileSync(join(here, 'section-cards.json'), 'utf8')) as { cards: SectionCard[] }).cards;
for (const c of sectionCards) {
  const where = `gen/section-cards.json 的 ${c.id}`;
  const m = MODELS.find((x) => x.group === c.section);
  if (!m?.section || !hasModel(c.model, m.section.model)) throw new Error(`${where}：section 要是有专区的模型页，model 要写专区的模型（${m?.section?.model ?? '这一页没有专区'}）`);
  if (!/^https:\/\/\S+$/.test(c.url) || !/^https:\/\/\S+$/.test(c.source?.url ?? '') || !c.source.name || !c.checked) throw new Error(`${where}：要写 https 的 url、模型出处 source（name、https 的 url）和打开实测 checked`);
  if (plays.has(c.id)) throw new Error(`${where}：收录表里已有这一款，从这里删掉，专区改用短评 pin.${c.section}`);
  const same = [...sectionCards.filter((x) => x !== c && x.section === c.section && x.rank === c.rank), ...entries.filter((e) => e.r.pin?.[c.section] === c.rank)];
  if (same.length) throw new Error(`${where}：名次 ${c.rank} 和 ${same[0]!.id} 重复`);
}
const sectionCard = (c: SectionCard, l: Lang) => {
  const place = new URL(c.url).hostname.replace(/^www\./, ''), host = sub(ui[l].on_site, '{p}', place);
  return {
    title: c.title, author: c.maker, model: c.model, basis: ui[l].hl_reported, cover: c.cover, alt: sub(ui[l].cover_alt, '{t}', c.title), href: c.url, external: true, noreferrer: true, ext: host, place, blurb: c.blurb[l],
    source: c.source.url, source_text: sub(ui[l].hl_source!, '{p}', c.source.name), ...(TAGGED(l) ? { tags: { on: false, play: ui[l].tag_off } } : {}),
  };
};
// 模型页列表上方的专区：置顶到这一页的游戏和专区外链卡按名次排在一起；都没有就不出专区
function sectionOf(path: string, l: Lang) {
  const m = MODELS.find((x) => x.path === path);
  if (!m?.section) return undefined;
  const top = [
    ...entries.filter((e) => e.r.pin?.[m.group] !== undefined).map((e) => ({ rank: e.r.pin![m.group]!, card: card(e, l) as object })),
    ...sectionCards.filter((c) => c.section === m.group).map((c) => ({ rank: c.rank, card: sectionCard(c, l) as object })),
  ].sort((a, b) => a.rank - b.rank);
  return top.length ? { title: ui[l][m.section.title], cards: top.map((x) => x.card) } : undefined;
}
const RANKS = ['1ST', '2ND', '3RD', '4TH', '5TH'];
const TAB: Record<string, string> = { '': 'all', ...Object.fromEntries(MODELS.map((m) => [m.path, m.group])), '/new': 'new', '/best': 'best', '/vibe-coded-games': 'vibe' };
for (const l of LANGS) {
  for (const f of walk(join(srcDir, l))) {
    const rel = pagePath(relative(join(srcDir, l), f));
    const local = rel === '/' ? '' : rel;
    const path = `${PREFIX[l]}${local}` || '/';
    const source = readFileSync(f, 'utf8');
    const hole = /«待补[^»]*»/.exec(source);
    if (hole) throw new Error(`gen/src/${l}/${relative(join(srcDir, l), f)} 还有占位 ${hole[0]}：等核实资料补齐再生成`);
    const { meta, body } = parsePage(source);
    const content = { ...((meta.content as Record<string, unknown>) ?? {}), ui: uiFor(l) } as Record<string, unknown>;
    const list = LIST[local]?.(l);
    let countText = '';
    if (list) {
      content.tab = TAB[local];
      const section = sectionOf(local, l);
      if (section) content.section = section;
      const cards = eventCards(local, l);
      if (cards.length) content.events = cards;
      if (local === '') {
        // 首页招牌、消息条、记分牌：数量、随机玩、最新收录、只排玩过并打分的前五名（手机上只显示前三）
        const inside = entries.filter((e) => e.r.detail).map((e) => href(e, l));
        countText = ui[l].count_games.replace('{n}', String(entries.length));
        content.sign = { count: ui[l].sign_note ? `${countText}・${ui[l].sign_note}` : countText, random: inside.join(' '), random_first: inside[0] ?? `${PREFIX[l]}/best` };
        const top = entries.filter((e) => e.played).sort(byScore);
        content.ticker = [
          ...[...entries].sort(byNew).slice(0, 2).map((e) => ({ label: ui[l].tick_new, title: e.p.title })),
          ...top.slice(0, 1).map((e) => ({ label: ui[l].tick_top, title: e.p.title })),
        ];
        content.board = top.slice(0, 5).map((e, i) => {
          const model = modelText(e.r.model ?? e.p.model, l);
          return { rank: RANKS[i], title: e.p.title, model, model_px: /^[\x20-\x7e]+$/.test(model), score: e.score, href: href(e, l), external: !e.r.detail };
        });
        content.board_all = `${PREFIX[l]}/best`;
        const models = MODELS.map((m) => ({ name: m.name, count: entries.filter((e) => groupOf(e.r, m.group)).length, href: `${PREFIX[l]}${m.path}` })).filter((m) => m.count > 0);
        // 英文、日文首页：搜索和筛选工具条取代「按模型找」（专题链接放进工具条）；中文首页照旧
        if (TAGGED(l)) content.tools = toolsOf(l, models);
        else if (models.length >= 2) content.models = models;
      }
    }
    // 普通页和法务页的 H1 读 content.h1（不能用带站名后缀的 title）
    if (!list && !content.h1) throw new Error(`${path} 缺 content.h1：页面大标题不能用带「- Neko Arcade」后缀的 title`);
    if (String(content.h1 ?? '').includes('Neko Arcade')) throw new Error(`${path} 的 H1 带了站名`);
    if (local.startsWith('/events/')) {
      if (!events.some((e) => e.id === eventIdOf(path))) throw new Error(`gen/src 里有 ${path}，catalog/events.json 却没登记：加一条（没有主人批准就不写 approved，页面不收录）`);
      delete (meta as Record<string, unknown>).finished; // 只给生成脚本看，不写进页面
      if (hasTable(body)) content.has_table = true;
    }
    if (local === '/submit') {
      content.badge = badgeOf(l, PREFIX[l] || '/');
      content.genres = GENRES.map((g) => ({ v: g, label: ui[l][`g_${g}`] }));
    }
    if (local === '/vibe-coded-games') content.all_link = { href: PREFIX[l] || '/', text: ui[l].more_all };
    if (!list || local === '/best' || list.length <= PAGE_SIZE) {
      if (list) content.cards = list.map((e) => card(e, l));
      write(path, { ...meta, content }, body);
      continue;
    }
    const count = Math.ceil(list.length / PAGE_SIZE);
    for (let n = 1; n <= count; n++) {
      const nav = pagination(path, l, n, count);
      const suffix = n === 1 ? '' : ` – ${pageLabel(l, n)}`;
      const title = String(meta.title).replace(/ [|-] Neko Arcade$/, `${suffix}$&`);
      const cards = list.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE).map((e) => card(e, l));
      // 首页的翻页只换卡片：第一页的正文、常见问题和招牌补充语不带过去，招牌数量行用原来的写法（事项 156 审查）。
      // 专区（content.section）和活动入口卡（content.events）只在第一页。其他列表的翻页照旧带正文和常见问题；第一页正文改过、翻页要保持原文的，原文放在 gen/paged/<语言>/<路径>.md
      const { section, events: eventCard, ...later } = content;
      const { faq, sign, ...rest } = later as { faq?: unknown; sign?: Record<string, unknown> } & Record<string, unknown>;
      const paged = n === 1 ? content : local !== '' ? later : { ...rest, ...(sign ? { sign: { ...sign, count: countText } } : {}) };
      const pagedBody = n === 1 ? body : local === '' ? '' : existsSync(join(here, 'paged', l, `${local}.md`)) ? readFileSync(join(here, 'paged', l, `${local}.md`), 'utf8') : body;
      write(nav.pages[n - 1].href, {
        ...meta, title, description: `${meta.description}${suffix}`,
        content: { ...paged, cards, pagination: nav },
      }, pagedBody);
    }
  }
  // 详情页
  for (const e of entries) {
    const d = e.r.detail;
    if (!d) continue;
    // 正文里的网址只能是收录表里这一款记下的（原页面、作者页、评论来源、简介出处、模型依据），防止手写错链接
    const known = new Set([e.p.url, e.p.author_url, e.p.intro_url ?? '', e.p.source_url ?? '', ...(e.p.related_urls ?? []), ...(e.p.community?.sources ?? []), ...(e.p.model_evidence.match(/https?:\/\/[^\s)）]+/g) ?? [])]);
    for (const u of d.body[l].match(/https?:\/\/[^\s)\"<]+/g) ?? []) if (!known.has(u)) throw new Error(`${e.id} 的 ${l} 正文里有收录表里没有的网址 ${u}：评论区链接写 COMMENTS_URL 交给 write_reviews.py 填`);
    if (e.p.needs_webgpu && (!/^https:\/\//.test(e.p.needs_webgpu_source ?? '') || !(e.p.needs_webgpu_quote ?? '').includes('WebGPU'))) throw new Error(`${e.id} 写了 needs_webgpu，但没记出处：在收录表补 needs_webgpu_source（https 网址）和 needs_webgpu_quote（写明 WebGPU 的原文）`);
    if (e.p.purchases && !ui[l][`paid_${e.p.purchases}`]) throw new Error(`${e.id} 的 purchases 写了 ${e.p.purchases}：现在只有 cosmetic（可选外观内购），要加别的先在 ui.json 三语补 paid_${e.p.purchases}`);
    const others = entries.filter((x) => x.id !== e.id).sort(byScore).slice(0, 6);
    // 面包屑中间一级和「更多游戏」底部链接：归在模型分类的指向分类页，不归类的只在侧栏底部链回首页
    const model = MODELS.find((m) => groupOf(e.r, m.group));
    const frame = frameOf(e);
    const content = {
      ui: uiFor(l), tab: '', h1: d.h1[l], lead: d.lead[l],
      ...(d.h1_keep ? h1Parts(e.id, d.h1[l], d.h1_keep[l]) : {}),
      ...(d.prose_class ? { prose_class: d.prose_class } : {}),
      ...(d.single_play_link ? { single_play_link: true } : {}),
      ...(d.noreferrer ? { noreferrer: true } : {}),
      ...(d.noreferrer_all ? { noreferrer_all: true } : {}),
      // 正文里有表格的详情页才内联表格样式（不进全站共享的 style.css）
      ...(hasTable(d.body[l]) ? { has_table: true } : {}),
      // 正文里有整组按键（<span class="kg">，如转向的 A D、← →）的才内联按键分组样式：整组不拆行，窄屏去掉斜线
      ...(/class="kg"/.test(d.body[l]) ? { key_groups: true } : {}),
      // 日文正文用严格禁则，小假名不落在行首（2027-01-01 起收录的新页面；旧页面输出不改）
      ...(l === 'ja' && e.r.added >= '2027-01-01' ? { strict_ja: true } : {}),
      ...(model ? { crumb: { href: `${PREFIX[l]}${model.path}`, text: ui[l][`crumb_${model.group}`] } } : {}),
      related_more: model ? { href: `${PREFIX[l]}${model.path}`, text: ui[l][`more_${model.group}`] } : { href: PREFIX[l] || '/', text: ui[l].more_all },
      cover_alt: coverAlt(e, l),
      // 详情页封面的真实宽高（站内玩和外链页都用）：covers.json 记了 w、h 的才传（旧条目照旧输出 630×500；12-24 起收录的必须记，test/covers.test.ts 管着）
      ...(covers[e.id]?.w && covers[e.id]?.h ? { cover_w: covers[e.id]!.w, cover_h: covers[e.id]!.h } : {}),
      play_label: playLabel(e.p, l),
      embed_note: d.note?.[l] ?? sub(sub(frame ? ui[l].owner_embed_note : ui[l].link_note, '{a}', e.p.author), '{p}', platformName(e.p, l)),
      // 收录表 needs_webgpu=true 的才有：要支持 WebGPU 的浏览器（出处记在 needs_webgpu_source / needs_webgpu_quote）
      ...(e.p.needs_webgpu ? { tip: ui[l].webgpu_tip } : {}),
      // 收录表登记了 purchases 的才有：导语下面、封面上面单独一行
      ...(e.p.purchases ? { paid: ui[l][`paid_${e.p.purchases}`] } : {}),
      takedown: `${PREFIX[l]}/contact`,
      // 作者自取徽章：只给已放开收录的英日详情页，回链这一页的规范网址
      ...(TAGGED(l) && released.has(e.id) ? { badge: badgeOf(l, `${PREFIX[l]}/games/${e.id}`) } : {}),
      g: {
        id: e.id, no: e.no, title: e.p.title, author: e.p.author, author_url: e.p.author_url, url: e.p.url, platform: platformName(e.p, l),
        model: modelText(e.r.model ?? e.p.model, l), model_src: sourceOf(e.p),
        mobile_text: d.computer_only ? ui[l].mobile_computer_only : e.played ? ui[l][`mobile_${e.p.mobile ?? 'no'}`] : '', played: e.played ? (e.p.played_at ?? '').slice(0, 10) : ui[l].not_played_yet,
        is_played: e.played, score: e.score, scores: e.p.scores,
        // 详情页记分牌：四项各一条五格分段条
        parts: e.p.scores ? ([['s_fun', e.p.scores.fun], ['s_polish', e.p.scores.polish], ['s_mobile', e.p.scores.mobile], ['s_ai', e.p.scores.ai_use]] as const).map(([k, v]) => ({ label: ui[l][k], value: v, segs: [1, 2, 3, 4, 5].map((j) => (j <= v ? 'f' : '')) })) : [], cover: coverOf(e.id),
        // 封面比例和容器差得多时，covers.json 写 fit: cover 铺满，不留黑边
        ...(covers[e.id]?.fit === 'cover' ? { cover_fill: true } : {}),
        community: e.p.community?.rating ? ui[l].community_rating.replace('{r}', String(e.p.community.rating)).replace('{n}', String(e.p.community.rating_count)).replace('{p}', () => platformName(e.p, l)) : '',
        community_src: e.p.community?.sources?.[0] ?? '',
        // 收录表写了源码仓库的才有（作者公开源码，如 MIT）
        ...(e.p.source_url ? { source_url: e.p.source_url, source_text: e.p.license === NO_LICENSE ? ui[l].source_nolicense : sub(ui[l].source_code, '{l}', e.p.license!) } : {}),
      },
      related: others.map((x) => ({ no: x.no, title: x.p.title, model: modelText(x.r.model ?? x.p.model, l), score: x.score || ui[l].basis_collected_short, cover: cardCoverOf(x.id), alt: coverAlt(x, l), href: href(x, l), external: !x.r.detail, ...(TAGGED(l) && !x.r.detail ? { go: x.id } : {}) })),
      // 收藏和分享（英日）：中文详情页保持原来的点赞 + 分享
      ...(TAGGED(l) ? { share: shareOf(e, l) } : {}),
    };
    if (d.computer_only && e.p.mobile !== 'no') throw new Error(`${e.id} 写了 computer_only，收录表 mobile 却是 ${e.p.mobile}：手机上完全不能玩才写 computer_only，两处要一致`);
    if ('iframe' in d) throw new Error(`${e.id} 的详情页手写了 iframe：站内玩只按收录表（embed=yes）生成`);
    const meta: Record<string, unknown> = { title: d.title[l], description: d.description[l], kind: frame ? 'game' : 'page', status: 'ready', template: frame ? 'game.html' : 'detail.html', content };
    if (frame) meta.game_id = gameIds[e.id] ?? '';
    write(`${PREFIX[l]}/games/${e.id}`, meta, d.body[l]);
  }
}

// 首页搜索和筛选的轻量索引（事项 351）：data/catalog/<语言>.json，发布后由 gefeisites-sites 的 push-data.ts 推到引擎公共存储（没有草稿，推上去正式站立刻生效），访客第一次用搜索或筛选时才读（地址由引擎给，写在首页源码里）。
// 顺序就是首页默认顺序；卡片字段和模板 partials/card.html 一一对应（theme/script.js 照这个画卡片）
const dataDir = join(site, 'data', 'catalog');
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });
for (const l of LANGS.filter(TAGGED)) {
  const rows = LIST['']!(l).map((e) => {
    const c = card(e, l);
    return {
      id: e.id, no: c.no, t: c.title, a: c.author, m: c.model, s: c.score, bs: c.basis, c: c.cover, ...(c.cover_pos ? { cp: c.cover_pos } : {}), ...(c.cover_w ? { cw: c.cover_w, ch: c.cover_h } : {}),
      h: c.href, ...(c.external ? { x: 1, ext: c.ext } : {}), b: c.blurb, ...(c.source ? { src: c.source, srt: c.source_text } : {}),
      ...(c.tags?.on ? { on: 1 } : {}), ...(e.r.detail ? { dt: 1 } : {}), ...(c.tags?.phone ? { ph: 1 } : {}),
      g: e.p.genres, mg: FILTER_MODELS.filter((m) => m.test(e)).map((m) => m.v), d: e.r.added, pp: e.pop, ...(e.played ? { pl: 1 } : {}),
    };
  });
  writeFileSync(join(dataDir, `${l}.json`), `{"value":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
}

// 首页工具条的文字和选项（只在英文、日文首页）
// 专题链接：桌面一行里只显示短名（Claude →），筛选面板和读屏用全名（Claude games →）
function topicText(short: string, full: string) {
  if (!full.startsWith(short)) throw new Error(`gen/ui.json 的专题全名「${full}」要以短名「${short}」开头`);
  return { short, rest: full.slice(short.length) };
}
function toolsOf(l: Lang, models: { name: string; href: string }[]) {
  const t = ui[l];
  const pick = (k: string) => t[`t_${k}`]!;
  return {
    ...Object.fromEntries(['search', 'search_label', 'clear', 'done', 'here', 'phone', 'filters', 'close', 'model', 'all_models', 'genre', 'all_genres', 'sort', 'default', 'top', 'new', 'show', 'reset', 'count', 'count_one', 'more', 'fail', 'retry', 'none', 'clear_all', 'loading'].map((k) => [k, pick(k)])),
    tag_on: t.tag_on, tag_off: t.tag_off, tag_off_sr: t.tag_off_sr, tag_phone: t.tag_phone, score_title: t.score_title,
    src: l === 'ja' ? '/_d/catalog/ja' : '/_d/catalog/en',
    models: FILTER_MODELS.map((m) => ({ v: m.v, label: t[`m_${m.v}`] })),
    genres: GENRES.map((g) => ({ v: g, label: t[`g_${g}`] })),
    // 专题真链接（随页面输出，不靠索引）：只放已上线的模型页
    topics: MODELS.filter((m) => models.some((x) => x.href === `${PREFIX[l]}${m.path}`)).map((m) => ({ href: `${PREFIX[l]}${m.path}`, ...topicText(t[`tab_${m.group}_short`], t[`crumb_${m.group}`]) })),
  };
}

// 详情页分享（事项 351 第 1B 批）：X 用引擎的 data-gf-share="x"；LINE 只在日文页，手写官方分享链接；复制链接主题自己做。
// 文案带本站分数，没评分的写游戏名和模型；规范链接只放一次（放在 url 参数里，文案里不再带）
function shareOf(e: Entry, l: Lang) {
  const t = ui[l];
  const url = `https://nekoarcade.com${PREFIX[l]}/games/${e.id}`;
  const text = sub(sub(sub(e.score ? t.sh_scored! : t.sh_unscored!, '{t}', e.p.title), '{s}', e.score), '{m}', modelText(e.r.model ?? e.p.model, l));
  return {
    url, text, x: t.sh_x, copy: t.sh_copy, copied: t.sh_copied, copy_fail: t.sh_copy_fail, link: t.sh_link,
    // LINE 官方分享链接：https://social-plugins.line.me/lineit/share?url=…&text=…
    // 出处 https://developers.line.biz/en/docs/line-social-plugins/install-guide/using-line-share-buttons/（官方给的「用自己的图标做分享按钮」的链接写法，2026-12-18 核对）。
    // 不用 line.me/R/share：官方写明 LINE 的网址方案只支持手机版，电脑上打不开
    ...(l === 'ja' ? { line: t.sh_line, line_href: `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}` } : {}),
  };
}

// 掲載徽章：自托管 SVG（gen/badges/，asset_put 传成站点素材，地址记在 badges.json），回链 target（规范网址的路径）
function badgeOf(l: Lang, target: string) {
  const t = ui[l];
  const img = badgeImg[l as 'en' | 'ja'];
  const url = `https://nekoarcade.com${target === '/' ? '/' : target}`;
  // 复制用的代码原样写进 <textarea>（模板用 {{{ }}} 不再转义）：引擎「抹掉特征」会把网页里的 /_a/ 换成本站的新名字，
  // 作者贴到外站的地址要一直用素材的原地址，所以 /_a/ 的下划线写成字符引用，浏览器显示和复制出来的仍是 /_a/
  const raw = (code: string) => code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\/_a\//g, '/&#95;a/');
  const html = `<a href="${url}"><img src="https://nekoarcade.com${img}" alt="${t.b_alt}" width="240" height="44"></a>`;
  const md = `[![${t.b_alt}](https://nekoarcade.com${img})](${url})`;
  return {
    html_raw: raw(html), md_raw: raw(md),
    img, alt: t.b_alt, summary: t.b_summary, note: t.b_note, copy_html: t.b_html, copy_md: t.b_md, copied: t.b_copied, copy_fail: t.b_copy_fail, light: t.b_light, dark: t.b_dark, target: url,
  };
}

const games = entries.filter((e) => e.r.detail && frameOf(e)).map((e) => ({ ...(gameIds[e.id] ? { id: gameIds[e.id] } : {}), title: e.p.title, iframe_url: frameOf(e), cover_url: coverOf(e.id), source: `${e.p.author} (${platformName(e.p, 'en')})` }));
if (games.length) { mkdirSync(dirname(gamesFile), { recursive: true }); writeFileSync(gamesFile, `${JSON.stringify(games, null, 2)}\n`); }
else rmSync(gamesFile, { force: true });
console.log(`站内玩 ${games.length} 款；`);
const noId = games.filter((g) => !g.id).length;
if (noId) console.log(`有 ${noId} 款站内玩的游戏引擎还没给 id：先在 gefeisites-sites 推一次（引擎建游戏、把 id 写回 games.json），再 npm run build、再推一次，游戏页才会绑上游戏`);
console.log(`卡片 ${entries.length} 张，详情页 ${entries.filter((e) => e.r.detail).length} 个 × 3 种语言`);
for (const path of Object.keys(pinned)) if (!pinsUsed.has(path)) throw new Error(`gen/pinned-dates.json 里的 ${path} 没有生成：页面没了就删掉这一条`);
for (const id of released) if (!entries.some((e) => e.id === id && e.r.detail)) throw new Error(`index-batches.json 里的 ${id} 没有详情页`);
