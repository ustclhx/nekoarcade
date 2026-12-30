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

// 站内嵌入名单（catalog/frame-urls.json）里的一条；author_consent 是作者本人同意别的网站嵌入的原话和出处
export interface FrameEntry { id: string; url: string; approved: string; checked: string; author_consent?: { quote: string; source: string } }
// embed=yes 的许可判定：返回卡住的原因，没问题返回空字符串。生成脚本和测试都用这一个函数。
// 唯一的例外：没有公开仓库、license 写「无许可」的游戏，frame-urls.json 同一条里既有主人逐款批准原文、又有作者同意嵌入的原话和出处，才可以站内嵌入。
// 公开了仓库却没有开源许可的，批准和原话都齐了也不行
export function embedProblem(p: { id: string; url?: string; source_url?: string; license?: string }, f?: FrameEntry): string {
  if (!unlicensedRepo(p)) return '';
  if (p.source_url || hostIs(p.url ?? '', 'github.io') || hostIs(p.url ?? '', 'github.com') || p.license !== NO_LICENSE) return `它的仓库没有开源许可（收录表 license 是「${p.license ?? '空'}」）：${LICENSE_FIX}`;
  const entry = f?.id === p.id ? f : undefined, consent = entry?.author_consent;
  const missing = [
    ...(/^主人批准事项 \d+：\S/.test(entry?.approved ?? '') ? [] : ['approved（主人逐款批准原文「主人批准事项 N：…」）']),
    ...((consent?.quote ?? '').trim().length >= 8 ? [] : ['author_consent.quote（作者同意嵌入的原话）']),
    ...(/https:\/\/\S+|\d{4}-\d{2}-\d{2}/.test(consent?.source ?? '') ? [] : ['author_consent.source（原话的出处，写上网址或日期）']),
  ];
  return missing.length ? `它没有公开许可（license「${NO_LICENSE}」），catalog/frame-urls.json 这一款还缺 ${missing.join('、')}：补齐真实记录，补不齐就把 embed 改回 no（外链去原页玩）` : '';
}
