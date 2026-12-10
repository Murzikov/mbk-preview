/* Карта скважин: canvas, без внешних API.
   Данные: window.MBK_DEPTHS (точки), window.MBK_ZONES (тарифные зоны).
   Клик по карте: ближайшая скважина + тариф района + оценка стоимости. */
(function () {
  'use strict';

  var MIN_TOTAL = 112000; // минимальная стоимость заказа из логики калькулятора

  function initMap(root) {
    var canvas = root.querySelector('canvas');
    var result = root.querySelector('.map-result');
    var hint = root.querySelector('.map-hint');
    if (!canvas || !window.MBK_DEPTHS) return;

    var pts = window.MBK_DEPTHS.points;
    var zones = window.MBK_ZONES || [];
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Кадр по зонам обслуживания: карта показывает, где компания работает.
    // Точки вне кадра просто не рисуются - иначе рабочая география
    // сжимается в угол разбросанными скважинами.
    var minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    var framed = false;
    for (var zi = 0; zi < zones.length; zi++) {
      var zp = zones[zi].polygon || [];
      for (var ri = 0; ri < zp.length; ri++) {
        for (var vi = 0; vi < zp[ri].length; vi++) {
          var lo = zp[ri][vi][0], la = zp[ri][vi][1];
          if (la < minLat) minLat = la;
          if (la > maxLat) maxLat = la;
          if (lo < minLon) minLon = lo;
          if (lo > maxLon) maxLon = lo;
          framed = true;
        }
      }
    }
    if (!framed) {
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (p[0] < minLat) minLat = p[0];
        if (p[0] > maxLat) maxLat = p[0];
        if (p[1] < minLon) minLon = p[1];
        if (p[1] > maxLon) maxLon = p[1];
      }
    }
    // немного воздуха
    var padLat = (maxLat - minLat) * 0.05, padLon = (maxLon - minLon) * 0.05;
    minLat -= padLat; maxLat += padLat; minLon -= padLon; maxLon += padLon;

    var kLon = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180);

    var W, H, dpr;
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = canvas.clientWidth || canvas.parentElement.clientWidth;
      var ratio = ((maxLat - minLat) / ((maxLon - minLon) * kLon)) || 0.8;
      var h = Math.max(320, Math.round(w * Math.min(Math.max(ratio, 0.62), 1.05)));
      canvas.style.height = h + 'px';
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      W = canvas.width; H = canvas.height;
    }

    function px(lat, lon) {
      var x = ((lon - minLon) * kLon) / ((maxLon - minLon) * kLon) * W;
      var y = (1 - (lat - minLat) / (maxLat - minLat)) * H;
      return [x, y];
    }

    var ctx = canvas.getContext('2d');
    var styles = getComputedStyle(document.documentElement);
    var C_INK = (styles.getPropertyValue('--ink') || '#14161A').trim();
    var C_BRAND = (styles.getPropertyValue('--brand') || '#EF3D35').trim();
    var C_LINE = (styles.getPropertyValue('--line') || '#E3E6EA').trim();

    var picked = null;     // [lat, lon]
    var nearest = [];      // индексы подсвеченных точек
    var progress = reduced ? 1 : 0;

    function draw() {
      ctx.clearRect(0, 0, W, H);

      // зоны обслуживания: мягкая заливка + читаемый контур
      ctx.lineWidth = dpr;
      for (var z = 0; z < zones.length; z++) {
        var poly = zones[z].polygon || [];
        for (var r = 0; r < poly.length; r++) {
          var ring = poly[r];
          ctx.beginPath();
          for (var v = 0; v < ring.length; v++) {
            var q = px(ring[v][1], ring[v][0]);
            if (v === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(20, 22, 26, 0.035)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 22, 26, 0.22)';
          ctx.stroke();
        }
      }

      // точки скважин: волна с юга на север
      var rDot = Math.max(1.7 * dpr, 1.8);
      var shown = Math.floor(pts.length * progress);
      ctx.fillStyle = C_INK;
      ctx.globalAlpha = 0.5;
      for (var i2 = 0; i2 < shown; i2++) {
        var pt = px(pts[i2][0], pts[i2][1]);
        if (pt[0] < -4 || pt[0] > W + 4 || pt[1] < -4 || pt[1] > H + 4) continue;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], rDot, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // подсвеченные ближайшие
      if (nearest.length) {
        ctx.fillStyle = C_BRAND;
        for (var n = 0; n < nearest.length; n++) {
          var np = px(pts[nearest[n]][0], pts[nearest[n]][1]);
          ctx.beginPath();
          ctx.arc(np[0], np[1], rDot * 2.1, 0, 6.2832);
          ctx.fill();
        }
      }

      // выбранная точка
      if (picked) {
        var c = px(picked[0], picked[1]);
        ctx.strokeStyle = C_BRAND;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.arc(c[0], c[1], 9 * dpr, 0, 6.2832);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(c[0] - 14 * dpr, c[1]); ctx.lineTo(c[0] - 5 * dpr, c[1]);
        ctx.moveTo(c[0] + 5 * dpr, c[1]); ctx.lineTo(c[0] + 14 * dpr, c[1]);
        ctx.moveTo(c[0], c[1] - 14 * dpr); ctx.lineTo(c[0], c[1] - 5 * dpr);
        ctx.moveTo(c[0], c[1] + 5 * dpr); ctx.lineTo(c[0], c[1] + 14 * dpr);
        ctx.stroke();
      }
    }

    function animateIn() {
      if (reduced) { progress = 1; draw(); return; }
      var t0 = null;
      function frame(t) {
        if (!t0) t0 = t;
        progress = Math.min((t - t0) / 1400, 1);
        // мягкое замедление
        var e = 1 - Math.pow(1 - progress, 3);
        progress = e;
        draw();
        if (e < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    // точка в кольце
    function inRing(lon, lat, ring) {
      var ins = false;
      for (var i3 = 0, j = ring.length - 1; i3 < ring.length; j = i3++) {
        var xi = ring[i3][0], yi = ring[i3][1], xj = ring[j][0], yj = ring[j][1];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins;
      }
      return ins;
    }

    function findZone(lat, lon) {
      for (var z = 0; z < zones.length; z++) {
        var poly = zones[z].polygon || [];
        for (var r = 0; r < poly.length; r++) {
          if (inRing(lon, lat, poly[r])) return zones[z];
        }
      }
      return null;
    }

    function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

    function pick(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var x = (clientX - rect.left) * (W / rect.width);
      var y = (clientY - rect.top) * (H / rect.height);
      var lon = minLon + (x / W) * (maxLon - minLon);
      var lat = minLat + (1 - y / H) * (maxLat - minLat);
      picked = [lat, lon];

      // ближайшие скважины (плоское приближение, км)
      var dists = [];
      for (var i4 = 0; i4 < pts.length; i4++) {
        var dLat = (pts[i4][0] - lat) * 111;
        var dLon = (pts[i4][1] - lon) * 111 * kLon;
        dists.push([dLat * dLat + dLon * dLon, i4]);
      }
      dists.sort(function (a, b) { return a[0] - b[0]; });
      nearest = [dists[0][1], dists[1][1], dists[2][1], dists[3][1], dists[4][1]];

      var best = pts[dists[0][1]];
      var distKm = Math.sqrt(dists[0][0]);
      // средняя по пяти ближайшим устойчивее одной точки
      var avg5 = 0;
      for (var k = 0; k < 5; k++) avg5 += pts[dists[k][1]][2];
      avg5 = Math.round(avg5 / 5);

      var zone = findZone(lat, lon);
      draw();

      // сообщаем страницам-калькуляторам о выборе точки
      var est = zone ? Math.max(avg5 * zone.price, MIN_TOTAL) : null;
      try {
        window.dispatchEvent(new CustomEvent('mbk:picked', {
          detail: { depth: avg5, price: zone ? zone.price : null, cost: est, zone: zone ? zone.name : null }
        }));
      } catch (err) { /* без события калькулятор просто не обновится */ }

      if (!result) return;
      var el;
      el = result.querySelector('[data-out="depth"]');
      if (el) el.textContent = avg5 + ' м';
      el = result.querySelector('[data-out="near"]');
      if (el) el.textContent = best[2] + ' м в ' + (distKm < 1 ? Math.round(distKm * 1000) + ' м' : distKm.toFixed(1).replace('.', ',') + ' км') + ' от точки';
      el = result.querySelector('[data-out="zone"]');
      var priceRow = result.querySelector('[data-row="price"]');
      var costRow = result.querySelector('[data-row="cost"]');
      if (zone) {
        if (el) el.textContent = zone.name;
        var cost = Math.max(avg5 * zone.price, MIN_TOTAL);
        var pEl = result.querySelector('[data-out="price"]');
        if (pEl) pEl.textContent = fmt(zone.price) + ' ₽/м';
        var cEl = result.querySelector('[data-out="cost"]');
        if (cEl) cEl.textContent = '≈ ' + fmt(cost) + ' ₽';
        if (priceRow) priceRow.hidden = false;
        if (costRow) costRow.hidden = false;
      } else {
        if (el) el.textContent = 'вне тарифных зон';
        if (priceRow) priceRow.hidden = true;
        if (costRow) costRow.hidden = true;
      }
      result.classList.add('is-on');
      if (hint) hint.hidden = true;
    }

    canvas.addEventListener('click', function (e) { pick(e.clientX, e.clientY); });

    var seen = false;
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && !seen) { seen = true; animateIn(); io.disconnect(); }
    }, { threshold: 0.25 });

    resize();
    draw();
    io.observe(canvas);
    const disclosure = root.closest('details');
    if (disclosure) disclosure.addEventListener('toggle', function () {
      if (disclosure.open) { resize(); progress = 1; draw(); }
    });

    var rT;
    window.addEventListener('resize', function () {
      clearTimeout(rT);
      rT = setTimeout(function () { resize(); progress = 1; draw(); }, 120);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var widgets = document.querySelectorAll('.map-widget');
    for (var i = 0; i < widgets.length; i++) initMap(widgets[i]);
  });
})();
