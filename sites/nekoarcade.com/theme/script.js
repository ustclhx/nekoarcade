// 公共（事项 351）：轻量索引 /_d/catalog/<语言> 的读取和逐行校验（首页筛选和收藏抽屉共用，请求或校验失败不缓存，下次重新请求）、表单校验
var NK = (function () {
  var cache = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // 预览里页面在 /_preview/… 下面：引擎只改写了服务器渲染的地址，脚本拼的站内地址要自己过一遍（正式站没有这个函数，地址不变）
  var U = typeof window.__gfPreviewUrl === 'function' ? window.__gfPreviewUrl : function (u) { return u; };
  // 索引的每一行先校验，整份通过才用；不通过和请求失败一样
  var str = function (v) { return typeof v === 'string' && v !== ''; };
  var opt = function (v) { return v == null || typeof v === 'string'; };
  var site = function (v) { return typeof v === 'string' && /^\/(?![\/\\])/.test(v); };
  var web = function (v) { return typeof v === 'string' && /^https?:\/\//.test(v); };
  var tags = function (v) { return v == null || (Array.isArray(v) && v.every(str)); };
  // 排序和筛选要用的字段：数字的必须是有限数字，分数是能转成数字的字符串，日期是 YYYY-MM-DD
  var num = function (v) { return v == null || (typeof v === 'number' && isFinite(v)); };
  var score = function (v) { return v == null || v === '' || (typeof v === 'string' && isFinite(+v)); };
  var day = function (v) { return v == null || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)); };
  function valid(g) {
    return !!g && typeof g === 'object' && str(g.id) && str(g.no) && str(g.t) && (g.x ? web(g.h) : site(g.h)) &&
      (!g.c || site(g.c) || web(g.c)) && (!g.src || web(g.src)) && tags(g.g) && tags(g.mg) &&
      opt(g.a) && opt(g.m) && score(g.s) && opt(g.bs) && opt(g.b) && opt(g.cp) && opt(g.ext) && opt(g.srt) && day(g.d) &&
      num(g.pp) && num(g.pl) && num(g.on) && num(g.ph) && num(g.x) && num(g.dt) && num(g.cw) && num(g.ch);
  }
  function load(src) {
    if (!cache[src]) {
      var p = cache[src] = fetch(src, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (j) {
          var rows = Array.isArray(j) ? j : j && j.value;
          if (!Array.isArray(rows) || !rows.length || !rows.every(valid)) throw new Error('bad index');
          return rows;
        });
      p.catch(function () { if (cache[src] === p) delete cache[src]; });
    }
    return cache[src];
  }
  // 表单校验（投稿、赞助、联系页）：报错贴在字段下面，保留输入，聚焦第一个错误；提示文字按页面语言写在表单的 data-e-* 上
  function check(f, key) {
    var E = function (c) { return f.getAttribute('data-e-' + c) || f.getAttribute('data-e-other'); }, bad = null;
    Array.prototype.forEach.call(f.querySelectorAll('input:not([name=website]),select,textarea'), function (x) {
      if (x.type === 'radio') return;
      var val = String(x.value || '').trim(), t = '', old = x.parentNode.querySelector('.err');
      if (x.closest('[hidden]')) val = '';
      else if (x.required && !val) t = E('required');
      else if (val && x.hasAttribute('data-https') && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(val)) t = E('url');
      else if (val && x.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) t = E('bad_email');
      x.removeAttribute('aria-invalid');
      if (old) old.remove();
      if (!t) return;
      var p = document.createElement('p');
      p.className = 'err';
      p.id = 'err-' + key + '-' + x.name;
      p.textContent = t;
      x.setAttribute('aria-invalid', 'true');
      x.setAttribute('aria-describedby', p.id);
      x.after(p);
      if (!bad) bad = x;
    });
    if (bad) bad.focus();
    return !bad;
  }
  // 文案里的 {t} 换成游戏名：用回调，游戏名里的 $& 之类不被当成替换符号
  function tt(s, t) { return String(s).replace('{t}', function () { return t; }); }
  return { load: load, drop: function (src) { delete cache[src]; }, esc: esc, U: U, check: check, tt: tt };
})();
// 收藏和最近打开（事项 351 第 1B 批，英日；中文页没有抽屉模板，这段不跑）：只存在这个浏览器的 localStorage，不发请求、不进网址。
// 只记「点开始玩站内游戏」和「点外链去玩」（带 data-go 的按钮和链接），单纯打开详情页不记；外站游戏只说「打开过」。
// 两份都最多 50 条、去重；读出来先去重限长（坏 JSON、旧格式当空或取 id），索引读到后只留索引里还在的游戏。
// 索引按 ID 查用无原型对象（constructor、toString 这类名字不会被当成游戏）；读写本机存储只走 raw / put，浏览器拒绝访问时当空列表。
// 写不进去（隐私模式、空间满）就提示，不假装存好；收藏满了先提示，不挤掉旧的；
// 最近打开要挤掉一条之前先按索引去掉已下架的（没读过就读一次），真满了才挤掉最旧的一条并提示
(function () {
  var d = document, tpl = d.querySelector('template[data-sv]');
  if (!tpl) return;
  var KS = 'neko:saved', KR = 'neko:recent', MAX = +tpl.getAttribute('data-max') || 50;
  var T = function (k) { return tpl.getAttribute('data-t-' + k) || ''; };
  var opener = d.querySelector('[data-sv-open]'), BM = opener.querySelector('svg').outerHTML, esc = NK.esc;
  var dlg = null, tab = 0, rows = null, src = tpl.getAttribute('data-src'), toast = null, tt = 0;
  function raw(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function get(k) {
    var v = [], out = [];
    try { v = JSON.parse(raw(k) || '[]'); } catch (e) {}
    (Array.isArray(v) ? v : []).forEach(function (x) {
      var id = x && typeof x === 'object' ? x.id : x;
      if (typeof id === 'string' && id && out.indexOf(id) < 0 && (!rows || rows[id])) out.push(id);
    });
    return out.slice(0, MAX);
  }
  function index(r) { rows = Object.create(null); r.forEach(function (g) { if (g && typeof g.id === 'string') rows[g.id] = g; }); }
  function put(k, v) { try { var s = JSON.stringify(v); localStorage.setItem(k, s); return localStorage.getItem(k) === s; } catch (e) { return false; } }
  // 提示条：页面看得见时显示 6 秒后收起；页面转到后台（去外站玩开了新标签页）就停表，回到这一页重新完整显示 6 秒
  function later() { clearTimeout(tt); if (!d.hidden) tt = setTimeout(function () { toast.textContent = ''; }, 6000); }
  function say(t) {
    if (dlg && dlg.open) { q('[data-sv-msg]').textContent = t; return; }
    if (!toast) {
      toast = d.createElement('p'); toast.className = 'sv-toast'; toast.setAttribute('role', 'status'); d.body.appendChild(toast);
      d.addEventListener('visibilitychange', function () { if (toast.textContent) later(); });
    }
    toast.textContent = t;
    later();
  }
  function paint() {
    var s = get(KS), n = opener.querySelector('[data-sv-n]');
    Array.prototype.forEach.call(d.querySelectorAll('[data-save]'), function (b) {
      var on = s.indexOf(b.getAttribute('data-save')) >= 0;
      b.setAttribute('aria-pressed', String(on));
      if (b.hasAttribute('data-on')) b.textContent = b.getAttribute(on ? 'data-on' : 'data-off');
    });
    n.hidden = !s.length;
    n.textContent = s.length ? String(s.length) : '';
  }
  function save(s) { var ok = put(KS, s); if (!ok) say(T('fail')); paint(); return ok; }
  function toggle(id) {
    var s = get(KS), i = s.indexOf(id);
    if (i >= 0) { s.splice(i, 1); return save(s); }
    if (s.length < MAX) return save([id].concat(s));
    // 满了：还没读过索引的先读一次，去掉已下架的再算名额
    if (rows) { say(T('full').replace('{n}', MAX)); return false; }
    NK.load(src).then(function (r) {
      index(r);
      var c = get(KS);
      if (c.length >= MAX) { say(T('full').replace('{n}', MAX)); paint(); } else save([id].concat(c));
    }, function () { say(T('full').replace('{n}', MAX)); });
    return false;
  }
  function record(id) {
    var r = get(KR);
    // 要挤掉一条之前，先按索引去掉已下架的再算（没读过索引就读一次；读不到按现有的算）
    if (!rows && r.indexOf(id) < 0 && r.length >= MAX) { NK.load(src).then(function (x) { index(x); write(id); }, function () { write(id); }); return; }
    write(id);
  }
  function write(id) {
    var r = get(KR), full = r.indexOf(id) < 0 && r.length >= MAX;
    if (!put(KR, [id].concat(r.filter(function (x) { return x !== id; })).slice(0, MAX))) say(T('rfail'));
    else if (full) say(T('rfull').replace('{n}', MAX));
  }
  NK.has = function (id) { return get(KS).indexOf(id) >= 0; };
  NK.paint = paint;
  NK.bm = function (g) { return '<button type="button" class="bm" data-save="' + esc(g.id) + '" aria-pressed="' + NK.has(g.id) + '" aria-label="' + esc(NK.tt(T('card'), g.t)) + '"><span>' + BM + '</span></button>'; };
  d.addEventListener('click', function (e) {
    var t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    var b = t && t.closest('[data-save]');
    if (b) { e.preventDefault(); toggle(b.getAttribute('data-save')); return; }
    var g = t && t.closest('[data-go]');
    if (g) record(g.getAttribute('data-go'));
  });
  d.addEventListener('auxclick', function (e) { var g = e.button === 1 && e.target.closest && e.target.closest('[data-go]'); if (g) record(g.getAttribute('data-go')); });
  window.addEventListener('storage', function () { paint(); if (dlg && dlg.open) render(); });
  // 站内游戏：播放器进入 loading（点开始或直接点全屏）算一次启动，不只认开始按钮。页面上的重试按钮只重新加载详情页，下一次启动才记
  var stage = d.querySelector('[data-go-frame]'), was = '';
  if (stage && window.MutationObserver) new MutationObserver(function () {
    var now = stage.getAttribute('data-gf-state') || '';
    if (now === 'loading' && was !== 'loading') record(stage.getAttribute('data-go-frame'));
    was = now;
  }).observe(stage, { attributes: true, attributeFilter: ['data-gf-state'] });
  paint();
  // 抽屉：第一次打开才从模板生成；卡片信息读首页同一份轻量索引，只在打开抽屉、列表不空时才请求
  function q(s) { return dlg.querySelector(s); }
  function tabs() { return dlg.querySelectorAll('[role=tab]'); }
  function item(g) {
    var ext = g.x ? ' target="_blank" rel="noopener" data-go="' + esc(g.id) + '"' : '', c = g.c && NK.U(g.c);
    return '<li class="sv-i" data-id="' + esc(g.id) + '"><a class="sv-a" href="' + esc(g.x ? g.h : NK.U(g.h)) + '"' + ext + '>' +
      (c ? '<img src="' + esc(c) + '" alt="' + esc(NK.tt(T('alt'), g.t)) + '" aria-hidden="true" width="60" height="46" loading="lazy" decoding="async">' : '<span class="ph"></span>') +
      '<span><b>' + esc(g.t) + '</b><small>' + esc(g.on ? T('on') : T('off') + ' ↗') + '</small></span></a>' +
      (tab ? '' : '<button type="button" class="bm sv-rm" data-rm="' + esc(g.id) + '" aria-label="' + esc(NK.tt(T('remove'), g.t)) + '"><span>' + BM + '</span></button>') + '</li>';
  }
  function render() {
    var ids = get(tab ? KR : KS), ns = get(KS).length, panel = dlg.querySelectorAll('[role=tabpanel]')[tab];
    // 读到索引后把已下架、重复的从存储里清掉（数量、空状态、剩余名额都按清理后的算）
    if (rows) [KS, KR].forEach(function (k) { var c = get(k), v = raw(k); if (v != null && JSON.stringify(c) !== v) put(k, c); });
    if (rows) paint();
    var list = panel.querySelector('[data-sv-list]'), load = q('[data-sv-load]'), err = q('[data-sv-err]');
    q('[data-sv-c]').textContent = ns ? ' (' + ns + ')' : '';
    q('[data-sv-clr]').hidden = !ids.length || !tab || !q('[data-sv-confirm]').hidden;
    panel.querySelector('[data-sv-empty]').hidden = !!ids.length;
    err.hidden = true;
    load.hidden = true;
    if (!ids.length) { list.innerHTML = ''; return; }
    if (!rows) {
      load.hidden = false;
      NK.load(src).then(function (r) { index(r); render(); }, function () { load.hidden = true; err.hidden = false; });
      return;
    }
    list.innerHTML = ids.map(function (id) { return item(rows[id]); }).join('');
  }
  function confirm(on) {
    q('[data-sv-confirm]').hidden = !on;
    q('[data-sv-clr]').hidden = on || !tab || !get(KR).length;
    if (on) q('[data-sv-no]').focus();
  }
  function pick(i) {
    tab = i;
    Array.prototype.forEach.call(tabs(), function (b, j) { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
    Array.prototype.forEach.call(dlg.querySelectorAll('[role=tabpanel]'), function (p, j) { p.hidden = i !== j; });
    confirm(false);
    render();
  }
  function build() {
    dlg = tpl.content.firstElementChild.cloneNode(true);
    d.body.appendChild(dlg);
    var cat = d.querySelector('.foot .cat');
    if (cat) q('.empty .cat').innerHTML = cat.innerHTML;
    Array.prototype.forEach.call(tabs(), function (b, i) {
      b.addEventListener('click', function () { pick(i); });
      b.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!k) return;
        e.preventDefault();
        pick((i + k + 2) % 2);
        tabs()[tab].focus();
      });
    });
    q('[data-sv-close]').addEventListener('click', function () { dlg.close(); });
    // Tab / Shift+Tab 在抽屉的头尾循环，焦点不离开抽屉
    dlg.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(dlg.querySelectorAll('button,a[href],input,[tabindex]'), function (x) { return x.tabIndex >= 0 && !x.disabled && !x.closest('[hidden]'); });
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey ? d.activeElement === first || !dlg.contains(d.activeElement) : d.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    });
    // 点抽屉外面的遮罩关闭（按坐标判断，抽屉里的空白处不算）
    dlg.addEventListener('click', function (e) {
      if (e.target !== dlg) return;
      var r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
    dlg.addEventListener('close', function () { q('[data-sv-msg]').textContent = ''; opener.focus(); });
    q('[data-sv-retry]').addEventListener('click', render);
    q('[data-sv-clear]').addEventListener('click', function () { confirm(true); });
    q('[data-sv-no]').addEventListener('click', function () { confirm(false); q('[data-sv-clear]').focus(); });
    q('[data-sv-yes]').addEventListener('click', function () {
      if (!put(KR, [])) { say(T('fail')); return; }
      confirm(false);
      render();
      tabs()[1].focus();
    });
    // 从收藏里移除：焦点落到下一项的移除按钮，没有下一项就回到标签
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-rm]');
      if (!b) return;
      var next = b.closest('li').nextElementSibling, nid = next && next.getAttribute('data-id'), f = null;
      if (!toggle(b.getAttribute('data-rm'))) return;
      render();
      Array.prototype.forEach.call(dlg.querySelectorAll('[data-rm]'), function (x) { if (x.getAttribute('data-rm') === nid) f = x; });
      (f || tabs()[0]).focus();
    });
  }
  opener.addEventListener('click', function () {
    if (!dlg) build();
    q('[data-sv-msg]').textContent = '';
    pick(tab);
    dlg.showModal();
    tabs()[tab].focus();
  });
})();
// 首页「随机玩一个」：从站内能玩的详情页里随机挑一个（没有脚本时去链接里写的那一个）
(function () {
  var a = document.querySelector('[data-random]');
  if (!a) return;
  var list = a.getAttribute('data-random').split(' ').filter(Boolean);
  if (!list.length) return;
  a.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    location.href = list[Math.floor(Math.random() * list.length)];
  });
})();
// 游戏加载失败：游戏在别的网站，跨站拿不到加载出错的信号，只在断网时（点开始时已断网，或加载中断网）显示失败和重试
(function () {
  var stage = document.querySelector('[data-gf-frame]');
  var fail = stage && stage.querySelector('[data-fail]');
  if (!fail) return;
  function show() { fail.hidden = false; }
  var play = stage.querySelector('[data-gf-play]');
  if (play) play.addEventListener('click', function () { if (navigator.onLine === false) show(); });
  window.addEventListener('offline', function () { if (stage.getAttribute('data-gf-state') === 'loading') show(); });
  fail.querySelector('[data-retry]').addEventListener('click', function () { location.reload(); });
})();
(function () {
  var box = document.querySelector('[data-rate]');
  if (!box) return;
  var id = box.getAttribute('data-rate');
  var msg = box.querySelector('[data-rate-msg]');
  var stars = Array.prototype.slice.call(box.querySelectorAll('[data-star]'));
  var cat = box.querySelector('[data-rate-cat]');
  function paint(n) { if (cat) cat.setAttribute('data-state', n > 0 ? 'wink' : 'idle'); stars.forEach(function (b) { var on = +b.getAttribute('data-star') <= n; b.classList.toggle('on', on); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', on && +b.getAttribute('data-star') === n ? 'true' : 'false'); }); }
  function show(q) {
    if (!q || !q.total) { msg.textContent = msg.getAttribute('data-none'); return; }
    var sum = 0; for (var k in q.counts) sum += (+k) * q.counts[k];
    var avg = (sum / q.total).toFixed(1);
    msg.textContent = msg.getAttribute('data-avg').replace('{avg}', avg).replace('{n}', q.total);
    if (q.mine) paint(+q.mine);
  }
  function sdk(cb) {
    if (window.GFS) return cb(window.GFS);
    window.addEventListener('load', function () { if (window.GFS) cb(window.GFS); });
  }
  msg.textContent = msg.getAttribute('data-none');
  sdk(function (G) {
    G.tally('ratings', 'all').then(function (r) {
      var list = (r && (r.questions || r.items || r.fields)) || r || {};
      var q = list[id] || (Array.isArray(list) ? list.filter(function (x) { return x && (x.field === id || x.id === id); })[0] : null);
      if (q) show(q);
    }).catch(function () {});
    stars.forEach(function (b) {
      b.addEventListener('click', function () {
        var n = b.getAttribute('data-star');
        paint(+n);
        G.pick('ratings', 'all', id, n).then(function (q) { show(q); }).catch(function (e) {
          msg.textContent = e && e.queued ? msg.getAttribute('data-thanks') : msg.getAttribute('data-fail');
        });
      });
    });
  });
})();
// 手机顶部标签栏：选中的那一项完整露出且不被渐隐盖住；右边还有内容时才显示渐隐
(function () {
  var row = document.querySelector('.tabs-row');
  if (!row) return;
  var placed = false;
  // 渐隐宽度和样式里的遮罩一致：中文 28，英日 40
  var F = row.matches(':lang(zh)') ? 28 : 40;
  function fadeOnly() { row.classList.toggle('tabs-fade', row.scrollLeft + row.clientWidth < row.scrollWidth - 1); }
  // Vibe coded 入口：样式里默认收起（脚本没跑时首屏不露半截），脚本跑了就显示；放不下时标签栏可横滑，右边渐隐提示还有内容
  var vibe = row.querySelector('.tab-vibe');
  if (vibe) vibe.classList.add('tab-fit');
  function update() {
    var cur = row.querySelector('[aria-current]');
    var more = function () { return row.scrollLeft + row.clientWidth < row.scrollWidth - 1; };
    if (cur && !placed) {
      var r = row.getBoundingClientRect(), c = cur.getBoundingClientRect();
      if (c.left < r.left) row.scrollLeft -= r.left - c.left;
      else if (c.right > r.right - (more() ? F : 0)) row.scrollLeft += c.right - (r.right - (more() ? F : 0));
    }
    fadeOnly();
  }
  // 只在首次定位时把选中项滚进视野；用户自己滚动之后，加载完成、字体就绪、窗口变化都只重判渐隐
  update();
  var touched = function () { placed = true; };
  row.addEventListener('touchstart', touched, { passive: true });
  row.addEventListener('wheel', touched, { passive: true });
  row.addEventListener('pointerdown', touched, { passive: true });
  row.addEventListener('keydown', touched);
  row.addEventListener('scroll', fadeOnly, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
})();
// 首页搜索和筛选（事项 351）：全部是页面里的状态，不改地址栏；全库索引只在第一次用搜索、开关或筛选时读一次
(function () {
  var box = document.querySelector('[data-tb]');
  if (!box) return;
  var d = document, src = box.getAttribute('data-tb');
  var tb = box.querySelector('.tb'), qWrap = box.querySelector('.tb-q'), q = box.querySelector('[data-q]');
  var clearB = box.querySelector('[data-clear]'), doneB = box.querySelector('[data-done]');
  var openB = box.querySelector('[data-open]'), panel = box.querySelector('[data-panel]'), bd = box.querySelector('.tb-bd'), nBadge = box.querySelector('[data-n]');
  var st = box.querySelector('[data-st]'), cnt = box.querySelector('[data-count]'), err = box.querySelector('[data-err]');
  var sel = {};
  Array.prototype.forEach.call(box.querySelectorAll('[data-s]'), function (s) { sel[s.getAttribute('data-s')] = s; });
  var gridH = d.getElementById('grid-h'), sec = gridH && gridH.parentNode, grid = sec && sec.querySelector('.grid');
  if (!grid) return;
  var pag = sec.querySelector('.pagination'), orig = grid.innerHTML, moreP = null;
  var wide = window.matchMedia('(min-width:1100px)');
  var state = { q: '', on: false, ph: false, m: '', g: '', o: '' };
  var data = null, list = [], shown = 0, composing = false, timer = 0;
  var T = function (k) { return box.getAttribute('data-t-' + k) || ''; };
  var pawEl = d.querySelector('.card .paw'), PAW = pawEl ? pawEl.outerHTML : '';
  var label = {};
  ['m', 'g'].forEach(function (k) { Array.prototype.forEach.call(sel[k].options, function (o) { if (o.value) label[o.value] = o.textContent; }); });
  var esc = NK.esc, U = NK.U;
  function norm(s) { s = String(s || ''); try { s = s.normalize('NFKC'); } catch (e) {} return s.toLowerCase(); }
  // 和 partials/card.html 同一个结构（书签按钮 NK.bm，直接外跳的卡片带 data-go）
  function card(g) {
    g = Object.assign({}, g, { h: g.x ? g.h : U(g.h), c: g.c && U(g.c) });
    var ext = g.x ? ' target="_blank" rel="noopener" data-go="' + esc(g.id) + '"' : '';
    return '<article class="card"><a class="card-shot" href="' + esc(g.h) + '"' + ext + ' tabindex="-1" aria-hidden="true">' +
      (g.c ? '<img' + (g.cp ? ' class="pos-' + esc(g.cp) + '"' : '') + ' src="' + esc(g.c) + '" alt="' + esc(NK.tt(T('alt'), g.t)) + '" width="' + (g.cw || 630) + '" height="' + (g.ch || 500) + '" loading="lazy" decoding="async">' : '<span class="ph"><span class="ph-no">No.' + esc(g.no) + '</span><span class="ph-t">' + esc(g.t) + '</span></span>') +
      '</a>' + (NK.bm ? NK.bm(g) : '') + '<p class="no"><span class="px">No.' + esc(g.no) + '</span>' + (g.s ? '<b title="' + esc(T('score')) + '">' + esc(g.s) + '</b>' : '') + '</p>' +
      '<div class="card-no px">No.' + esc(g.no) + '</div>' +
      '<h3 class="card-title"><a href="' + esc(g.h) + '" title="' + esc(g.t) + '"' + ext + '><span>' + esc(g.t) + '</span>' + (g.x ? ' <span class="ext" aria-label="' + esc(g.ext) + '">↗</span>' : '') + '</a></h3>' +
      '<p class="tags"><span class="tg' + (g.on ? ' tg-on"><span class="tg-l">' + esc(T('on')) + '</span>' : g.dt ? '"><span class="tg-l" aria-hidden="true">' + esc(T('off')) + '<i> ↗</i></span><span class="sr">' + esc(T('off-sr')) + '</span>' : '"><span class="tg-l">' + esc(T('off')) + '</span>') + '</span>' +
      (g.ph ? '<span class="tg tg-ph"><span class="tg-l">' + esc(T('phone')) + '</span></span>' : '') + '</p>' +
      '<div class="card-author">' + esc(g.a) + (g.x ? ' · ' + esc(g.ext) : '') + '</div><div class="card-model">' + esc(g.m) + '</div>' +
      '<div class="card-basis">' + (g.s ? PAW : '') + esc(g.bs) + '</div>' +
      (g.src ? '<p class="card-src"><a href="' + esc(g.src) + '" target="_blank" rel="noopener nofollow">' + esc(g.srt) + ' ↗</a></p>' : '') +
      '<p class="card-blurb">' + esc(g.b) + '</p></article>';
  }
  function hay(g) {
    if (g._k == null) g._k = norm([g.t, g.a, g.m].concat((g.g || []).map(function (x) { return label[x] || x; }), (g.mg || []).map(function (x) { return label[x] || x; })).join(' '));
    return g._k;
  }
  var byScore = function (a, b) { return (b.pl ? 1 : 0) - (a.pl ? 1 : 0) || (+b.s || 0) - (+a.s || 0) || (b.pp || 0) - (a.pp || 0) || (a.no < b.no ? -1 : a.no > b.no ? 1 : 0); };
  var byNew = function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : a.no < b.no ? 1 : a.no > b.no ? -1 : 0; };
  function active() { return !!(state.q || state.on || state.ph || state.m || state.g || state.o); }
  // 索引读取和校验在 NK.load：失败不缓存，界面保持静态卡片和分页，可以重试
  function load() {
    if (data) return Promise.resolve(data);
    return NK.load(src).then(function (rows) { data = rows; return rows; });
  }
  function compute() {
    var words = norm(state.q).split(/\s+/).filter(Boolean);
    var out = data.filter(function (g) {
      if ((state.on && !g.on) || (state.ph && !g.ph)) return false;
      if (state.m && (g.mg || []).indexOf(state.m) < 0) return false;
      if (state.g && (g.g || []).indexOf(state.g) < 0) return false;
      for (var i = 0; i < words.length; i++) if (hay(g).indexOf(words[i]) < 0) return false;
      return true;
    });
    if (state.o === 'top') out.sort(byScore); else if (state.o === 'new') out.sort(byNew);
    return out;
  }
  function more() {
    var from = shown;
    shown = Math.min(list.length, shown + 48);
    grid.insertAdjacentHTML('beforeend', list.slice(from, shown).map(card).join(''));
    if (moreP) { moreP.remove(); moreP = null; }
    if (shown < list.length) {
      moreP = box.querySelector('template[data-more]').content.firstElementChild.cloneNode(true);
      grid.after(moreP);
      moreP.querySelector('button').addEventListener('click', function () {
        var first = more();
        if (first) first.focus();
      });
    }
    var cards = grid.querySelectorAll('.card-title a');
    return from ? cards[from] : null;
  }
  function render() {
    var on = active();
    st.hidden = !on || !data;
    if (pag) pag.hidden = on && !!data;
    if (moreP) { moreP.remove(); moreP = null; }
    // 恢复静态卡片时按当前本机收藏重新画书签（静态卡片的 HTML 是页面打开时的状态）
    if (!on || !data) { if (grid.getAttribute('data-filtered')) { grid.innerHTML = orig; grid.removeAttribute('data-filtered'); if (NK.paint) NK.paint(); } return; }
    list = compute();
    cnt.textContent = list.length === 1 ? T('count-one') : T('count').replace('{n}', list.length);
    grid.setAttribute('data-filtered', '1');
    grid.innerHTML = '';
    shown = 0;
    if (!list.length) {
      var none = box.querySelector('template[data-none]').content.firstElementChild.cloneNode(true);
      var cat = d.querySelector('.foot .cat');
      if (cat) none.querySelector('.cat').innerHTML = cat.innerHTML;
      none.querySelector('[data-reset]').addEventListener('click', reset);
      grid.appendChild(none);
      return;
    }
    more();
  }
  function badge() {
    var n = (state.m ? 1 : 0) + (state.g ? 1 : 0) + (state.o ? 1 : 0);
    nBadge.hidden = !n;
    nBadge.textContent = n ? String(n) : '';
  }
  function update() {
    badge();
    if (!active()) { render(); return; }
    // 请求失败和渲染失败一样：丢掉已完成的请求和数据，重试时重新请求
    var fail = function () { data = null; NK.drop(src); err.hidden = false; render(); };
    err.hidden = true;
    load().then(function () { try { render(); } catch (e) { fail(); } }, fail);
  }
  function reset() {
    state = { q: '', on: false, ph: false, m: '', g: '', o: '' };
    q.value = '';
    clearB.hidden = true;
    Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (b) { b.setAttribute('aria-pressed', 'false'); });
    for (var k in sel) sel[k].value = '';
    update();
  }
  // 搜索：输入法组字时不刷新，组字中的回车也不算完成
  function onInput() {
    if (composing) return;
    clearB.hidden = !q.value;
    clearTimeout(timer);
    timer = setTimeout(function () { state.q = q.value.trim(); update(); }, 120);
  }
  function done() { tb.classList.remove('searching'); q.blur(); }
  q.addEventListener('focus', function () { load().catch(function () {}); if (!wide.matches) tb.classList.add('searching'); });
  q.addEventListener('input', onInput);
  q.addEventListener('compositionstart', function () { composing = true; });
  q.addEventListener('compositionend', function () { composing = false; onInput(); });
  q.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing || composing || e.keyCode === 229) return;
    e.preventDefault();
    clearTimeout(timer);
    state.q = q.value.trim();
    update();
    done();
  });
  qWrap.addEventListener('focusout', function (e) { if (!qWrap.contains(e.relatedTarget)) tb.classList.remove('searching'); });
  doneB.addEventListener('click', done);
  clearB.addEventListener('click', function () { q.value = ''; clearB.hidden = true; state.q = ''; update(); q.focus(); });
  Array.prototype.forEach.call(box.querySelectorAll('[data-f]'), function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-f');
      state[k] = !state[k];
      b.setAttribute('aria-pressed', String(state[k]));
      update();
    });
  });
  box.querySelector('[data-reset]').addEventListener('click', reset);
  box.querySelector('[data-retry]').addEventListener('click', function () { err.hidden = true; update(); });
  // 桌面：筛选项在同一行，选了就生效；手机：底部面板，「结果を見る」才生效，关掉就放弃没应用的改动
  for (var k in sel) sel[k].addEventListener('change', function () {
    if (!wide.matches) return;
    state.m = sel.m.value; state.g = sel.g.value; state.o = sel.o.value;
    update();
  });
  function focusables() { return Array.prototype.filter.call(panel.querySelectorAll('button,select,a[href]'), function (x) { return x.offsetParent !== null; }); }
  function trap(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function open() {
    load().catch(function () {});
    panel.classList.add('open');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    bd.hidden = false;
    openB.setAttribute('aria-expanded', 'true');
    d.addEventListener('keydown', trap);
    sel.m.focus();
  }
  function close(apply) {
    if (apply) { state.m = sel.m.value; state.g = sel.g.value; state.o = sel.o.value; }
    else { sel.m.value = state.m; sel.g.value = state.g; sel.o.value = state.o; }
    panel.classList.remove('open');
    panel.removeAttribute('role');
    panel.removeAttribute('aria-modal');
    bd.hidden = true;
    openB.setAttribute('aria-expanded', 'false');
    d.removeEventListener('keydown', trap);
    openB.focus();
    if (apply) update();
  }
  openB.addEventListener('click', open);
  Array.prototype.forEach.call(box.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', function () { close(false); }); });
  box.querySelector('[data-apply]').addEventListener('click', function () { close(true); });
  box.querySelector('[data-preset]').addEventListener('click', function () { for (var k in sel) sel[k].value = ''; });
  wide.addEventListener('change', function () { if (panel.classList.contains('open')) close(false); tb.classList.remove('searching'); });
})();
// 掲載徽章：衬底切换、复制代码（复制不了就选中代码让人手动复制）
(function () {
  Array.prototype.forEach.call(document.querySelectorAll('[data-badge]'), function (bk) {
    var prev = bk.querySelector('.bk-prev');
    var bgs = bk.querySelectorAll('[data-bg-set]');
    Array.prototype.forEach.call(bgs, function (b) {
      b.addEventListener('click', function () {
        prev.setAttribute('data-bg', b.getAttribute('data-bg-set'));
        Array.prototype.forEach.call(bgs, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
    });
    // 代码框平时收起（没有脚本时一直露着，可以手动复制）；复制失败才展开对应的那个并选中。
    // 成功提示在被点的按钮旁边；失败提示在两个按钮下方占一整行（.bk-err）
    var codes = {}, bad = bk.querySelector('[data-bk-err]');
    Array.prototype.forEach.call(bk.querySelectorAll('[data-code]'), function (c) { codes[c.getAttribute('data-code')] = c; c.hidden = true; });
    Array.prototype.forEach.call(bk.querySelectorAll('[data-copy]'), function (b) {
      var code = codes[b.getAttribute('data-copy')], ta = code.querySelector('textarea'), msg = b.nextElementSibling, t = 0;
      // 失败时两个按钮旁的「已复制」都清掉（先复制 HTML 成功、再复制 Markdown 失败，不留 HTML 那条）
      function fail() { clearTimeout(t); Array.prototype.forEach.call(bk.querySelectorAll('[data-copy]'), function (x) { x.nextElementSibling.textContent = ''; }); bad.textContent = bk.getAttribute('data-fail'); bad.hidden = false; code.hidden = false; ta.focus(); ta.select(); }
      function ok() { bad.hidden = true; msg.textContent = bk.getAttribute('data-ok'); clearTimeout(t); t = setTimeout(function () { msg.textContent = ''; }, 4000); }
      b.addEventListener('click', function () {
        if (!navigator.clipboard) return fail();
        navigator.clipboard.writeText(ta.value).then(ok, fail);
      });
    });
  });
})();
// 投稿和赞助咨询：自己的表单调引擎工单（GF.ticket.send），提示按页面语言写在表单的 data-e-* 上
(function () {
  var d = document, ready = function () { return !!(window.GF && GF.ticket && typeof GF.ticket.send === 'function'); };
  Array.prototype.forEach.call(document.querySelectorAll('form[data-sub]'), function (f) {
    var kind = f.getAttribute('data-sub'), msg = f.querySelector('[data-msg]'), btn = f.querySelector('[type=submit]'), text = btn.textContent, busy = false;
    var done = document.querySelector('[data-done-for="' + kind + '"]');
    var E = function (c) { return f.getAttribute('data-e-' + c) || f.getAttribute('data-e-other'); };
    var v = function (n) { var x = f.elements[n]; return x ? String(x.value || '').trim() : ''; };
    // 嵌入授权：选了允许才露出嵌入地址；禁止嵌入的平台只能外链
    var yes = f.querySelector('[data-embed-yes]'), embedUrl = f.querySelector('[data-embed-url]'), blocked = f.querySelector('[data-embed-blocked]');
    function embedState() {
      if (!yes) return;
      var host = '';
      try { host = new URL(v('url')).hostname.replace(/^www\./, ''); } catch (e) {}
      var no = /(^|\.)(spawn\.co|swingverse\.app)$/.test(host);
      yes.hidden = no;
      blocked.hidden = !no;
      if (no) f.elements.embed[0].checked = true;
      embedUrl.hidden = no || f.elements.embed.value !== 'yes';
    }
    if (yes) { f.elements.url.addEventListener('input', embedState); Array.prototype.forEach.call(f.elements.embed, function (r) { r.addEventListener('change', embedState); }); }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      msg.textContent = '';
      if (!NK.check(f, kind)) return;
      var subject, body, name = '';
      if (kind === 'submit') {
        var allow = f.elements.embed.value === 'yes' && !yes.hidden;
        subject = '[Submit] ' + v('title');
        body = ['Game title: ' + v('title'), 'Game URL: ' + v('url'), 'AI tools: ' + v('ai'), 'Genre: ' + (v('genre') || '-'), 'Creator: ' + v('creator'), 'Creator URL: ' + (v('creator_url') || '-'),
          'Embed: ' + (allow ? 'creator allows embedding' : 'link only') + (allow && v('embed_url') ? ' (' + v('embed_url') + ')' : ''), 'Page: ' + location.pathname].join('\n');
        name = v('creator');
      } else {
        subject = '[Sponsor] ' + v('product');
        body = ['Type: ' + v('type'), 'Product: ' + v('product'), 'Website: ' + v('url'), 'Notes: ' + (v('notes') || '-'), 'Page: ' + location.pathname].join('\n');
      }
      if (!ready()) { msg.textContent = wait ? wait.textContent : E('other'); return; }
      busy = true;
      btn.disabled = true;
      btn.textContent = f.getAttribute('data-sending');
      GF.ticket.send({ subject: subject.slice(0, 120), text: body, email: v('email'), name: name, website: v('website') }).then(function () {
        f.reset();
        embedState();
        f.hidden = true;
        done.hidden = false;
        done.focus();
      }, function (x) {
        msg.textContent = E(x && x.code);
      }).then(function () { busy = false; btn.disabled = false; btn.textContent = text; });
    });
    // 工单脚本（引擎的 GF.ticket）装好之前按钮保持禁用、显示等待提示；没有脚本时表单也就提交不了，内容不会进地址栏
    var wait = f.querySelector('[data-wait]');
    function arm() {
      if (!ready()) return false;
      btn.disabled = false;
      if (wait) wait.hidden = true;
      return true;
    }
    if (!arm()) window.addEventListener('load', arm);
    // 赞助：先只露说明和「打开咨询表单」，点开才出表单
    // （展开用 <details>，没有脚本也能打开，打开后能看到等待提示；有脚本时展开就把焦点放到第一项）
    var opener = f.closest('[data-sponsor-open]');
    if (opener) opener.addEventListener('toggle', function () {
      if (!opener.open) return;
      var first = f.querySelector('select,input:not([name=website]),textarea');
      if (first) first.focus();
    });
    var again = done && done.querySelector('[data-again]');
    if (again) again.addEventListener('click', function () { done.hidden = true; f.hidden = false; f.elements.title.focus(); });
  });
})();
// 详情页「复制链接」（英日）：成功就地把按钮换成「已复制」，失败在按钮下方整行露出链接并选中，让人手动复制
(function () {
  var b = document.querySelector('[data-copy-link]');
  if (!b) return;
  var box = b.closest('.sh'), bad = box.querySelector('[data-copy-fail]'), sr = box.querySelector('[data-copy-msg]'), text = b.textContent, t = 0;
  function fail() { var i = bad.querySelector('input'); clearTimeout(t); b.textContent = text; bad.hidden = false; sr.textContent = bad.querySelector('span').textContent; i.focus(); i.select(); }
  b.addEventListener('click', function () {
    if (!navigator.clipboard) return fail();
    navigator.clipboard.writeText(b.getAttribute('data-copy-link')).then(function () {
      bad.hidden = true;
      b.textContent = sr.textContent = b.getAttribute('data-ok');
      clearTimeout(t);
      t = setTimeout(function () { b.textContent = text; sr.textContent = ''; }, 2500);
    }, fail);
  });
})();
// 联系页（英日，表单带 data-v）：留空和邮箱格式自己检查，提示按页面语言、贴在字段下面；没过就拦下，不交给引擎的工单脚本（它只有中英文提示）
document.addEventListener('submit', function (e) {
  var f = e.target;
  if (f.matches && f.matches('form[data-gf-ticket][data-v]') && !NK.check(f, 'ticket')) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
