// 生成 nekoarcade.com 的页面：node sites/nekoarcade.com/gen/build.ts
// 输入：catalog/catalog-*.jsonl（收录表）、gen/reviews/<id>.json（卡片概括和详情页文字，只有写了的才上卡片）、
//       gen/ui.json（三语界面文字）、gen/src/**/*.md（手写页面，不含 content.ui）。
// 输出：pages/**/*.md（每页带上这种语言的 content.ui；目录页带卡片；详情页带游戏信息），games/games.json（站内玩的游戏）。
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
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
  played?: boolean; needs_webgpu?: boolean; needs_webgpu_source?: string; needs_webgpu_quote?: string; intro_url?: string; source_url?: string; license?: string; frame_loads?: string; frame_loads_evidence?: string; embed_basis?: string;
  community?: { rating: number | null; rating_count: number; comments_count?: number; sources?: string[] } | null;
}
interface Review {
  added: string; // 收录日期 YYYY-MM-DD
  model?: string; // 展示用的模型写法（不写用试玩记录里的）
  group?: string[]; // 归到哪些模型页：MODELS 里的 group（claude、astra）
  pin?: Record<string, number>; // 在哪些模型页置顶、排第几（{ astra: 1 } = Astra 页第 1 张），只能是 group 里有的，同一页的名次不能重复
  blurb: Record<Lang, string>;
  detail?: {
    cover?: string; h1: Record<Lang, string>;
    h1_keep?: Record<Lang, string[]>; // H1 里不许断行的几段（如 GPT-6.3 Astra、3D都市破壊），每段整体换行
    prose_class?: string; // 正文加的样式类（keys：行内代码显示成键盘按键）
    note?: Record<Lang, string>; // 换掉封面下的通用外链说明
    single_play_link?: boolean; // 封面按钮已经够用：作者框里不再重复「去某某玩」
    noreferrer?: boolean; // 去原页玩的链接加 rel="noopener noreferrer"（不把本站地址带给对方）
    title: Record<Lang, string>; description: Record<Lang, string>; lead: Record<Lang, string>; body: Record<Lang, string>;
  };
  cover?: string; // 卡片图（素材地址），不写用作者封面
}

const plays = new Map<string, Play>();
for (const f of ['catalog-en.jsonl', 'catalog-ja.jsonl']) {
  const p = join(root, 'catalog', f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) if (line.trim()) { const g = JSON.parse(line) as Play; plays.set(g.id, g); }
}
// 每款一份：gen/reviews/<id>.json（卡片概括、收录日期、详情页文字）
const reviews = Object.fromEntries(readdirSync(join(here, 'reviews')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(here, 'reviews', f), 'utf8'))])) as Record<string, Review>;
const ui = JSON.parse(readFileSync(join(here, 'ui.json'), 'utf8')) as Record<Lang, Record<string, string>>;
const covers = (existsSync(join(here, 'covers.json')) ? JSON.parse(readFileSync(join(here, 'covers.json'), 'utf8')) : {}) as Record<string, { src: string; pos?: string; fit?: string; card?: string }>;
// 卡片和详情页用的封面：本站存好的那份优先（gen/covers.ts），没有就空着走占位，不盗链
const coverOf = (id: string) => covers[id]?.src ?? '';
// 卡片图：covers.json 的 card（本站素材，左上留给机台号和分数）优先，没有就用封面
const cardCoverOf = (id: string) => covers[id]?.card ?? coverOf(id);

const overall = (s: NonNullable<Play['scores']>) => ((s.fun * 2 + s.polish + s.mobile + s.ai_use) / 5).toFixed(1);
const platformName = (p: Play) => (p.platform === '其他' || p.platform === '作者自建站' ? new URL(p.url).hostname.replace(/^www\./, '') : p.platform);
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
  { group: 'claude', path: '/claude-games', name: 'Claude' },
  { group: 'astra', path: '/gpt-6-3-astra-games', name: 'GPT-6.3 Astra' },
];
const groupOf = (r: Review, group: string) => r.group?.includes(group) ?? false;

// score：只有试玩过（played: true）的才有编辑分，没试玩的是空字符串
interface Entry { id: string; p: Play; r: Review; score: string; no: string; played: boolean; pop: number }
const entries: Entry[] = [];
for (const [id, r] of Object.entries(reviews)) {
  const p = plays.get(id);
  if (!p) throw new Error(`reviews.json 里的 ${id} 在试玩记录里找不到`);
  for (const g of r.group ?? []) if (!MODELS.some((m) => m.group === g)) throw new Error(`${id} 的 group 写了 ${g}，只能是 ${MODELS.map((m) => m.group).join('、')}`);
  for (const [g, n] of Object.entries(r.pin ?? {})) {
    if (!r.group?.includes(g)) throw new Error(`${id} 的 pin 写了 ${g}，但 group 里没有：只能在自己归属的模型页置顶`);
    if (!Number.isInteger(n) || n < 1) throw new Error(`${id} 的 pin.${g} 写了 ${n}：写从 1 开始的名次（1 = 第一张）`);
  }
  // 有源码仓库的：只收 https 地址，并写明许可证
  if (p.source_url !== undefined && (!/^https:\/\/\S+$/.test(p.source_url) || !p.license)) throw new Error(`${id} 写了 source_url，但不是 https 地址或没写 license：两项一起在收录表补齐`);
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
  const played = p.played === true && !!p.scores;
  if (!played && p.scores) throw new Error(`${id} 没标已试玩却有编辑分`);
  entries.push({ id, p, r, score: played ? overall(p.scores!) : '', no: '', played, pop: p.community?.rating_count ?? 0 });
}
// 同一个模型页的置顶名次不能重复
for (const m of MODELS) {
  const taken = new Map<number, string>();
  for (const e of entries) {
    const n = e.r.pin?.[m.group];
    if (n === undefined) continue;
    if (taken.has(n)) throw new Error(`${taken.get(n)} 和 ${e.id} 都写了 pin.${m.group} = ${n}：同一页的置顶名次不能重复`);
    taken.set(n, e.id);
  }
}
// 机台号：按收录日期、再按 id，固定下来
entries.sort((a, b) => a.r.added.localeCompare(b.r.added) || a.id.localeCompare(b.id)).forEach((e, i) => (e.no = String(i + 1).padStart(2, '0')));

// 没试玩、又没有任何玩家评论或评分的，只能说「来自作者原帖」，不能写「作者和玩家」
const hasPlayerVoice = (p: Entry['p']) => (p.community?.comments_count ?? 0) > 0 || (p.community?.rating_count ?? 0) > 0;
const href = (e: Entry, l: Lang) => (e.r.detail ? `${PREFIX[l]}/games/${e.id}` : e.p.url);
const card = (e: Entry, l: Lang) => ({
  no: e.no, title: e.p.title, author: e.p.author, model: modelText(e.r.model ?? e.p.model, l), score: e.score, basis: e.played ? ui[l].basis_played : hasPlayerVoice(e.p) ? ui[l].basis_collected : ui[l].basis_author,
  cover: cardCoverOf(e.id), ...(covers[e.id]?.pos ? { cover_pos: covers[e.id]!.pos } : {}), href: href(e, l), external: !e.r.detail, platform: platformName(e.p), ext: ui[l].on_site.replace('{p}', platformName(e.p)), blurb: e.r.blurb[l],
  // 没试玩的 Astra 游戏：卡片上标出信息来源（作者原帖）
  ...(!e.played && groupOf(e.r, 'astra') ? { source: sourceOf(e.p), source_text: ui[l].source_post } : {}),
});
// 试玩过的按编辑分排在前；没试玩的排在后面，按社区评分人数
const byScore = (a: Entry, b: Entry) => Number(b.played) - Number(a.played) || (+b.score || 0) - (+a.score || 0) || b.pop - a.pop || a.no.localeCompare(b.no);
const byNew = (a: Entry, b: Entry) => b.r.added.localeCompare(a.r.added) || b.no.localeCompare(a.no);

// 站内玩：只有收录表 embed=yes 的（作者原话 / 嵌入代码 / 平台条文，或主人逐款同意，test/catalog-embed.test.ts 管着依据），
// 框架地址用收录表里实测能加载的那个地址，不手写
const frameOf = (e: Entry) => (e.p.embed === 'yes' ? (/https:\/\/itch\.io\/embed-upload\/\d+/.exec(e.p.frame_loads_evidence ?? '') ?? [''])[0] : '');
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
// 每页都明确写 noindex（true / false）：引擎 page_upsert 省略的字段保留旧值，不写就改不回来。
const batches = (JSON.parse(readFileSync(join(root, 'catalog', 'index-batches.json'), 'utf8')) as { batches: { date: string; ids: string[] }[] }).batches;
const released = new Set(batches.flatMap((b) => b.ids));
// 放开收录那天就是这页的内容更新日期（站点地图 lastmod），增长官按放开日统计收录周期（saas总管 12-07）。中文版不收录，不改。
const releasedOn = new Map(batches.flatMap((b) => b.ids.map((id) => [id, b.date] as const)));
const releaseDateOf = (path: string) => (path.startsWith('/zh/') ? undefined : releasedOn.get(/\/games\/([^/]+)$/.exec(path)?.[1] ?? ''));
// 页码页用引擎的 noindex：链接可跟随，不进站点地图和 IndexNow。默认规范链接就是当前页。
const noindexOf = (path: string) => path === '/zh' || path.startsWith('/zh/') || /\/page\/\d+$/.test(path) ||
  (/\/games\/([^/]+)$/.test(path) && !released.has(/\/games\/([^/]+)$/.exec(path)![1]!));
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
  // 翻页文案只写进有分页的列表，来源链接文字只写进对应的卡片，WebGPU 提示只写进需要它的详情页。
  // 招牌补充语（日文「ダウンロード不要」）只写进首页第一页的招牌，面包屑和侧栏分类链接按游戏单独写进 content。
  const { pagination, page_number, previous, next, previous_label, next_label, source_post, webgpu_tip, source_code, sign_note, crumb_claude, crumb_astra, more_claude, more_astra, more_all, ...common } = ui[l];
  return { ...common, prefix: PREFIX[l], home: PREFIX[l] || '/' };
};

const PAGE_SIZE = 48;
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
  '': () => [...entries].sort((a, b) => Number(released.has(b.id)) - Number(released.has(a.id)) || byScore(a, b)),
  // 模型页：短评 pin 写了这一页的按名次排在最前（头牌），其余照常按分数
  ...Object.fromEntries(MODELS.map((m) => {
    const rank = (e: Entry) => e.r.pin?.[m.group] ?? Infinity;
    return [m.path, () => entries.filter((e) => groupOf(e.r, m.group)).sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1) || byScore(a, b))];
  })),
  '/new': () => [...entries].sort(byNew),
  '/best': () => entries.filter((e) => e.played && +e.score >= 3.6).sort(byScore).slice(0, 20),
};
const RANKS = ['1ST', '2ND', '3RD', '4TH', '5TH'];
const TAB: Record<string, string> = { '': 'all', ...Object.fromEntries(MODELS.map((m) => [m.path, m.group])), '/new': 'new', '/best': 'best' };
for (const l of LANGS) {
  for (const f of walk(join(srcDir, l))) {
    const rel = pagePath(relative(join(srcDir, l), f));
    const local = rel === '/' ? '' : rel;
    const path = `${PREFIX[l]}${local}` || '/';
    const { meta, body } = parsePage(readFileSync(f, 'utf8'));
    const content = { ...((meta.content as Record<string, unknown>) ?? {}), ui: uiFor(l) } as Record<string, unknown>;
    const list = LIST[local]?.(l);
    let countText = '';
    if (list) {
      content.tab = TAB[local];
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
        if (models.length >= 2) content.models = models;
      }
    }
    // 普通页和法务页的 H1 读 content.h1（不能用带站名后缀的 title）
    if (!list && !content.h1) throw new Error(`${path} 缺 content.h1：页面大标题不能用带「- Neko Arcade」后缀的 title`);
    if (String(content.h1 ?? '').includes('Neko Arcade')) throw new Error(`${path} 的 H1 带了站名`);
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
      // 其他列表的翻页照旧带正文和常见问题；第一页正文改过、翻页要保持原文的，原文放在 gen/paged/<语言>/<路径>.md
      const { faq, sign, ...rest } = content as { faq?: unknown; sign?: Record<string, unknown> } & Record<string, unknown>;
      const paged = n === 1 || local !== '' ? content : { ...rest, ...(sign ? { sign: { ...sign, count: countText } } : {}) };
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
    const known = new Set([e.p.url, e.p.author_url, e.p.intro_url ?? '', e.p.source_url ?? '', ...(e.p.community?.sources ?? []), ...(e.p.model_evidence.match(/https?:\/\/[^\s)）]+/g) ?? [])]);
    for (const u of d.body[l].match(/https?:\/\/[^\s)]+/g) ?? []) if (!known.has(u)) throw new Error(`${e.id} 的 ${l} 正文里有收录表里没有的网址 ${u}：评论区链接写 COMMENTS_URL 交给 write_reviews.py 填`);
    if (e.p.needs_webgpu && (!/^https:\/\//.test(e.p.needs_webgpu_source ?? '') || !(e.p.needs_webgpu_quote ?? '').includes('WebGPU'))) throw new Error(`${e.id} 写了 needs_webgpu，但没记出处：在收录表补 needs_webgpu_source（https 网址）和 needs_webgpu_quote（写明 WebGPU 的原文）`);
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
      // 正文里有表格的详情页才内联表格样式（不进全站共享的 style.css）
      ...(/^\|(\s*:?-+:?\s*\|)+\s*$/m.test(d.body[l]) ? { has_table: true } : {}),
      ...(model ? { crumb: { href: `${PREFIX[l]}${model.path}`, text: ui[l][`crumb_${model.group}`] } } : {}),
      related_more: model ? { href: `${PREFIX[l]}${model.path}`, text: ui[l][`more_${model.group}`] } : { href: PREFIX[l] || '/', text: ui[l].more_all },
      cover_alt: ui[l].cover_alt.replace('{t}', e.p.title),
      play_label: ui[l].play_on.replace('{p}', platformName(e.p)),
      embed_note: d.note?.[l] ?? (frame ? ui[l].owner_embed_note : ui[l].link_note).replace('{a}', e.p.author).replace('{p}', platformName(e.p)),
      // 收录表 needs_webgpu=true 的才有：要支持 WebGPU 的浏览器（出处记在 needs_webgpu_source / needs_webgpu_quote）
      ...(e.p.needs_webgpu ? { tip: ui[l].webgpu_tip } : {}),
      takedown: `${PREFIX[l]}/contact`,
      g: {
        id: e.id, no: e.no, title: e.p.title, author: e.p.author, author_url: e.p.author_url, url: e.p.url, platform: platformName(e.p),
        model: modelText(e.r.model ?? e.p.model, l), model_src: sourceOf(e.p),
        mobile_text: e.played ? ui[l][`mobile_${e.p.mobile ?? 'no'}`] : '', played: e.played ? (e.p.played_at ?? '').slice(0, 10) : ui[l].not_played_yet,
        is_played: e.played, score: e.score, scores: e.p.scores,
        // 详情页记分牌：四项各一条五格分段条
        parts: e.p.scores ? ([['s_fun', e.p.scores.fun], ['s_polish', e.p.scores.polish], ['s_mobile', e.p.scores.mobile], ['s_ai', e.p.scores.ai_use]] as const).map(([k, v]) => ({ label: ui[l][k], value: v, segs: [1, 2, 3, 4, 5].map((j) => (j <= v ? 'f' : '')) })) : [], cover: coverOf(e.id),
        // 封面比例和容器差得多时，covers.json 写 fit: cover 铺满，不留黑边
        ...(covers[e.id]?.fit === 'cover' ? { cover_fill: true } : {}),
        community: e.p.community?.rating ? ui[l].community_rating.replace('{r}', String(e.p.community.rating)).replace('{n}', String(e.p.community.rating_count)).replace('{p}', platformName(e.p)) : '',
        community_src: e.p.community?.sources?.[0] ?? '',
        // 收录表写了源码仓库的才有（作者公开源码，如 MIT）
        ...(e.p.source_url ? { source_url: e.p.source_url, source_text: ui[l].source_code.replace('{l}', e.p.license!) } : {}),
      },
      related: others.map((x) => ({ no: x.no, title: x.p.title, model: modelText(x.r.model ?? x.p.model, l), score: x.score || ui[l].basis_collected_short, cover: cardCoverOf(x.id), href: href(x, l), external: !x.r.detail })),
    };
    if ('iframe' in d) throw new Error(`${e.id} 的详情页手写了 iframe：站内玩只按收录表（embed=yes）生成`);
    const meta: Record<string, unknown> = { title: d.title[l], description: d.description[l], kind: frame ? 'game' : 'page', status: 'ready', template: frame ? 'game.html' : 'detail.html', content };
    if (frame) meta.game_id = gameIds[e.id] ?? '';
    write(`${PREFIX[l]}/games/${e.id}`, meta, d.body[l]);
  }
}

const games = entries.filter((e) => e.r.detail && frameOf(e)).map((e) => ({ ...(gameIds[e.id] ? { id: gameIds[e.id] } : {}), title: e.p.title, iframe_url: frameOf(e), cover_url: coverOf(e.id), source: `${e.p.author} (${platformName(e.p)})` }));
if (games.length) { mkdirSync(dirname(gamesFile), { recursive: true }); writeFileSync(gamesFile, `${JSON.stringify(games, null, 2)}\n`); }
else rmSync(gamesFile, { force: true });
console.log(`站内玩 ${games.length} 款；`);
const noId = games.filter((g) => !g.id).length;
if (noId) console.log(`有 ${noId} 款站内玩的游戏引擎还没给 id：先在 gefeisites-sites 推一次（引擎建游戏、把 id 写回 games.json），再 npm run build、再推一次，游戏页才会绑上游戏`);
console.log(`卡片 ${entries.length} 张，详情页 ${entries.filter((e) => e.r.detail).length} 个 × 3 种语言`);
for (const path of Object.keys(pinned)) if (!pinsUsed.has(path)) throw new Error(`gen/pinned-dates.json 里的 ${path} 没有生成：页面没了就删掉这一条`);
for (const id of released) if (!entries.some((e) => e.id === id && e.r.detail)) throw new Error(`index-batches.json 里的 ${id} 没有详情页`);
