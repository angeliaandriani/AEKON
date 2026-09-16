/*
 * AEKON — entrance motion for the inner pages.
 *
 * Headings and body copy rise into place; photographs open from a slightly
 * inset clip (or, on a curtain page, with the homepage hero's curtain). Each
 * element animates when it itself enters the screen.
 *
 * Everything runs as CSS transitions, not tweens:
 *   · nothing waits for a library to download — the page's own first render is
 *     the starting gun, so a title on screen starts moving at once
 *   · opacity / transform / clip-path transitions run on the compositor, so the
 *     motion stays smooth while the page is still decoding images
 *
 * Rules carried over from the homepage, where each one was learned the hard way:
 *   · elements are hidden inside the render's own MutationObserver callback,
 *     which runs before the browser paints — nothing flashes visible first
 *   · every reveal hands the element back after a wall-clock timeout, so a
 *     stalled or throttled page can never leave content invisible
 *   · only inline properties we set are touched, and restored afterwards
 *   · anything already transformed, on a moving track (marquee, carousel),
 *     inside a fixed layer (nav, modal) or in the footer is left alone
 */
(function () {
  'use strict';

  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // ── Timing ──
  // An element counts as entered once its top has come ENTER_MARGIN% up from
  // the bottom of the screen.
  var ENTER_MARGIN = 20;
  var EASE_SOFT = 'cubic-bezier(0.22, 1, 0.36, 1)';          // long, gentle settle

  // The homepage hero's curtain, identical to [data-hero-frame]: clip-path from
  // inset(0% 46% 0% 46%) to inset(0% 0% 0% 0%), 1.5s, cubic-bezier(0.62,0,0.2,1).
  var CURTAIN_FROM = 'inset(0% 46% 0% 46%)';
  var CLIP_OPEN = 'inset(0% 0% 0% 0%)';

  var KINDS = {
    copy:    { dur: 1.1, stagger: 0.08, ease: EASE_SOFT, hidden: { opacity: '0', transform: 'translate3d(0, 32px, 0)' } },
    fade:    { dur: 1.3, stagger: 0.1,  ease: EASE_SOFT, hidden: { opacity: '0', clipPath: 'inset(8% 6% 8% 6%)' } },
    curtain: { dur: 1.5, stagger: 0.12, ease: 'cubic-bezier(0.62,0,0.2,1)', hidden: { clipPath: CURTAIN_FROM } }
  };
  var CSS_NAME = { opacity: 'opacity', transform: 'transform', clipPath: 'clip-path' };

  // The .dc.html runtime renders after this script runs; wait for real content.
  // A MutationObserver reports the render as it lands — its callback runs before
  // the browser paints. The poll is only a backstop.
  function whenRendered(fn) {
    var done = false;
    var check = function () {
      if (done) return true;
      var sheet = document.querySelector('[data-page-sheet]');
      if (sheet && sheet.querySelector('section, h1, h2')) { done = true; fn(); return true; }
      return false;
    };
    if (check()) return;
    var mo = new MutationObserver(function () { if (check()) mo.disconnect(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    var tries = 0;
    var poll = setInterval(function () {
      if (check() || ++tries > 200) { clearInterval(poll); mo.disconnect(); }
    }, 50);
  }

  // A later render pass can replace the sheet element itself, so never hold on
  // to the first one — always work on the sheet that is in the document now.
  function liveSheet() {
    return document.querySelector('[data-page-sheet]');
  }

  function eligible(el, root) {
    if (el.closest('nav, footer, [data-header], [data-no-motion]')) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cs.transform !== 'none') return false;              // transformed for layout already
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    for (var n = el; n && n !== root; n = n.parentElement) {
      var ncs = getComputedStyle(n);
      if (ncs.position === 'fixed') return false;            // nav, overlays, modals
      if (n !== el && ncs.transform !== 'none') return false; // carousel / slider track
      if (ncs.animationName && ncs.animationName !== 'none') return false; // marquee
    }
    return true;
  }

  // Photos here sit inside a wrapper of exactly their own size with a dark
  // backing (#101216). Clipping the photo uncovers that backing, so the reveal
  // reads as black. Clip the outermost same-size wrapper instead — as the hero
  // does with its frame — and what shows around the opening is the page.
  function lift(el, root) {
    var r = el.getBoundingClientRect();
    var cur = el;
    while (cur.parentElement && cur.parentElement !== root) {
      var p = cur.parentElement;
      if (p.tagName === 'SECTION') break;
      var pr = p.getBoundingClientRect();
      if (Math.abs(pr.left - r.left) > 2 || Math.abs(pr.top - r.top) > 2 ||
          Math.abs(pr.width - r.width) > 2 || Math.abs(pr.height - r.height) > 2) break;
      cur = p;
    }
    return cur;
  }

  // keep only the outermost of any nested matches, so nothing animates twice
  function outermost(list) {
    return list.filter(function (el) {
      return !list.some(function (other) { return other !== el && other.contains(el); });
    });
  }

  // Every photo worth animating, lifted to its outermost same-size wrapper.
  function collectMedia(root) {
    var media = [].slice.call(root.querySelectorAll('img, div, figure'))
      .filter(function (el) {
        if (el.hasAttribute('data-motion-media')) return true;   // a frame marked as a photo, image or not
        if (el.tagName !== 'IMG') {
          var bg = getComputedStyle(el).backgroundImage;
          if (!bg || bg.indexOf('url(') === -1) return false;
        }
        var r = el.getBoundingClientRect();
        return r.width >= 160 && r.height >= 120;
      })
      .filter(function (el) { return eligible(el, root); })
      .map(function (el) {
        var up = lift(el, root);
        return eligible(up, root) ? up : el;     // a transformed wrapper keeps the photo itself
      });
    return outermost(media.filter(function (el, i) { return media.indexOf(el) === i; }));
  }

  // A section marked data-media-motion="default" opts out of the curtain on a
  // curtain page; its photos take the ordinary reveal instead.
  function optedOut(el) {
    var zone = el.closest('[data-media-motion]');
    return !!zone && zone.getAttribute('data-media-motion') === 'default';
  }

  function entered(el) {
    var r = el.getBoundingClientRect();
    return r.top < window.innerHeight * (1 - ENTER_MARGIN / 100) && r.bottom > 0;
  }

  // ── Reveal engine ──
  var claimedCopy = [], claimedMedia = [], pending = [];

  // Close an element: remember its own inline values, then apply the hidden state.
  function prepare(el, kind) {
    var k = KINDS[kind];
    var saved = { kind: kind, transition: el.style.transition, willChange: el.style.willChange };
    Object.keys(k.hidden).forEach(function (p) { saved[p] = el.style[p]; });
    el.__aekonReveal = saved;
    el.style.transition = 'none';
    Object.keys(k.hidden).forEach(function (p) { el.style[p] = k.hidden[p]; });
  }

  // Open an element: transition from the hidden state back to its own values.
  function play(el, delay) {
    var s = el.__aekonReveal;
    if (!s || s.opened) return;
    s.opened = true;
    var k = KINDS[s.kind];
    var props = Object.keys(k.hidden);
    void el.offsetWidth;                                     // commit the hidden state first
    el.style.willChange = props.map(function (p) { return CSS_NAME[p]; }).join(', ');
    el.style.transition = props.map(function (p) {
      return CSS_NAME[p] + ' ' + k.dur + 's ' + k.ease + ' ' + delay.toFixed(2) + 's';
    }).join(', ');
    // clip-path cannot interpolate between inset() and none — transition to a
    // fully open inset() and hand back the authored value afterwards
    props.forEach(function (p) {
      el.style[p] = (p === 'clipPath' && !s[p]) ? CLIP_OPEN : s[p];
    });
    // hand the element back exactly as authored, on the wall clock — a frozen
    // transition cannot hold it half-open past this point
    setTimeout(function () {
      el.style.transition = s.transition;
      el.style.willChange = s.willChange;
      if ('clipPath' in s) el.style.clipPath = s.clipPath;
    }, (k.dur + delay) * 1000 + 150);
  }

  // In a section marked data-motion-sequence, photos wait for the copy: they
  // start only once the section's headline and text have begun to rise.
  var SEQUENCE_GAP = 0.15;   // seconds after the last copy line starts

  // Elements entering together follow one another, each kind at its own pace.
  function openBatch(list) {
    var n = { copy: 0, fade: 0, curtain: 0 };
    var now = Date.now();
    list.sort(function (a, b) {
      return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    }).forEach(function (el) {
      var s = el.__aekonReveal;
      if (!s || s.opened) return;
      var delay = (n[s.kind]++) * KINDS[s.kind].stagger;
      var seq = el.closest('[data-motion-sequence]');
      if (seq) {
        if (s.kind === 'copy') {
          seq.__aekonCopyReady = Math.max(seq.__aekonCopyReady || 0, now + (delay + SEQUENCE_GAP) * 1000);
        } else {
          // copy not opened yet (it is further down, or still off screen): give it a beat anyway
          var ready = seq.__aekonCopyReady || now + SEQUENCE_GAP * 1000;
          delay += Math.max(0, (ready - now) / 1000);
        }
      }
      if (s.kind === 'copy') play(el, delay);
      else playWhenLoaded(el, delay);
    });
    pending = pending.filter(function (el) { return !el.__aekonReveal.opened && !el.__aekonReveal.queued; });
  }

  // A photo opens only once its image is ready: opening an empty frame and
  // letting a large image land after the curtain has finished reads as the
  // photo simply popping in, with no reveal at all. Capped, so a slow or broken
  // image can never hold its frame shut.
  var LOAD_CAP = 3000;
  function playWhenLoaded(el, delay) {
    var s = el.__aekonReveal;
    if (s.queued) return;
    var imgs = el.tagName === 'IMG' ? [el] : [].slice.call(el.querySelectorAll('img'));
    var waiting = imgs.filter(function (im) { return !(im.complete && im.naturalWidth); });
    if (!waiting.length) { play(el, delay); return; }
    s.queued = true;
    var t0 = Date.now(), left = waiting.length, done = false;
    var go = function () {
      if (done) return;
      done = true;
      // time already spent waiting counts toward this photo's stagger
      play(el, Math.max(0, delay - (Date.now() - t0) / 1000));
    };
    var one = function (im) {
      var fin = function () {
        if (--left > 0) return;
        if (im.decode) im.decode().then(go, go); else go();
      };
      im.addEventListener('load', fin, { once: true });
      im.addEventListener('error', fin, { once: true });
    };
    waiting.forEach(one);
    setTimeout(go, LOAD_CAP);
  }

  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    var batch = [];
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      batch.push(e.target);
    });
    if (batch.length) openBatch(batch);
  }, { threshold: 0, rootMargin: '0px 0px -' + ENTER_MARGIN + '% 0px' }) : null;

  // Claim everything new in the sheet. Runs on each render pass, before paint:
  // anything already entered starts opening in the same task.
  function sweep() {
    var root = liveSheet();
    if (!root) return;
    var curtainPage = root.getAttribute('data-media-motion') === 'curtain';
    var fresh = [];

    collectMedia(root).forEach(function (el) {
      if (el.__aekonReveal) return;
      prepare(el, curtainPage && !optedOut(el) ? 'curtain' : 'fade');
      claimedMedia.push(el);
      fresh.push(el);
    });

    var inside = function (el, list) {
      return list.some(function (m) { return m !== el && m.contains(el); });
    };
    outermost([].slice.call(root.querySelectorAll('h1, h2, h3, p, [data-motion]'))
      .filter(function (el) {
        return !el.__aekonReveal && !inside(el, claimedMedia) && !inside(el, claimedCopy) &&
               eligible(el, root);
      }))
      .forEach(function (el) {
        prepare(el, 'copy');
        claimedCopy.push(el);
        fresh.push(el);
      });

    if (!fresh.length) return;
    var now = fresh.filter(entered);
    fresh.forEach(function (el) {
      if (now.indexOf(el) !== -1) return;
      pending.push(el);
      if (io) io.observe(el);
    });
    if (now.length) openBatch(now);
  }

  whenRendered(function () {
    sweep();
    // The runtime inserts the page in several passes — the first section lands
    // before the sc-for lists do — so keep claiming as each pass arrives.
    var arriving = new MutationObserver(sweep);
    arriving.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { arriving.disconnect(); }, 2500);
    // A photo whose frame takes its size from the image has no size until the
    // image arrives, and a slow image can arrive long after the render — so
    // sweep again whenever an image finishes loading.
    document.addEventListener('load', function (e) {
      if (e.target && e.target.tagName === 'IMG') sweep();
    }, true);
    window.addEventListener('load', sweep);

    // Backstop that needs neither the observer nor scroll events to be
    // delivered: every 700ms, open anything that has entered but is still shut.
    // An element may wait below the fold; it may never sit hidden in view.
    // It keeps running (idle when nothing is pending), since late images can
    // hand it new elements at any time.
    setInterval(function () {
      if (!pending.length) return;
      var now = pending.filter(entered);
      if (!now.length) return;
      now.forEach(function (el) { if (io) io.unobserve(el); });
      openBatch(now);
    }, 700);
  });
})();
