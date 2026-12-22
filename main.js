(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- THE WEB APP ----------
     Every link into the web app carries data-app-path="/cars" (etc.) and its
     href is built here, once, from the current language: English at the root,
     Arabic under /ar. The href in the HTML is the English one, so links work
     before (or without) this script. */
  var APP_ORIGIN = 'https://app.evsoukae.com';
  function appHref(path) {
    var p = !path || path === '/' ? '' : path;
    return APP_ORIGIN + (lang === 'ar' ? '/ar' : '') + p;
  }
  function applyAppLinks() {
    document.querySelectorAll('[data-app-path]').forEach(function (a) {
      a.setAttribute('href', appHref(a.getAttribute('data-app-path')));
    });
  }
  /* Pages on this site (terms.html, privacy.html) switch language with
     ?lang=ar, so links to them carry data-site-path="terms.html" and get the
     query in Arabic. */
  function applySiteLinks() {
    document.querySelectorAll('[data-site-path]').forEach(function (a) {
      var p = a.getAttribute('data-site-path');
      a.setAttribute('href', lang === 'ar' ? p + '?lang=ar' : p);
    });
  }

  /* ---------- REAL DATA ----------
     The make names in the web app's catalogue, in its order:
     ev_souk_web/src/lib/catalogue/makes.ts (53 makes). Names stay in Latin
     script in both languages, as they do in the web app. */
  var MAKES = [
    'Tesla', 'BYD', 'Polestar', 'Hyundai', 'Kia', 'Nissan', 'Mercedes-Benz',
    'BMW', 'Audi', 'Porsche', 'Volkswagen', 'MINI', 'Zeekr', 'XPeng', 'NIO',
    'MG', 'Geely', 'Chery', 'OMODA', 'Jaecoo', 'Denza', 'Avatr', 'Voyah',
    'Hongqi', 'Aion', 'Changan', 'Lynk & Co', 'ORA', 'Skywell', 'IM Motors',
    'Xiaomi', 'Ford', 'Chevrolet', 'GMC', 'Cadillac', 'Rivian', 'Lucid', 'Jeep',
    'Toyota', 'Lexus', 'Mazda', 'Subaru', 'Genesis', 'Volvo', 'Jaguar', 'Lotus',
    'Maserati', 'Rolls-Royce', 'Renault', 'Peugeot', 'Fiat', 'Skoda', 'smart',
  ];

  /* ---------- ILLUSTRATION ONLY ----------
     The phone mock-up shows the layout of a listing card, not real listings:
     no prices, mileages, years or battery percentages. Labels are the web
     app's own wording. */
  var NEG = ['Negotiable', 'قابل للتفاوض'];
  var INST = ['Installments available', 'متوفر تقسيط'];
  var SOH = ['Battery: reported by seller', 'البطارية: حسب إفادة البائع'];
  var LISTINGS = [
    {
      t: 'Tesla Model Y',
      m: ['Dubai · Private seller', 'دبي · بائع خاص'],
      tag: ['REVIEWED', 'تمت المراجعة'],
      chips: [NEG, SOH],
      hue: 196,
    },
    {
      t: 'BYD Seal',
      m: ['Abu Dhabi · Verified dealer', 'أبوظبي · تاجر موثّق'],
      tag: ['VERIFIED DEALER', 'تاجر موثّق'],
      chips: [INST, SOH],
      hue: 168,
    },
    {
      t: 'Nissan Leaf',
      m: ['Sharjah · Verified individual seller', 'الشارقة · بائع فردي موثّق'],
      tag: ['VERIFIED', 'موثّق'],
      chips: [NEG, SOH],
      hue: 142,
    },
    {
      t: 'Lucid Air',
      m: ['Ras Al Khaimah · Dealership', 'رأس الخيمة · معرض سيارات'],
      tag: ['REVIEWED', 'تمت المراجعة'],
      chips: [INST, SOH],
      hue: 210,
    },
  ];
  /* -------------------------------------- */

  /* Language lives in the URL (?lang=ar) so the Arabic view is shareable,
     bookmarkable and crawlable. */
  var lang =
    new URLSearchParams(location.search).get('lang') === 'ar' ? 'ar' : 'en';

  /* ---------- LANGUAGE ---------- */
  function applyLang() {
    var html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    // Text, including <title>, from data-en / data-ar.
    document.querySelectorAll('[data-en]').forEach(function (el) {
      var v = el.getAttribute(lang === 'ar' ? 'data-ar' : 'data-en');
      if (v !== null) el.textContent = v;
    });
    // Meta descriptions from data-en-content / data-ar-content.
    document.querySelectorAll('[data-en-content]').forEach(function (el) {
      var v = el.getAttribute(
        lang === 'ar' ? 'data-ar-content' : 'data-en-content',
      );
      if (v !== null) el.setAttribute('content', v);
    });
    var btn = document.getElementById('langBtn');
    if (btn) {
      btn.textContent = lang === 'ar' ? 'English' : 'العربية';
      btn.setAttribute(
        'aria-label',
        lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية',
      );
    }
    applyAppLinks();
    applySiteLinks();

    var url = new URL(location.href);
    if (lang === 'ar') url.searchParams.set('lang', 'ar');
    else url.searchParams.delete('lang');
    history.replaceState(null, '', url);
    buildTicker();
    renderCard(cardIndex, true);
  }
  var langBtn = document.getElementById('langBtn');
  if (langBtn) {
    langBtn.addEventListener('click', function () {
      lang = lang === 'en' ? 'ar' : 'en';
      applyLang();
    });
  }

  /* ---------- SCROLL CHARGE GAUGE ---------- */
  var nav = document.getElementById('nav');
  // Inner pages ship the header already stuck; only the home page toggles it.
  var navAlwaysStuck = !!nav && nav.classList.contains('is-stuck');
  var gauge = document.getElementById('gauge');
  var CELLS = 18,
    cells = [],
    pct = null;
  if (gauge) {
    for (var i = 0; i < CELLS; i++) {
      var c = document.createElement('span');
      c.className = 'gauge__cell';
      gauge.appendChild(c);
      cells.push(c);
    }
    pct = document.createElement('span');
    pct.className = 'gauge__pct';
    pct.textContent = '0%';
    gauge.appendChild(pct);
  }

  function onScroll() {
    if (gauge) {
      var max = document.body.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      var lit = Math.round(p * CELLS);
      for (var i = 0; i < CELLS; i++) {
        cells[i].classList.toggle('is-on', CELLS - i <= lit);
      }
      pct.textContent = Math.round(p * 100) + '%';
    }
    if (nav && !navAlwaysStuck) {
      nav.classList.toggle('is-stuck', window.scrollY > 40);
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- COUNTERS ----------
     The real number is already in the HTML, so it shows with JS off and with
     reduced motion. With motion allowed, it counts up from zero to that same
     number when it scrolls into view. */
  function countUp(el) {
    if (reduce || el.dataset.done) return;
    el.dataset.done = '1';
    var target = parseFloat(el.getAttribute('data-count'));
    var t0 = performance.now(),
      dur = 1400;
    (function tick(t) {
      var k = Math.min(1, Math.max(0, (t - t0) / dur));
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * e).toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(tick);
      else el.textContent = target.toLocaleString('en-US');
    })(t0);
  }

  /* ---------- REVEAL ---------- */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('is-in');
          if (e.target.hasAttribute('data-count')) countUp(e.target);
          e.target.querySelectorAll('[data-count]').forEach(countUp);
          io.unobserve(e.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    );
    document
      .querySelectorAll('.rv, .step, [data-count]')
      .forEach(function (el) {
        io.observe(el);
      });
  } else {
    document.querySelectorAll('.rv, .step').forEach(function (el) {
      el.classList.add('is-in');
    });
  }

  /* ---------- PHONE CAROUSEL (illustration) ---------- */
  var list = document.getElementById('screenList'),
    cardIndex = 0;

  function carSvg(hue) {
    return (
      '<svg viewBox="0 0 200 90" preserveAspectRatio="none">' +
      '<defs><linearGradient id="cg' +
      hue +
      '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="hsl(' +
      hue +
      ',26%,90%)"/>' +
      '<stop offset="1" stop-color="hsl(' +
      hue +
      ',22%,80%)"/></linearGradient></defs>' +
      '<rect width="200" height="90" fill="url(#cg' +
      hue +
      ')"/>' +
      '<path d="M28 62 L44 42 Q50 36 62 35 L128 35 Q142 36 150 44 L170 56 Q176 58 176 62 L176 66 L28 66 Z" fill="rgba(12,44,34,.24)"/>' +
      '<path d="M62 40 L120 40 Q132 41 138 47 L146 55 L58 55 Z" fill="rgba(12,44,34,.14)"/>' +
      '<circle cx="60" cy="66" r="9" fill="rgba(12,44,34,.62)"/><circle cx="60" cy="66" r="4" fill="rgba(255,255,255,.6)"/>' +
      '<circle cx="146" cy="66" r="9" fill="rgba(12,44,34,.62)"/><circle cx="146" cy="66" r="4" fill="rgba(255,255,255,.6)"/>' +
      '<rect x="26" y="66" width="150" height="1.2" fill="rgba(18,121,92,.45)"/></svg>'
    );
  }

  function renderCard(idx, instant) {
    if (!list) return;
    var d = LISTINGS[idx],
      L = lang === 'ar' ? 1 : 0;
    var others = [
      LISTINGS[(idx + 1) % LISTINGS.length],
      LISTINGS[(idx + 2) % LISTINGS.length],
    ];
    var mini = others
      .map(function (o) {
        return (
          '<div class="card card--mini">' +
          '<div class="card__t">' +
          o.t +
          '</div>' +
          '<div class="card__row card__row--mini">' +
          '<span class="card__m">' +
          o.m[L] +
          '</span>' +
          '</div></div>'
        );
      })
      .join('');

    list.innerHTML =
      '<div class="card card--live' +
      (instant ? '' : ' fade-swap') +
      '">' +
      '<div class="card__img">' +
      carSvg(d.hue) +
      '<span class="card__tag">' +
      d.tag[L] +
      '</span>' +
      '</div>' +
      '<div class="card__t">' +
      d.t +
      '</div>' +
      '<div class="card__m">' +
      d.m[L] +
      '</div>' +
      '<div class="card__row card__chips">' +
      d.chips
        .map(function (c) {
          return '<span class="chip">' + c[L] + '</span>';
        })
        .join('') +
      '</div>' +
      '</div>' +
      mini;
  }
  if (list) {
    renderCard(0, true);
    if (!reduce) {
      setInterval(function () {
        cardIndex = (cardIndex + 1) % LISTINGS.length;
        renderCard(cardIndex, false);
      }, 3600);
    }
  }

  /* ---------- TICKER: the catalogue's makes ---------- */
  function buildTicker() {
    var track = document.getElementById('ticker');
    if (!track) return;
    var one = MAKES.map(function (m) {
      return '<span class="ticker__item"><b>' + m + '</b></span>';
    }).join('');
    track.innerHTML = one + one;
  }
  buildTicker();

  /* ---------- TABS ---------- */
  document.querySelectorAll('.tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-tab');
      document.querySelectorAll('.tab').forEach(function (t) {
        t.classList.toggle('is-active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      document.querySelectorAll('.panel').forEach(function (p) {
        var on = p.getAttribute('data-panel') === key;
        p.classList.toggle('is-active', on);
        if (on) p.classList.add('is-in');
      });
    });
  });

  /* ---------- FAQ ---------- */
  document.querySelectorAll('.q__b').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var q = btn.parentElement,
        a = q.querySelector('.q__a');
      var open = q.classList.contains('is-open');
      document.querySelectorAll('.q').forEach(function (o) {
        o.classList.remove('is-open');
        o.querySelector('.q__a').style.maxHeight = null;
        o.querySelector('.q__b').setAttribute('aria-expanded', 'false');
      });
      if (!open) {
        q.classList.add('is-open');
        a.style.maxHeight = a.scrollHeight + 'px';
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  /* ---------- SMOOTH ANCHORS (offset for fixed nav) ---------- */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - 60,
        behavior: reduce ? 'auto' : 'smooth',
      });
    });
  });

  /* Apply the URL-selected language once every helper above exists. */
  if (lang === 'ar') applyLang();
  else applyAppLinks();
})();
