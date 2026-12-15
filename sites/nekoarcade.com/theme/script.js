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
  function fadeOnly() { row.classList.toggle('tabs-fade', row.scrollLeft + row.clientWidth < row.scrollWidth - 1); }
  function update() {
    var cur = row.querySelector('[aria-current]');
    var more = function () { return row.scrollLeft + row.clientWidth < row.scrollWidth - 1; };
    if (cur && !placed) {
      var r = row.getBoundingClientRect(), c = cur.getBoundingClientRect();
      if (c.left < r.left) row.scrollLeft -= r.left - c.left;
      else if (c.right > r.right - (more() ? 28 : 0)) row.scrollLeft += c.right - (r.right - (more() ? 28 : 0));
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
