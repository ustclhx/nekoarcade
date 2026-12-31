// 事项 351 第 1B 批的守卫：页头收藏抽屉、卡片书签、详情页分享（X、LINE、复制链接）、联系页站内校验、深色输入框边线、复制失败的整行提示。
// 读引擎渲染后的网页（没有引擎代码时跳过，同 seo-freeze.test.ts），在模拟浏览器（jsdom）里跑主题脚本
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { pagePath, parsePage } from '../../gefeisites-sites/scripts/lib/layout.ts';
import { engineAvailable, engineDir, renderSite, seoOf } from '../sites/nekoarcade.com/gen/render.ts';

const root = join(import.meta.dirname, '..');
const site = join(root, 'sites/nekoarcade.com');
const read = (f: string) => readFileSync(f, 'utf8');
const SITE = 'https://nekoarcade.com';
const skip = engineAvailable ? false : `找不到引擎代码 ${engineDir}：把 ustclhx/GeFeiSites 克隆到本仓库同级目录 ../GeFeiSites（或设 GEFEISITES_ENGINE）再跑`;
const rendered = engineAvailable ? await renderSite(site) : undefined;
// 引擎的播放器脚本（网页里是 /_s/rt.*.js）：站内游戏的开始、全屏都走它的 start()
const gameRuntime = engineAvailable ? ((await import(join(engineDir, 'src/types/game/runtime.ts'))) as { GAME_RUNTIME_JS: string }).GAME_RUNTIME_JS : '';
const catalogIds = (JSON.parse(read(join(site, 'data/catalog/en.json'))).value as { id: string }[]).map((g) => g.id);
const ui = JSON.parse(read(join(site, 'gen/ui.json'))) as Record<string, Record<string, string>>;
const themeJs = read(join(site, 'theme/script.js'));
const css = read(join(site, 'theme/style.css'));
type Meta = { template?: string; content: Record<string, any> };
const metas = new Map(readdirSync(join(site, 'pages'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'))
  .map((f) => [pagePath(f), parsePage(read(join(site, 'pages', f))).meta as unknown as Meta]));
const details = [...metas.keys()].filter((p) => /^(\/(ja|zh))?\/games\/[^/]+$/.test(p));
const langOf = (p: string) => (p.startsWith('/ja') ? 'ja' : p.startsWith('/zh') ? 'zh' : 'en');
const canonicalOf = (p: string) => seoOf(rendered!.html.get(p)!).canonical[0];

// 模拟浏览器：主题脚本换成本地这份（网页里是引擎打包的 /_s/local.js，引擎 #988 起文件名倒过来写成 lacol.js），引擎自己的脚本不加载；对话框补上 showModal/close
async function run(p: string, opts: { answer?: (u: string) => Promise<Response>; before?: (w: any) => void; player?: boolean } = {}) {
  const requests: string[] = [], errors: string[] = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => { if (!/navigation/i.test(String(e.message))) errors.push(String(e.message)); });
  // 本地渲染没有游戏地址（线上由游戏数据填）：要跑播放器时补一个，不然 start() 直接返回
  const html = rendered!.html.get(p)!.replace('data-gf-src=""', opts.player ? 'data-gf-src="https://example.invalid/game/"' : 'data-gf-src=""').replace(/<script defer src="\/_s\/(?:local|lacol)\.js"><\/script>/, '').replace('</body>', `${opts.player ? `<script>${gameRuntime}</script>` : ''}<script>${themeJs}</script></body>`);
  const win = new JSDOM(html, {
    url: SITE + p, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w: any) {
      w.localStorage.clear();
      Object.assign(w, {
        matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
        fetch: (u: unknown) => { const s = String(u); requests.push(s); return (opts.answer ?? okIndex)(s); },
      });
      w.HTMLDialogElement.prototype.showModal = function (this: any) { this.setAttribute('open', ''); };
      w.HTMLDialogElement.prototype.close = function (this: any) { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
      opts.before?.(w);
    },
  }).window as any;
  if (win.document.readyState !== 'complete') await new Promise((r) => win.addEventListener('load', r));
  await settle();
  // 点链接不真的跳走（jsdom 不支持跳转）；主题脚本的点击记录在冒泡阶段照常跑
  win.document.addEventListener('click', (e: Event) => { if ((e.target as Element).closest?.('a')) e.preventDefault(); }, true);
  return { win, doc: win.document as Document, requests, errors };
}
const settle = () => new Promise((r) => setTimeout(r, 60));
const isIndex = (u: string) => /\/_d\/catalog\/(en|ja)$/.test(new URL(u, SITE).pathname);
const okIndex = async (u: string) => new Response(read(join(site, `data/catalog/${/\/ja$/.test(u) ? 'ja' : 'en'}.json`)));
const recent = (w: any) => JSON.parse(w.localStorage.getItem('neko:recent') ?? '[]') as string[];
const saved = (w: any) => JSON.parse(w.localStorage.getItem('neko:saved') ?? '[]') as string[];

test('收藏和分享不新增网址：不生成收藏页，抽屉模板里没有链接，分享区只链到 LINE 官方分享地址', { skip }, () => {
  for (const p of rendered!.html.keys()) assert.doesNotMatch(p, /saved|favou?rite|bookmark|history|share/i, `生成了 ${p}：收藏只做页头抽屉，不建 /saved 之类的页`);
  for (const f of readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js)$/.test(f)))
    assert.doesNotMatch(read(join(site, 'theme', f)), /["'`]\/(ja\/)?(saved|favou?rites?|history)\b/i, `theme/${f} 出现了收藏页地址`);
  let n = 0;
  for (const [p, html] of rendered!.html) {
    const doc = new JSDOM(html).window.document;
    const tpl = doc.querySelector('template[data-sv]') as HTMLTemplateElement | null;
    assert.equal(!!tpl, !p.startsWith('/zh'), `${p}：英日每页页头都有收藏抽屉，中文页没有`);
    if (tpl) { assert.equal(tpl.content.querySelectorAll('a').length, 0, `${p} 的抽屉模板里不放链接`); n++; }
    for (const a of doc.querySelectorAll('.sh a')) assert.match(a.getAttribute('href')!, /^https:\/\/social-plugins\.line\.me\/lineit\/share\?/, `${p} 分享区的链接只能是 LINE 官方分享地址`);
  }
  assert.ok(n > 150, `只检查到 ${n} 个英日页面`);
});

test('LINE 只在日文详情页；X 和 LINE 分享规范链接只放一次、带本站分数（未评分写游戏名和模型）；中文详情页保持原来的分享', { skip }, () => {
  let ja = 0;
  for (const [p, html] of rendered!.html) {
    const isJaDetail = /^\/ja\/games\//.test(p);
    assert.equal(/line\.me|lineit/i.test(html), isJaDetail, `${p}：LINE 分享只放日文详情页`);
    if (!details.includes(p)) continue;
    const doc = new JSDOM(html).window.document;
    const l = langOf(p);
    if (l === 'zh') {
      assert.ok(!doc.querySelector('.sh, [data-save], [data-copy-link], [data-go]'), `${p}：中文详情页不加收藏、复制链接和打开记录`);
      assert.equal(doc.querySelector('[data-gf-share]')!.getAttribute('data-gf-share'), '', `${p}：中文详情页保留原来的分享按钮`);
      continue;
    }
    const canon = canonicalOf(p)!;
    const g = metas.get(p)!.content.g;
    const want = (g.score ? ui[l]!.sh_scored! : ui[l]!.sh_unscored!).replace('{t}', g.title).replace('{s}', g.score).replace('{m}', g.model);
    if (g.score) assert.ok(want.includes(`${g.score}/5`));
    else assert.doesNotMatch(want, /\/5/, `${p} 未评分的分享文案不写分数`);
    const x = doc.querySelector('[data-gf-share="x"]')!;
    assert.ok(x, `${p} 要有 Share on X（引擎的 data-gf-share="x"）`);
    assert.equal(x.getAttribute('data-gf-share-url'), canon, `${p} X 分享的地址用规范链接`);
    assert.equal(x.getAttribute('data-gf-share-text'), want, `${p} X 分享文案`);
    assert.doesNotMatch(want, /https?:|nekoarcade\.com/, `${p} 分享文案里不再带链接（规范链接只放一次）`);
    assert.equal(doc.querySelector('[data-copy-link]')!.getAttribute('data-copy-link'), canon, `${p} 复制的是规范链接`);
    const groups = doc.querySelectorAll('.sh > .sh-g');
    assert.equal(groups.length, 2, `${p} 分享区分两组：点赞和收藏一组，分享一组`);
    assert.ok(groups[0]!.querySelector('[data-gf-like]') && groups[0]!.querySelector('[data-save]'), `${p} 第一组是点赞和收藏`);
    assert.ok(groups[1]!.querySelector('[data-gf-share]') && groups[1]!.querySelector('[data-copy-link]'), `${p} 第二组是分享和复制链接`);
    const lines = doc.querySelectorAll('a[href*="social-plugins.line.me"]');
    if (l === 'en') { assert.equal(lines.length, 0); continue; }
    assert.equal(lines.length, 1, `${p} 一个 LINEで送る`);
    const u = new URL(lines[0]!.getAttribute('href')!);
    assert.equal(u.origin + u.pathname, 'https://social-plugins.line.me/lineit/share', `${p} 用 LINE 官方分享地址`);
    assert.deepEqual([...u.searchParams.keys()], ['url', 'text']);
    assert.equal(u.searchParams.get('url'), canon, `${p} LINE 的 url 是规范链接`);
    assert.equal(u.searchParams.get('text'), want, `${p} LINE 文案`);
    ja++;
  }
  assert.ok(ja >= 70, `只检查到 ${ja} 个日文详情页`);
});

test('只记「点开始玩」和「点外链去玩」：打开详情页、点进详情页不记；书签点了不跳走', { skip }, async () => {
  const external = details.find((p) => p.startsWith('/games/') && metas.get(p)!.template === 'detail.html')!;
  const onsite = details.find((p) => p.startsWith('/ja/games/') && metas.get(p)!.template === 'game.html')!;
  for (const [p, go] of [[external, '.outshot'], [onsite, '[data-gf-play]'], [onsite, '[data-gf-fullscreen]']] as const) {
    const { win, doc, requests, errors } = await run(p, { player: true });
    const id = p.split('/').pop()!;
    assert.deepEqual(recent(win), [], `${p}：只打开详情页不能记进最近打开`);
    (doc.querySelector('h1') as HTMLElement).click();
    (doc.querySelector('.crumbs a') as HTMLElement).click();
    assert.deepEqual(recent(win), [], `${p}：点详情页里的普通链接不记`);
    (doc.querySelector(go) as HTMLElement).click();
    await settle();
    assert.deepEqual(recent(win), [id], `${p}：点 ${go} 要记进最近打开（站内游戏直接点全屏也会启动）`);
    if (go !== '.outshot') {
      assert.equal(doc.querySelector('[data-gf-frame]')!.getAttribute('data-gf-state'), 'loading', '引擎播放器已启动');
      // 重复启动（再点开始、再点全屏）：不重复记
      (doc.querySelector('[data-gf-play]') as HTMLElement).click();
      (doc.querySelector('[data-gf-fullscreen]') as HTMLElement).click();
      await settle();
      assert.deepEqual(recent(win), [id], `${p}：重复启动只记一条`);
    }
    assert.deepEqual(requests.filter(isIndex), [], `${p}：没打开抽屉就不读索引`);
    assert.deepEqual(errors, []);
    win.close();
  }
  // 新收录列表里既有点进详情页的卡片，也有直接去外站玩的卡片
  const { win, doc } = await run('/new');
  const cards = [...doc.querySelectorAll('.grid .card')];
  const toDetail = cards.find((c) => !c.querySelector('[data-go]'))!;
  (toDetail.querySelector('.card-title a') as HTMLElement).click();
  assert.deepEqual(recent(win), [], '点进详情页（浏览评测）不记');
  const direct = cards.find((c) => c.querySelector('[data-go]'))!;
  (direct.querySelector('.card-title a') as HTMLElement).click();
  assert.deepEqual(recent(win), [direct.querySelector('[data-save]')!.getAttribute('data-save')], '直接去外站玩的卡片点了要记');
  const bm = toDetail.querySelector('.bm') as HTMLButtonElement;
  const ev = new win.MouseEvent('click', { bubbles: true, cancelable: true });
  bm.dispatchEvent(ev);
  assert.ok(ev.defaultPrevented, '书签按钮点了不跳走');
  assert.equal(bm.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(saved(win), [bm.getAttribute('data-save')]);
  win.close();
});

test('收藏写不进去要提示、满了先提示，都不能显示成已收藏；详情页按钮文字 Save ↔ Saved', { skip }, async () => {
  for (const p of ['/', '/ja']) {
    const l = langOf(p);
    const blocked = await run(p, { before: (w) => { w.Storage.prototype.setItem = () => { throw new w.DOMException('full', 'QuotaExceededError'); }; } });
    const bm = blocked.doc.querySelector('.grid .bm') as HTMLButtonElement;
    bm.click();
    assert.equal(bm.getAttribute('aria-pressed'), 'false', `${p} 存不进去时书签不能变成已收藏`);
    assert.equal(blocked.doc.querySelector('.sv-toast')?.textContent, ui[l]!.sv_fail, `${p} 存不进去要提示`);
    assert.ok((blocked.doc.querySelector('[data-sv-n]') as HTMLElement).hidden);
    blocked.win.close();
    const full = catalogIds.slice(-50); // 50 个有效且不同的游戏（首页第一张卡不在里面）
    const { win, doc } = await run(p, { before: (w) => w.localStorage.setItem('neko:saved', JSON.stringify(full)) });
    const b = doc.querySelector('.grid .bm') as HTMLButtonElement;
    b.click();
    await settle(); // 满了先读索引核对有没有下架的，再决定
    assert.equal(b.getAttribute('aria-pressed'), 'false', `${p} 满了不能再收藏`);
    assert.deepEqual(saved(win), full, `${p} 满了不挤掉旧的`);
    assert.equal(doc.querySelector('.sv-toast')?.textContent, ui[l]!.sv_full!.replace('{n}', '50'));
    assert.equal(doc.querySelector('[data-sv-n]')!.textContent, '50', `${p} 页头显示收藏数`);
    win.close();
  }
  for (const p of ['/games/due-shift', '/ja/games/due-shift']) {
    const l = langOf(p);
    const { win, doc } = await run(p);
    const b = doc.querySelector('.sh [data-save]') as HTMLButtonElement;
    assert.equal(b.textContent, ui[l]!.sv_save);
    b.click();
    assert.equal(b.textContent, ui[l]!.sv_saved_btn, `${p} 收藏后按钮写 ${ui[l]!.sv_saved_btn}`);
    assert.deepEqual(saved(win), ['due-shift']);
    win.close();
  }
});

test('抽屉：只在打开且有内容时读索引；读不到显示重试；移除后焦点落到下一项或标签；清空历史要确认、可取消；关掉回到页头按钮', { skip }, async () => {
  let broken = true;
  const { win, doc, requests } = await run('/ja/games/due-shift', { answer: (u) => (broken ? Promise.resolve(new Response('', { status: 503 })) : okIndex(u)) });
  const open = doc.querySelector('[data-sv-open]') as HTMLButtonElement;
  open.click();
  await settle();
  assert.equal(requests.filter(isIndex).length, 0, '收藏是空的：打开抽屉也不读索引');
  assert.ok(!(doc.querySelector('#sv-p0 [data-sv-empty]') as HTMLElement).hidden, '空收藏显示睡猫和提示');
  assert.match(doc.querySelector('#sv-p0 .empty .cat')!.innerHTML, /<svg/, '空收藏的睡猫');
  (doc.querySelector('[data-sv-close]') as HTMLButtonElement).click();
  assert.equal(doc.activeElement, open, '关掉抽屉焦点回到页头按钮');
  win.localStorage.setItem('neko:saved', JSON.stringify(['due-shift', 'swingverse', 'humanoid-zero']));
  open.click();
  await settle();
  assert.equal(requests.filter(isIndex).length, 1, '打开抽屉读一次索引');
  assert.ok(requests.filter(isIndex).every((u) => u.endsWith('/_d/catalog/ja')), '日文页读日文索引');
  assert.ok(!(doc.querySelector('[data-sv-err]') as HTMLElement).hidden, '读不到索引显示重试');
  broken = false;
  (doc.querySelector('[data-sv-retry]') as HTMLButtonElement).click();
  await settle();
  assert.equal(requests.filter(isIndex).length, 2, '失败不缓存，重试重新请求');
  const items = () => [...doc.querySelectorAll('#sv-p0 li')].map((li) => li.getAttribute('data-id'));
  assert.deepEqual(items(), ['due-shift', 'swingverse', 'humanoid-zero']);
  (doc.querySelector('#sv-p0 [data-rm="swingverse"]') as HTMLButtonElement).click();
  assert.deepEqual(items(), ['due-shift', 'humanoid-zero']);
  assert.equal(doc.activeElement!.getAttribute('data-rm'), 'humanoid-zero', '移除后焦点落到下一项');
  (doc.querySelector('#sv-p0 [data-rm="humanoid-zero"]') as HTMLButtonElement).click();
  assert.equal(doc.activeElement!.id, 'sv-t0', '后面没有了，焦点回到标签');
  assert.deepEqual(saved(win), ['due-shift']);
  // 最近打开：外站游戏只说「打开过」
  win.localStorage.setItem('neko:recent', JSON.stringify(['swingverse']));
  (doc.querySelector('#sv-t1') as HTMLButtonElement).click();
  assert.deepEqual([...doc.querySelectorAll('#sv-p1 li')].map((li) => li.getAttribute('data-id')), ['swingverse']);
  assert.doesNotMatch(doc.querySelector('#sv-p1')!.textContent!, /遊んだ|プレイ済み/, '外站游戏不说玩过');
  (doc.querySelector('[data-sv-clear]') as HTMLButtonElement).click();
  assert.ok(!(doc.querySelector('[data-sv-confirm]') as HTMLElement).hidden, '清空要先确认');
  (doc.querySelector('[data-sv-no]') as HTMLButtonElement).click();
  assert.deepEqual(recent(win), ['swingverse'], '取消后历史不动');
  (doc.querySelector('[data-sv-clear]') as HTMLButtonElement).click();
  (doc.querySelector('[data-sv-yes]') as HTMLButtonElement).click();
  assert.deepEqual(recent(win), [], '确认后清空历史');
  assert.deepEqual(saved(win), ['due-shift'], '清空历史不动收藏');
  win.close();
});

test('联系页（英日）用站内提示：表单 novalidate，留空提交报错贴字段、保留输入、聚焦第一个错误，不交给引擎；中文联系页不变', { skip }, async () => {
  for (const p of ['/contact', '/ja/contact']) {
    const l = langOf(p);
    const req = metas.get(p)!.content.ticket.required as string;
    let sent = 0;
    const { win, doc } = await run(p);
    const f = doc.querySelector('form[data-gf-ticket]') as HTMLFormElement;
    assert.ok(f.noValidate, `${p} 的表单要 novalidate（不弹浏览器自带气泡）`);
    f.addEventListener('submit', (e) => { e.preventDefault(); sent++; }); // 代替引擎的工单脚本
    const submit = () => f.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    submit();
    const ta = f.querySelector('textarea') as HTMLTextAreaElement;
    assert.equal(sent, 0, `${p} 留空不能交给引擎`);
    assert.equal(ta.getAttribute('aria-invalid'), 'true');
    assert.equal(f.querySelector('.err')!.textContent, req, `${p} 提示用页面语言（${l}）`);
    assert.equal(doc.activeElement, ta, `${p} 聚焦第一个错误`);
    ta.value = 'Please add this game';
    (f.querySelector('input[type=email]') as HTMLInputElement).value = 'not-an-email';
    submit();
    assert.equal(sent, 0);
    assert.equal(ta.value, 'Please add this game', '保留输入');
    assert.equal(f.querySelectorAll('.err').length, 1);
    assert.equal(doc.activeElement, f.querySelector('input[type=email]'));
    (f.querySelector('input[type=email]') as HTMLInputElement).value = '';
    submit();
    assert.equal(sent, 1, `${p} 填好后交给引擎`);
    assert.equal(f.querySelectorAll('.err').length, 0);
    assert.match(rendered!.html.get(p)!, /\[aria-invalid="true"\]:focus-visible\{outline:3px solid/, `${p} 报错字段键盘聚焦时是实线（和 /submit 同一份样式 partials/ferr.html）`);
    win.close();
  }
  const zh = new JSDOM(rendered!.html.get('/zh/contact')!).window.document.querySelector('form[data-gf-ticket]')!;
  assert.ok(!zh.hasAttribute('novalidate'), '中文联系页保持原样');
});

test('复制失败的提示在按钮下方占一整行（徽章两个复制按钮、详情页复制链接）；成功提示仍在各自按钮旁', { skip }, async () => {
  for (const p of ['/submit', '/ja/submit', '/games/due-shift', '/ja/games/due-shift']) {
    const l = langOf(p);
    const { win, doc } = await run(p);
    const kit = doc.querySelector('[data-badge]')!;
    const err = kit.querySelector('[data-bk-err]') as HTMLElement;
    assert.equal(err.parentElement, kit, `${p} 失败提示是徽章区的一整行，不在单个按钮的格子里`);
    assert.equal(err.previousElementSibling, kit.querySelector('.bk-btns'), `${p} 失败提示紧跟在两个按钮下方`);
    (kit.querySelector('[data-copy=md]') as HTMLButtonElement).click(); // jsdom 没有剪贴板：按复制失败处理
    assert.ok(!err.hidden && err.textContent === ui[l]!.b_copy_fail, `${p} 复制失败显示整行提示`);
    assert.equal(kit.querySelector('[data-copy=md] + .bk-msg')!.textContent, '', `${p} 失败时按钮旁不再放提示`);
    assert.ok(!(kit.querySelector('[data-code=md]') as HTMLElement).hidden, `${p} 失败时露出代码`);
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true });
    (kit.querySelector('[data-copy=html]') as HTMLButtonElement).click();
    await settle();
    assert.ok(err.hidden, `${p} 复制成功后收起失败提示`);
    assert.equal(kit.querySelector('[data-copy=html] + .bk-msg')!.textContent, ui[l]!.b_copied, `${p} 成功提示在按钮旁`);
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true });
    (kit.querySelector('[data-copy=html]') as HTMLButtonElement).click();
    await settle();
    assert.equal(kit.querySelector('[data-copy=html] + .bk-msg')!.textContent, '', `${p} 成功后马上又失败：按钮旁的「已复制」要清掉`);
    assert.ok(!err.hidden);
    // HTML 复制成功、接着 Markdown 复制失败：HTML 旁的「已复制」也清掉
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true });
    (kit.querySelector('[data-copy=html]') as HTMLButtonElement).click();
    await settle();
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true });
    (kit.querySelector('[data-copy=md]') as HTMLButtonElement).click();
    await settle();
    assert.equal(kit.querySelector('[data-copy=html] + .bk-msg')!.textContent, '', `${p} 另一个按钮复制失败时，HTML 旁的「已复制」也要清掉`);
    assert.ok(!err.hidden);
    win.close();
  }
  for (const p of ['/games/due-shift', '/ja/games/due-shift']) {
    const l = langOf(p);
    const { win, doc } = await run(p);
    const b = doc.querySelector('[data-copy-link]') as HTMLButtonElement;
    const fail = doc.querySelector('[data-copy-fail]') as HTMLElement;
    assert.equal(fail.previousElementSibling, b.closest('.sh-g'), `${p} 复制链接失败的提示在按钮组下方`);
    b.click();
    assert.ok(!fail.hidden, `${p} 复制失败露出链接`);
    const input = fail.querySelector('input') as HTMLInputElement;
    assert.equal(input.value, canonicalOf(p));
    assert.equal(doc.activeElement, input, `${p} 失败时选中链接方便手动复制`);
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true });
    b.click();
    await settle();
    assert.ok(fail.hidden);
    assert.equal(b.textContent, ui[l]!.sh_copied, `${p} 复制成功就地显示`);
    // 成功后 2.5 秒内再点、这次失败：按钮文字马上还原
    Object.defineProperty(win.navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true });
    b.click();
    await settle();
    assert.equal(b.textContent, ui[l]!.sh_copy, `${p} 失败时按钮不能还写着已复制`);
    assert.ok(!fail.hidden);
    win.close();
  }
});

test('深色下输入框、下拉框、文本域的边线都用 --field（对面板和页底 ≥ 3:1），没有别的规则把它改回 --line', () => {
  const at = css.indexOf('@media (prefers-color-scheme:dark){:root{');
  const dark = at < 0 ? '' : css.slice(at, css.indexOf('}}', css.indexOf('--field', at)) + 2);
  const hex = (name: string) => new RegExp(`--${name}:(#[0-9a-f]{6})`).exec(dark)?.[1];
  assert.match(dark, /:root:not\(:lang\(zh\)\)\{--field:var\(--muted\)\}/, '深色下英日页的 --field 取 --muted（中文页保持原样）');
  const lum = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };
  for (const bg of ['panel', 'bg']) assert.ok(ratio(hex('muted')!, hex(bg)!) >= 3, `深色 --muted 对 --${bg} 不到 3:1`);
  assert.match(css, /\ninput,textarea,select\{[^}]*border:2px solid var\(--field\)/, '全站输入控件的边线用 var(--field)');
  // style.css 和模板里内联的样式：选中输入控件的规则不许另写边线颜色
  const sources = [['style.css', css], ...readdirSync(join(site, 'theme'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html')).map((f) => [f, read(join(site, 'theme', f))])];
  for (const [f, s] of sources) for (const [, sel, body] of s!.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/(^|[\s,>+~(])(input|select|textarea)\b/.test(sel!)) continue;
    for (const [, v] of body!.matchAll(/border(?:-top|-right|-bottom|-left)?(?:-color)?:([^;]+)/g))
      assert.ok(/var\(--field\)|var\(--accent\)|^0$|^none$/.test(v!.trim()) || /^\d+px$/.test(v!.trim()), `${f} 的「${sel!.trim()}」把输入控件边线写成了 ${v}：用 var(--field)`);
  }
});

test('卡片书签：在整卡链接上层（z-index），可见 32、点按 44；中文卡片没有书签', { skip }, () => {
  assert.match(css, /\n\.bm\{position:absolute;[^}]*z-index:1;width:48px;height:48px/, '书签按钮要压在整卡链接（.card-title a::after）上面，点按区 ≥ 44');
  assert.match(css, /\n\.bm span\{[^}]*width:32px;height:32px/);
  for (const [p, html] of rendered!.html) {
    const doc = new JSDOM(html).window.document;
    // 专区里不算收录的外链卡（gen/section-cards.json）没有机台号，也不能收藏
    const cards = [...doc.querySelectorAll('.grid .card')].filter((c) => c.querySelector('.card-no'));
    if (!cards.length) continue;
    const bms = doc.querySelectorAll('.grid .card > .bm[data-save]');
    assert.equal(bms.length, p.startsWith('/zh') ? 0 : cards.length, `${p}：英日每张卡一个书签，中文没有`);
  }
});

test('最近打开：最多 50 条、去重，第 51 条挤掉最旧的并提示；写不进去要提示（外链和站内启动都算）', { skip }, async () => {
  const p = '/ja/games/due-shift';
  const others = catalogIds.filter((x) => x !== 'due-shift');
  // 第 50 条：照常记，不提示
  const a = await run(p, { player: true, before: (w) => w.localStorage.setItem('neko:recent', JSON.stringify(others.slice(0, 49))) });
  (a.doc.querySelector('[data-gf-play]') as HTMLElement).click();
  await settle();
  assert.equal(recent(a.win).length, 50);
  assert.equal(recent(a.win)[0], 'due-shift');
  assert.ok(!a.doc.querySelector('.sv-toast')?.textContent, '第 50 条不提示');
  a.win.close();
  // 第 51 条：最新的在前，挤掉最旧的一条，并提示
  const b = await run('/games/swingverse', { before: (w) => w.localStorage.setItem('neko:recent', JSON.stringify(others.filter((x) => x !== 'swingverse').slice(0, 50))) });
  (b.doc.querySelector('.outshot') as HTMLElement).click();
  await settle(); // 要挤掉一条前先读索引核对
  const r = recent(b.win);
  assert.equal(r.length, 50, '最多 50 条');
  assert.equal(r[0], 'swingverse');
  assert.ok(!r.includes(others.filter((x) => x !== 'swingverse')[49]!), '挤掉最旧的一条');
  assert.equal(b.doc.querySelector('.sv-toast')?.textContent, ui.en!.sv_rfull!.replace('{n}', '50'), '满了要提示');
  // 已经在里面的再打开：只挪到最前，不提示、不重复
  b.doc.querySelector('.sv-toast')!.textContent = '';
  (b.doc.querySelector('.outshot') as HTMLElement).click();
  assert.equal(recent(b.win).filter((x) => x === 'swingverse').length, 1);
  assert.ok(!b.doc.querySelector('.sv-toast')!.textContent);
  b.win.close();
  // 写不进去：外链和站内启动都提示，原页面留着提示
  const quota = (w: any) => { const set = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (this: Storage, k: string, v: string) { if (k === 'neko:recent') throw new w.DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; };
  for (const [pp, go, l] of [['/games/swingverse', '.outshot', 'en'], [p, '[data-gf-play]', 'ja']] as const) {
    const c = await run(pp, { player: true, before: quota });
    (c.doc.querySelector(go) as HTMLElement).click();
    await settle();
    assert.deepEqual(recent(c.win), [], `${pp} 写不进去`);
    assert.equal(c.doc.querySelector('.sv-toast')?.textContent, ui[l]!.sv_rfail, `${pp} 写不进去要提示`);
    c.win.close();
  }
});

test('重置筛选、恢复静态卡片后，书签按本机收藏重新显示（收藏、移除都对）', { skip }, async () => {
  for (const p of ['/', '/ja']) {
    const { doc, win } = await run(p);
    const on = doc.querySelector('[data-f=on]') as HTMLButtonElement;
    on.click();
    await settle();
    const first = doc.querySelector('.grid .bm') as HTMLButtonElement;
    const id = first.getAttribute('data-save')!;
    first.click();
    assert.deepEqual(saved(win), [id]);
    on.click(); // 关掉开关：恢复静态卡片
    await settle();
    const stat = () => doc.querySelector(`.grid .bm[data-save="${id}"]`) as HTMLButtonElement;
    assert.equal(stat().getAttribute('aria-pressed'), 'true', `${p} 恢复静态卡片后已收藏的要显示实心`);
    on.click();
    await settle();
    (doc.querySelector(`.grid .bm[data-save="${id}"]`) as HTMLButtonElement).click();
    assert.deepEqual(saved(win), []);
    (doc.querySelector('[data-reset]') as HTMLButtonElement).click();
    await settle();
    assert.equal(stat().getAttribute('aria-pressed'), 'false', `${p} 重置后移除过的要显示空心`);
    win.close();
  }
});

test('存储里的坏数据：坏 JSON、旧对象、重复 ID、已下架 ID 都清掉，数量、空状态、剩余名额按清理后的算', { skip }, async () => {
  const bad = await run('/games/due-shift', { before: (w) => { w.localStorage.setItem('neko:saved', '{oops'); w.localStorage.setItem('neko:recent', '{"a":1}'); } });
  assert.ok((bad.doc.querySelector('[data-sv-n]') as HTMLElement).hidden, '坏 JSON 当空');
  (bad.doc.querySelector('.sh [data-save]') as HTMLButtonElement).click();
  assert.deepEqual(saved(bad.win), ['due-shift'], '坏 JSON 之后照常收藏');
  bad.win.close();
  const mixed = [{ id: 'due-shift' }, { id: 'due-shift' }, 'swingverse', 'swingverse', 'retired-game', 7, null];
  const { win, doc } = await run('/ja/games/due-shift', { before: (w) => { w.localStorage.setItem('neko:saved', JSON.stringify(mixed)); w.localStorage.setItem('neko:recent', JSON.stringify(['retired-game', 'retired-game'])); } });
  assert.equal(doc.querySelector('[data-sv-n]')!.textContent, '3', '读的时候先去重（索引还没读，下架的还算着）');
  (doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
  await settle();
  assert.deepEqual([...doc.querySelectorAll('#sv-p0 li')].map((li) => li.getAttribute('data-id')), ['due-shift', 'swingverse']);
  assert.equal(doc.querySelector('[data-sv-c]')!.textContent, ' (2)', '标签上的数量按清理后的算');
  assert.equal(doc.querySelector('[data-sv-n]')!.textContent, '2', '页头数量按清理后的算');
  assert.deepEqual(saved(win), ['due-shift', 'swingverse'], '清理结果写回本机');
  (doc.querySelector('#sv-t1') as HTMLButtonElement).click();
  await settle();
  assert.ok(!(doc.querySelector('#sv-p1 [data-sv-empty]') as HTMLElement).hidden, '历史里只有下架的游戏：显示空状态');
  assert.ok((doc.querySelector('[data-sv-clr]') as HTMLElement).hidden);
  assert.deepEqual(recent(win), []);
  win.close();
  // 50 个已下架的占着名额：收藏时先读索引清掉，再收进去
  const ghosts = Array.from({ length: 50 }, (_, i) => `retired-${i}`);
  const g = await run('/games/due-shift', { before: (w) => w.localStorage.setItem('neko:saved', JSON.stringify(ghosts)) });
  (g.doc.querySelector('.sh [data-save]') as HTMLButtonElement).click();
  await settle();
  assert.deepEqual(saved(g.win), ['due-shift'], '下架的不占名额');
  assert.ok(!g.doc.querySelector('.sv-toast')?.textContent, '不提示已满');
  g.win.close();
});

test('抽屉里 Tab / Shift+Tab 在头尾循环，焦点不离开抽屉（空列表、有列表）', { skip }, async () => {
  for (const list of [[], ['due-shift', 'swingverse']]) {
    const { win, doc } = await run('/games/due-shift', { before: (w) => w.localStorage.setItem('neko:saved', JSON.stringify(list)) });
    (doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
    await settle();
    const dlg = doc.querySelector('dialog.sv')!;
    const f = [...dlg.querySelectorAll<HTMLElement>('button,a[href],input,[tabindex]')].filter((x) => x.tabIndex >= 0 && !x.closest('[hidden]'));
    const tab = (shift: boolean) => { const e = new win.KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true }); doc.activeElement!.dispatchEvent(e); return e.defaultPrevented; };
    f[0]!.focus();
    assert.ok(tab(true), `${list.length} 项：第一个上按 Shift+Tab 要拦下`);
    assert.equal(doc.activeElement, f[f.length - 1], '回到最后一个');
    assert.ok(tab(false));
    assert.equal(doc.activeElement, f[0], '最后一个上按 Tab 回到第一个');
    if (f.length > 2) { f[1]!.focus(); assert.ok(!tab(false), '中间的按浏览器默认走'); }
    win.close();
  }
});

// 提示条的 6 秒计时：只接管 6 秒那种计时，手动拨表；页面可见性用 document.hidden + visibilitychange 模拟
function clock(w: any) {
  let now = 0, seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const st = w.setTimeout.bind(w), ct = w.clearTimeout.bind(w);
  w.setTimeout = (fn: () => void, ms?: number) => { if (ms !== 6000) return st(fn, ms); const id = 1e6 + ++seq; timers.set(id, { at: now + ms, fn }); return id; };
  w.clearTimeout = (id: number) => { if (!timers.delete(id)) ct(id); };
  let hidden = false;
  Object.defineProperty(w.document, 'hidden', { get: () => hidden, configurable: true });
  Object.defineProperty(w.document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true });
  return {
    tick(ms: number) { now += ms; for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && timers.delete(id)) t.fn(); },
    hide(h: boolean) { hidden = h; w.document.dispatchEvent(new w.Event('visibilitychange')); },
  };
}

test('最近打开满额前先按索引去掉已下架的：1 个下架 + 49 个有效时点外链，不提示、不删有效记录（没读过索引、已有索引两种）', { skip }, async () => {
  for (const p of ['/games/swingverse', '/ja/games/swingverse']) {
    const valid = catalogIds.filter((x) => x !== 'swingverse').slice(0, 49);
    const seed = JSON.stringify(['retired-game', ...valid]);
    // 没开过抽屉：点外链时按需读一次索引
    const a = await run(p, { before: (w) => w.localStorage.setItem('neko:recent', seed) });
    (a.doc.querySelector('.outshot') as HTMLElement).click();
    await settle();
    assert.equal(a.requests.filter(isIndex).length, 1, `${p} 要挤掉记录前先读索引`);
    assert.deepEqual(recent(a.win), ['swingverse', ...valid], `${p} 去掉下架的、保留 49 个有效的`);
    assert.ok(!a.doc.querySelector('.sv-toast')?.textContent, `${p} 有效的不满 50，不提示`);
    a.win.close();
    // 已有索引（开过抽屉），之后别的标签页又写回了下架 ID：直接用已有索引，不再请求
    const b = await run(p, { before: (w) => w.localStorage.setItem('neko:recent', seed) });
    (b.doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
    (b.doc.querySelector('#sv-t1') as HTMLButtonElement).click();
    await settle();
    assert.equal(b.requests.filter(isIndex).length, 1);
    (b.doc.querySelector('[data-sv-close]') as HTMLButtonElement).click();
    b.win.localStorage.setItem('neko:recent', seed);
    (b.doc.querySelector('.outshot') as HTMLElement).click();
    await settle();
    assert.equal(b.requests.filter(isIndex).length, 1, `${p} 已有索引不再请求`);
    assert.deepEqual(recent(b.win), ['swingverse', ...valid]);
    assert.ok(!b.doc.querySelector('.sv-toast')?.textContent);
    b.win.close();
  }
});

test('原页提示：页面在后台时不计时，回到原页完整显示 6 秒（6 秒内返回、超过 6 秒返回、连续切换）', { skip }, async () => {
  const quota = (w: any) => { const set = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (this: Storage, k: string, v: string) { if (k === 'neko:recent') throw new w.DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; };
  for (const [p, l] of [['/games/swingverse', 'en'], ['/ja/games/swingverse', 'ja']] as const) {
    for (const [name, away] of [['6 秒内返回', [5800]], ['超过 6 秒返回', [20000]], ['连续切换', [3000, 4000, 5900]]] as const) {
      let c!: ReturnType<typeof clock>;
      const { win, doc } = await run(p, { before: (w) => { quota(w); c = clock(w); } });
      const msg = () => doc.querySelector('.sv-toast')?.textContent ?? '';
      (doc.querySelector('.outshot') as HTMLElement).click();
      assert.equal(msg(), ui[l]!.sv_rfail);
      c.tick(100); // 新标签页打开，原页转到后台
      for (const [i, ms] of away.entries()) {
        c.hide(true);
        c.tick(ms);
        c.hide(false);
        assert.equal(msg(), ui[l]!.sv_rfail, `${p} ${name}：第 ${i + 1} 次回到原页，提示还在`);
        if (i < away.length - 1) c.tick(2500); // 看一会儿又切走
      }
      c.tick(5900);
      assert.equal(msg(), ui[l]!.sv_rfail, `${p} ${name}：回来后要完整显示 6 秒`);
      c.tick(200);
      assert.equal(msg(), '', `${p} ${name}：回来 6 秒后收起`);
      win.close();
    }
  }
});

test('ID 校验：constructor、toString、__proto__ 这类名字不当成游戏；浏览器拒绝访问本机存储时抽屉照常打开、显示空状态（收藏和历史、英日）', { skip }, async () => {
  const fake = ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'];
  for (const p of ['/games/due-shift', '/ja/games/due-shift']) {
    const { win, doc, errors } = await run(p, { before: (w) => { w.localStorage.setItem('neko:saved', JSON.stringify(fake)); w.localStorage.setItem('neko:recent', JSON.stringify(fake)); } });
    (doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
    await settle();
    for (const t of [0, 1]) {
      (doc.querySelector(`#sv-t${t}`) as HTMLButtonElement).click();
      await settle();
      assert.equal(doc.querySelectorAll(`#sv-p${t} li`).length, 0, `${p} 标签 ${t}：继承来的名字不能变成一行游戏`);
      assert.ok(!(doc.querySelector(`#sv-p${t} [data-sv-empty]`) as HTMLElement).hidden, `${p} 标签 ${t} 显示空状态`);
    }
    assert.ok((doc.querySelector('[data-sv-n]') as HTMLElement).hidden, `${p} 收藏数不能算成有`);
    assert.deepEqual(saved(win), []);
    assert.deepEqual(recent(win), []);
    assert.deepEqual(errors, []);
    win.close();
  }
  const deny = (w: any) => Object.defineProperty(w, 'localStorage', { get() { throw new w.DOMException('denied', 'SecurityError'); }, configurable: true });
  for (const p of ['/games/due-shift', '/ja/games/due-shift']) {
    // 先能读、开过一次抽屉，之后浏览器禁止访问
    const { win, doc, errors } = await run(p, { before: (w) => { w.localStorage.setItem('neko:saved', '["due-shift"]'); w.localStorage.setItem('neko:recent', '["swingverse"]'); } });
    const open = doc.querySelector('[data-sv-open]') as HTMLButtonElement;
    open.click();
    await settle();
    assert.equal(doc.querySelectorAll('#sv-p0 li').length, 1);
    (doc.querySelector('[data-sv-close]') as HTMLButtonElement).click();
    deny(win);
    open.click();
    await settle();
    const dlg = doc.querySelector('dialog.sv') as HTMLDialogElement;
    assert.ok(dlg.hasAttribute('open'), `${p} 拒绝访问时抽屉照常打开`);
    for (const t of [0, 1]) {
      (doc.querySelector(`#sv-t${t}`) as HTMLButtonElement).click();
      await settle();
      assert.equal(doc.querySelectorAll(`#sv-p${t} li`).length, 0);
      assert.ok(!(doc.querySelector(`#sv-p${t} [data-sv-empty]`) as HTMLElement).hidden, `${p} 拒绝访问时标签 ${t} 显示空状态`);
    }
    assert.deepEqual(errors, [], `${p} 不能抛错`);
    win.close();
    // 一进页面就被拒绝
    const z = await run(p, { before: deny });
    (z.doc.querySelector('[data-sv-open]') as HTMLButtonElement).click();
    await settle();
    assert.ok(z.doc.querySelector('dialog.sv')!.hasAttribute('open'));
    assert.ok(!(z.doc.querySelector('#sv-p0 [data-sv-empty]') as HTMLElement).hidden);
    assert.deepEqual(z.errors, []);
    z.win.close();
  }
});

test('主题脚本读写本机存储只走受保护的 raw / put，按 ID 查索引用无原型对象', () => {
  const code = themeJs.split('\n').filter((x) => !/^\s*\/\//.test(x));
  const uses = code.filter((x) => /localStorage|sessionStorage/.test(x));
  assert.deepEqual(uses.map((x) => x.trim().slice(0, 22)), ['function raw(k) { try ', 'function put(k, v) { t'], '直接读写 localStorage 的地方：改成调 raw(k) / put(k, v)（拒绝访问时不抛错）');
  assert.match(themeJs, /rows = Object\.create\(null\)/, '目录索引要用 Object.create(null)：普通对象会把 constructor、toString 当成游戏');
  assert.doesNotMatch(themeJs, /rows = \{\}/);
});
