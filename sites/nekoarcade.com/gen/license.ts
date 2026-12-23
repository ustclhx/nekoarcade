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
