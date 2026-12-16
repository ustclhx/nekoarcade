// 站内玩的框架地址：只从收录表 frame_loads_evidence 里取实测能加载的那个地址，不手写。
// 只认两种形状：itch.io 的 https://itch.io/embed-upload/<编号>，Spawn 官方嵌入 https://www.spawn.co/embed/card/@<作者>/<游戏>。
const ITCH = /https:\/\/itch\.io\/embed-upload\/\d+/;
const SPAWN = /https:\/\/www\.spawn\.co\/embed\/card\/@[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+(?![\w@./?#-])/;

export const SPAWN_EMBED = SPAWN;
export const isSpawnFrame = (url: string) => new RegExp(`^${SPAWN.source}$`).test(url);

// embed 不是 yes 的一律外链；是 yes 但证据里没有合格地址的也外链（Spawn 写了嵌入地址却形状不对的报错，免得悄悄退回外链）
export function frameUrlOf(id: string, embed: string, evidence: string | undefined): string {
  if (embed !== 'yes') return '';
  const text = evidence ?? '';
  const itch = ITCH.exec(text)?.[0];
  if (itch) return itch;
  const spawn = SPAWN.exec(text)?.[0];
  if (spawn) return spawn;
  if (/spawn\.co\/embed/i.test(text)) throw new Error(`${id} 的 frame_loads_evidence 里的 Spawn 嵌入地址形状不对：只认 https://www.spawn.co/embed/card/@<作者>/<游戏>（官方嵌入地址，不带参数），照实测能加载的地址改`);
  return '';
}
