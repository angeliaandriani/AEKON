/*
 * AEKON — shared footer behaviour for the inner pages.
 *
 * The homepage carries the same logic inline; this file gives every other page
 * the identical footer without six diverging copies of it:
 *   · the footer is fixed behind an opaque page sheet and revealed by scrolling
 *   · a blue pipe network shows only around the pointer, never behind text
 *   · a back-to-top button appears after the first scroll and parks above the
 *     footer's sitemap strip once that strip is uncovered
 *   · the top bar takes the footer's dark ground while the footer is in view
 *
 * Expected markup (see any inner page): [data-page-sheet], footer[data-aekon-footer]
 * containing [data-footer-pipes], [data-foot-holes], [data-footer-bar], plus
 * [data-to-top] and a [data-header] top bar.
 *
 * The .dc.html runtime renders its content after this script has run, so every
 * entry point waits for the elements it needs.
 */
(function () {
  'use strict';

  var CSS = [
    // same text rendering as the homepage body — without it macOS draws text heavier
    'body { -webkit-font-smoothing:antialiased; -moz-osx-font-smoothing:grayscale; }',
    '[data-footer-pipes] {',
    '  opacity:0;',
    '  transition:opacity .45s ease;',
    '  -webkit-mask-image:radial-gradient(circle 300px at var(--fx,-1200px) var(--fy,-1200px), rgba(0,0,0,1) 0%, rgba(0,0,0,0.97) 14%, rgba(0,0,0,0.86) 30%, rgba(0,0,0,0.63) 46%, rgba(0,0,0,0.38) 62%, rgba(0,0,0,0.18) 76%, rgba(0,0,0,0.06) 88%, rgba(0,0,0,0) 100%);',
    '  mask-image:radial-gradient(circle 300px at var(--fx,-1200px) var(--fy,-1200px), rgba(0,0,0,1) 0%, rgba(0,0,0,0.97) 14%, rgba(0,0,0,0.86) 30%, rgba(0,0,0,0.63) 46%, rgba(0,0,0,0.38) 62%, rgba(0,0,0,0.18) 76%, rgba(0,0,0,0.06) 88%, rgba(0,0,0,0) 100%);',
    '}',
    '[data-footer-pipes].lit { opacity:0.8; }',
    '[data-to-top] { opacity:0; transform:translateY(12px); pointer-events:none; cursor:pointer; transition:opacity .35s ease, transform .35s ease, background .25s ease; }',
    '[data-to-top].on { opacity:1; transform:none; pointer-events:auto; }',
    '[data-to-top]:hover { background:#0a2145; }',
    '[data-header] { transition:background .35s ease; }',
    // the footer's own rules from the homepage, scoped to the footer
    'footer[data-aekon-footer] [data-cta] { border:1px solid #f4f3ef !important; }',
    'footer[data-aekon-footer] [data-cta]:hover { background:transparent !important; color:#f4f3ef !important; }',
    '@media (max-width:599px) {',
    '  footer[data-aekon-footer] h2 { font-size:34px !important; }',
    '  footer[data-aekon-footer] [data-sitemap] { display:grid !important; grid-template-columns:1fr 1fr !important; gap:14px 24px !important; width:100%; }',
    '}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('aekon-footer-css')) return;
    var el = document.createElement('style');
    el.id = 'aekon-footer-css';
    el.textContent = CSS;
    document.head.appendChild(el);
  }

  // Poll until the runtime has rendered what we need, then run once.
  function whenReady(selectors, fn, tries) {
    tries = tries || 0;
    var found = selectors.map(function (s) { return document.querySelector(s); });
    if (found.every(Boolean)) { fn.apply(null, found); return; }
    if (tries < 200) setTimeout(function () { whenReady(selectors, fn, tries + 1); }, 50);
  }

  // ── No pipe may sit behind footer copy ──
  // Every line of text gets a hole in the pipe network's mask, measured from the
  // live layout. The SVG uses preserveAspectRatio="slice": one uniform scale plus
  // a centring offset, not a per-axis ratio.
  function buildFooterHoles(footer) {
    var holes = footer.querySelector('[data-foot-holes]');
    if (!holes) return;
    var box = footer.getBoundingClientRect();
    if (!box.width || !box.height) return;
    var scale = Math.max(box.width / 1600, box.height / 900);
    var ox = (box.width - 1600 * scale) / 2;
    var oy = (box.height - 900 * scale) / 2;
    var toX = function (x) { return (x - box.left - ox) / scale; };
    var toY = function (y) { return (y - box.top - oy) / scale; };
    var pad = 26 / scale;
    var out = [];
    var rect = function (r, fullWidth) {
      if (fullWidth) {
        out.push('<rect x="-1200" y="' + (toY(r.top) - pad).toFixed(1) + '" width="4000" height="' +
                 (r.height / scale + pad + 2000).toFixed(1) + '"/>');
        return;
      }
      out.push('<rect x="' + (toX(r.left) - pad).toFixed(1) + '" y="' + (toY(r.top) - pad).toFixed(1) +
               '" width="' + (r.width / scale + pad * 2).toFixed(1) + '" height="' +
               (r.height / scale + pad * 2).toFixed(1) + '" rx="6"/>');
    };

    var walk = document.createTreeWalker(footer, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walk.nextNode())) {
      if (!node.nodeValue.trim()) continue;
      var range = document.createRange();
      range.selectNodeContents(node);
      var rs = range.getClientRects();
      for (var i = 0; i < rs.length; i++) {
        if (rs[i].width >= 3 && rs[i].height >= 3) rect(rs[i]);
      }
    }
    // the whole sitemap strip is excluded edge to edge, not just its words
    var bar = footer.querySelector('[data-footer-bar]');
    if (bar) rect(bar.getBoundingClientRect(), true);
    footer.querySelectorAll('a[data-cta], img').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.width >= 3) rect(r);
    });
    holes.innerHTML = out.join('');
  }

  // ── Spotlight ──
  // Remember where the pointer is, not just when it moves: scrolling slides the
  // fixed footer up under a stationary cursor and no mousemove fires.
  function initSpotlight(sheet, footer) {
    var layer = footer.querySelector('[data-footer-pipes]');
    if (!layer) return function () {};
    var bar = footer.querySelector('[data-footer-bar]');
    var at = { x: 0, y: 0, known: false };

    var sync = function () {
      if (!at.known) return;
      var uncoveredFrom = sheet.offsetHeight - window.scrollY;   // footer shows below this line
      var barTop = bar ? bar.getBoundingClientRect().top - 12 : Infinity;
      if (at.y <= uncoveredFrom || at.y >= barTop) { layer.classList.remove('lit'); return; }
      var r = footer.getBoundingClientRect();
      layer.style.setProperty('--fx', (at.x - r.left) + 'px');
      layer.style.setProperty('--fy', (at.y - r.top) + 'px');
      layer.classList.add('lit');
    };

    document.addEventListener('mousemove', function (e) {
      at.x = e.clientX; at.y = e.clientY; at.known = true;
      sync();
    }, { passive: true });
    document.addEventListener('mouseleave', function () { layer.classList.remove('lit'); });

    var rebuild = function () { buildFooterHoles(footer); };
    rebuild();
    setTimeout(rebuild, 400);
    setTimeout(rebuild, 1400);
    window.addEventListener('load', rebuild);
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(rebuild, 150); });
    return sync;
  }

  // ── Back to top ──
  function initBackToTop(sheet, footer) {
    var btn = document.querySelector('[data-to-top]');
    if (!btn) return function () {};
    var bar = footer.querySelector('[data-footer-bar]');
    btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    return function () {
      btn.classList.toggle('on', window.scrollY > window.innerHeight * 0.6);
      // the sitemap strip sits at a fixed screen position; once the sheet clears
      // it, park the button above it rather than on top of it
      var bottom = 44;
      if (bar) {
        var r = bar.getBoundingClientRect();
        if (sheet.offsetHeight - window.scrollY < r.top) bottom = Math.round(window.innerHeight - r.top + 26);
      }
      btn.style.bottom = bottom + 'px';
    };
  }

  // ── Top bar takes the footer's ground while the footer is in view ──
  function initHeaderTint(sheet) {
    var header = document.querySelector('[data-header]');
    if (!header) return function () {};
    var base = header.style.background || 'rgba(11,35,71,0.82)';
    return function () {
      var onFooter = window.scrollY + window.innerHeight * 0.35 > sheet.offsetHeight;
      header.style.background = onFooter ? 'rgba(10,30,58,0.9)' : base;
    };
  }

  injectCss();
  whenReady(['[data-page-sheet]', 'footer[data-aekon-footer]'], function (sheet, footer) {
    var syncSpot = initSpotlight(sheet, footer);
    var syncTop = initBackToTop(sheet, footer);
    var syncTint = initHeaderTint(sheet);
    var onScroll = function () { syncSpot(); syncTop(); syncTint(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
  });
})();
