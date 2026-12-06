// 打印 nekoarcade.com 一条一小时有效的预览地址前缀（不带页面路径）：node sites/nekoarcade.com/gen/preview-url.ts
import { call } from '../../../../gefeisites-sites/scripts/lib/mcp.ts';
const r = await call<{ url: string }>('preview', { site: 'nekoarcade.com', path: '/' });
console.log(r.url.replace(/\/$/, ''));
