// 仓库许可的唯一判定：生成脚本（gen/build.ts）和 test/catalog-embed.test.ts 都用这一份。
// 收录表 license 只认这份名单里的 SPDX 名（一字不差）；仓库没有许可证（默认保留所有权利）写「无许可」
export const NO_LICENSE = '无许可';
export const OPEN_LICENSES = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'GPL-2.0', 'GPL-3.0', 'LGPL-3.0', 'AGPL-3.0', 'Unlicense', 'CC0-1.0', '0BSD', 'Zlib'];
// 按解析后的主机名判断（本域和子域），主机名末尾的点去掉再比
export const hostIs = (url: string, host: string) => {
  try { const h = new URL(url).hostname.toLowerCase().replace(/\.+$/, ''); return h === host || h.endsWith(`.${host}`); } catch { return false; }
};
// 公开了仓库（写了 source_url 或 license，或游戏就放在 GitHub 上），但没有名单里的开源许可：不许站内嵌入
export const unlicensedRepo = (p: { url?: string; source_url?: string; license?: string }) =>
  !!(p.source_url || p.license || hostIs(p.url ?? '', 'github.io') || hostIs(p.url ?? '', 'github.com')) && !OPEN_LICENSES.includes(p.license ?? '');
export const LICENSE_FIX = '把 embed 改回 no（外链去原页玩）；仓库其实有许可证的，在收录表补上 source_url 和仓库真实的 license（SPDX 名，如 MIT）';

// 本站 /submit 表单（theme/script.js）里作者勾了「允许嵌入」时，投稿邮件写的选项文字；没勾的写 link only
export const SUBMIT_VIA = '本站 /submit 投稿';
export const SUBMIT_ALLOWS = 'creator allows embedding';
// 作者同意嵌入的投稿记录：via、date 是投稿出处和日期，embed 是投稿里选的嵌入选项，allowed_url 是投稿允许嵌入的地址（去掉追踪参数），quote 是投稿那一行的原话
export interface AuthorConsent { via: string; date: string; embed: string; allowed_url: string; quote: string }
// 主人逐款批准原文的写法：编号后面要有原文，只写编号、留空或占位都不算
export const OWNER_APPROVED = /^主人批准事项 \d+：\S/;
// 站内嵌入名单（catalog/frame-urls.json）里的一条
export interface FrameEntry { id: string; url: string; approved: string; checked: string; author_consent?: AuthorConsent }
// 去掉网址里的追踪参数（utm_ 开头的、gclid、fbclid），其余不动；不是 https 网址返回空字符串
export function withoutTracking(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { return ''; }
  if (u.protocol !== 'https:') return '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|fbclid)$/i.test(k)) u.searchParams.delete(k);
  return u.href;
}
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
// 投稿记录哪里不对，没问题返回空数组。这里只能核对记录写得全、几处互相对得上；投稿是不是真的收到、投稿人是不是作者，要人工看原信
function consentProblems(c: AuthorConsent | undefined, url: string): string[] {
  if (!c) return ['author_consent（作者同意嵌入的投稿记录）'];
  // 原话必须整行就是表单写出来的那一句，拒绝的话、别处抄来的话都不算
  const said = /^Embed: (.+?) \((https:\/\/[^\s()]+)\)$/.exec((c.quote ?? '').trim());
  return [
    ...(c.via === SUBMIT_VIA ? [] : [`author_consent.via（投稿出处，目前只认「${SUBMIT_VIA}」）`]),
    ...(isDay(c.date ?? '') ? [] : ['author_consent.date（投稿日期，YYYY-MM-DD）']),
    ...(c.embed === SUBMIT_ALLOWS ? [] : [`author_consent.embed（投稿选的是「${SUBMIT_ALLOWS}」才算同意）`]),
    ...(said?.[1] === SUBMIT_ALLOWS ? [] : [`author_consent.quote（投稿原话要整行照抄「Embed: ${SUBMIT_ALLOWS} (网址)」）`]),
    ...(c.allowed_url && c.allowed_url === url && withoutTracking(url) === url ? [] : ['author_consent.allowed_url（同意嵌入的地址，去掉追踪参数后要和登记的 url 一字不差）']),
    ...(said && withoutTracking(said[2]!) !== url ? [`author_consent.quote（原话里同意的是 ${said[2]}，去掉追踪参数后不是登记的 url）`] : []),
  ];
}
// embed=yes 的许可判定：返回卡住的原因，没问题返回空字符串。生成脚本和测试都用这一个函数。
// 唯一的例外：没有公开仓库、license 写「无许可」的游戏，frame-urls.json 同一条里既有主人逐款批准原文、又有作者同意嵌入这个地址的投稿记录，才可以站内嵌入。
// 公开了仓库却没有开源许可的，批准和投稿都齐了也不行
export function embedProblem(p: { id: string; url?: string; source_url?: string; license?: string }, f?: FrameEntry): string {
  // 官网名单里的条目要先写明许可状态：空着的不能当成「没有仓库、不归这条管」放过去。名单外的（itch.io 上传）照旧
  const listed = f?.id === p.id;
  if (listed && !(p.license ?? '').trim()) return `它在 catalog/frame-urls.json 名单里，收录表却没写 license：有公开许可证的写 source_url 和 SPDX 名（如 MIT）；没有的写「${NO_LICENSE}」，再补 author_consent（作者同意嵌入的投稿记录）。补不齐就把 embed 改回 no（外链去原页玩）`;
  if (listed && OPEN_LICENSES.includes(p.license!) && !/^https:\/\/\S+$/.test(p.source_url ?? '')) return `它在 catalog/frame-urls.json 名单里，收录表写了 license「${p.license}」却没写 source_url（许可证所在的仓库地址）：补上能查证的地址，查不到就写「${NO_LICENSE}」`;
  if (!unlicensedRepo(p)) return '';
  if (p.source_url || hostIs(p.url ?? '', 'github.io') || hostIs(p.url ?? '', 'github.com') || p.license !== NO_LICENSE) return `它的仓库没有开源许可（收录表 license 是「${p.license ?? '空'}」）：${LICENSE_FIX}`;
  const entry = listed ? f : undefined;
  const missing = [
    ...(OWNER_APPROVED.test(entry?.approved ?? '') ? [] : ['approved（主人逐款批准原文「主人批准事项 N：…」）']),
    ...consentProblems(entry?.author_consent, entry?.url ?? ''),
  ];
  return missing.length ? `它没有公开许可（license「${NO_LICENSE}」），catalog/frame-urls.json 这一款缺少或对不上：${missing.join('、')}。补齐真实记录，补不齐就把 embed 改回 no（外链去原页玩）` : '';
}
