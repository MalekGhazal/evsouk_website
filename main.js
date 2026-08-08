(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- PLACEHOLDER DATA ---------- */
  var LISTINGS = [
    {
      en: 'Tesla Model 3 Long Range',
      ar: 'تسلا موديل 3 لونغ رينج',
      y: '2022 · 41,200 km · Dubai',
      yAr: '2022 · 41,200 كم · دبي',
      p: 'AED 129,000',
      r: '602 km',
      soh: '94%',
      tag: 'VERIFIED',
      tagAr: 'موثّقة',
      hue: 196,
    },
    {
      en: 'BYD Seal Performance',
      ar: 'بي واي دي سيل بيرفورمنس',
      y: '2024 · 12,900 km · Abu Dhabi',
      yAr: '2024 · 12,900 كم · أبوظبي',
      p: 'AED 149,900',
      r: '520 km',
      soh: '99%',
      tag: 'NEW IN',
      tagAr: 'جديدة',
      hue: 168,
    },
    {
      en: 'Hyundai Ioniq 5 AWD',
      ar: 'هيونداي أيونيك 5',
      y: '2023 · 28,400 km · Sharjah',
      yAr: '2023 · 28,400 كم · الشارقة',
      p: 'AED 139,000',
      r: '481 km',
      soh: '97%',
      tag: 'DEALER',
      tagAr: 'وكيل',
      hue: 142,
    },
    {
      en: 'Polestar 2 Dual Motor',
      ar: 'بولستار 2 دوال موتور',
      y: '2023 · 33,700 km · Dubai',
      yAr: '2023 · 33,700 كم · دبي',
      p: 'AED 155,000',
      r: '487 km',
      soh: '96%',
      tag: 'PRICE DROP',
      tagAr: 'انخفض السعر',
      hue: 210,
    },
  ];

  var DEALS = [
    ['Tesla Model Y', 'Dubai', 'AED 142,000', '6 days'],
    ['Nissan Leaf e+', 'Sharjah', 'AED 62,500', '4 days'],
    ['BMW i4 eDrive40', 'Abu Dhabi', 'AED 219,000', '11 days'],
    ['MG4 Luxury', 'Ajman', 'AED 71,900', '3 days'],
    ['Audi Q8 e-tron', 'Dubai', 'AED 268,000', '9 days'],
    ['Kia EV6 GT-Line', 'Ras Al Khaimah', 'AED 158,000', '7 days'],
    ['Volvo EX30 Plus', 'Dubai', 'AED 134,500', '5 days'],
    ['Porsche Taycan 4S', 'Abu Dhabi', 'AED 349,000', '14 days'],
  ];

  var CALC = { petrolPrice: 2.9, petrolCons: 9.5, kwhPrice: 0.29, evCons: 17 };
  /* -------------------------------------- */

  var DESC = {
    en: 'Buy and sell electric cars across the UAE. Verified battery health, real-world range and monthly running costs on every listing. Free on iOS and Android.',
    ar: 'بيع وشراء السيارات الكهربائية في الإمارات. صحة البطارية الموثّقة والمدى الحقيقي وتكلفة التشغيل الشهرية في كل إعلان. مجاني على آيفون وأندرويد.',
  };

  /* Language lives in the URL (?lang=ar) so the Arabic view is shareable,
     bookmarkable and crawlable. */
  var lang =
    new URLSearchParams(location.search).get('lang') === 'ar' ? 'ar' : 'en';

  /* ---------- LANGUAGE ---------- */
  function applyLang() {
    var html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title =
      lang === 'ar'
        ? 'إي في سوق — كل سيارة كهربائية في الإمارات، سوق واحد'
        : 'EV Souk — Every electric car in the UAE, one marketplace';
    document.querySelectorAll('[data-en]').forEach(function (el) {
      var v = el.getAttribute(lang === 'ar' ? 'data-ar' : 'data-en');
      if (v !== null) el.textContent = v;
    });
    var btn = document.getElementById('langBtn');
    btn.textContent = lang === 'ar' ? 'English' : 'العربية';
    btn.setAttribute(
      'aria-label',
      lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية',
    );

    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', DESC[lang]);

    var url = new URL(location.href);
    if (lang === 'ar') url.searchParams.set('lang', 'ar');
    else url.searchParams.delete('lang');
    history.replaceState(null, '', url);
    document.querySelectorAll('[data-count]').forEach(function (el) {
      if (el.dataset.done) countUp(el, true);
    });
    buildTicker();
    renderCard(cardIndex, true);
    updateCalc();
  }
  document.getElementById('langBtn').addEventListener('click', function () {
    lang = lang === 'en' ? 'ar' : 'en';
    applyLang();
  });

  /* ---------- SCROLL CHARGE GAUGE ---------- */
  var CELLS = 18,
    gauge = document.getElementById('gauge'),
    cells = [];
  for (var i = 0; i < CELLS; i++) {
    var c = document.createElement('span');
    c.className = 'gauge__cell';
    gauge.appendChild(c);
    cells.push(c);
  }
  var pct = document.createElement('span');
  pct.className = 'gauge__pct';
  pct.textContent = '0%';
  gauge.appendChild(pct);

  function onScroll() {
    var max = document.body.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    var lit = Math.round(p * CELLS);
    for (var i = 0; i < CELLS; i++) {
      cells[i].classList.toggle('is-on', CELLS - i <= lit);
    }
    pct.textContent = Math.round(p * 100) + '%';
    document
      .getElementById('nav')
      .classList.toggle('is-stuck', window.scrollY > 40);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- REVEAL ---------- */
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        if (e.target.classList.contains('step'))
          e.target.classList.add('is-in');
        e.target.querySelectorAll('.bar[data-fill] i').forEach(function (b) {
          b.style.width = b.parentElement.getAttribute('data-fill') + '%';
        });
        if (e.target.hasAttribute('data-count')) countUp(e.target);
        e.target.querySelectorAll('[data-count]').forEach(countUp);
        io.unobserve(e.target);
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
  );
  document.querySelectorAll('.rv, .step, [data-count]').forEach(function (el) {
    io.observe(el);
  });

  function suffixOf(el) {
    return (
      (lang === 'ar'
        ? el.getAttribute('data-suffix-ar') || el.getAttribute('data-suffix')
        : el.getAttribute('data-suffix')) || ''
    );
  }
  function countUp(el, instant) {
    var target = parseFloat(el.getAttribute('data-count'));
    var suffix = suffixOf(el);
    if (reduce || instant) {
      el.textContent = target.toLocaleString('en-US') + suffix;
      return;
    }
    el.dataset.done = '1';
    var t0 = performance.now(),
      dur = 1400;
    (function tick(t) {
      var k = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * e).toLocaleString('en-US') + suffix;
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }

  /* ---------- PHONE CAROUSEL ---------- */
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
    var d = LISTINGS[idx],
      ar = lang === 'ar';
    var others = [
      LISTINGS[(idx + 1) % LISTINGS.length],
      LISTINGS[(idx + 2) % LISTINGS.length],
    ];
    var mini = others
      .map(function (o) {
        return (
          '<div class="card" style="padding:9px 11px">' +
          '<div class="card__t">' +
          (ar ? o.ar : o.en) +
          '</div>' +
          '<div class="card__row" style="margin-top:6px;padding-top:6px">' +
          '<span class="card__p" style="font-size:11.5px">' +
          o.p +
          '</span>' +
          '<span class="chip">' +
          o.soh +
          (ar ? ' بطارية' : ' SOH') +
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
      (ar ? d.tagAr : d.tag) +
      '</span>' +
      '</div>' +
      '<div class="card__t">' +
      (ar ? d.ar : d.en) +
      '</div>' +
      '<div class="card__m">' +
      (ar ? d.yAr : d.y) +
      '</div>' +
      '<div class="card__row">' +
      '<span class="card__p">' +
      d.p +
      '</span>' +
      '<span class="chip">' +
      d.soh +
      (ar ? ' بطارية · ' : ' SOH · ') +
      d.r +
      '</span>' +
      '</div>' +
      '</div>' +
      mini;
  }
  renderCard(0, true);
  if (!reduce) {
    setInterval(function () {
      cardIndex = (cardIndex + 1) % LISTINGS.length;
      renderCard(cardIndex, false);
    }, 3600);
  }

  /* ---------- TICKER ---------- */
  function buildTicker() {
    var ar = lang === 'ar';
    var one = DEALS.map(function (d) {
      return (
        '<span class="ticker__item"><b>' +
        d[0] +
        '</b>' +
        '<span>' +
        d[1] +
        '</span>' +
        '<span>' +
        d[2] +
        '</span>' +
        '<i>' +
        (ar
          ? 'بيعت خلال ' + d[3].replace('days', 'يوم').replace('day', 'يوم')
          : 'sold in ' + d[3]) +
        '</i></span>'
      );
    }).join('');
    document.getElementById('ticker').innerHTML = one + one;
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
        if (on) {
          p.classList.add('is-in');
          p.querySelectorAll('.bar[data-fill] i').forEach(function (b) {
            b.style.width = '0';
            setTimeout(function () {
              b.style.width = b.parentElement.getAttribute('data-fill') + '%';
            }, 60);
          });
        }
      });
    });
  });

  /* ---------- CALCULATOR ---------- */
  var kmRange = document.getElementById('kmRange');
  var kmOut = document.getElementById('kmOut');
  var petrolOut = document.getElementById('petrolOut');
  var evOut = document.getElementById('evOut');
  var savedOut = document.getElementById('savedOut');
  var petrolBar = document.getElementById('petrolBar');
  var evBar = document.getElementById('evBar');

  function money(n) {
    return (
      (lang === 'ar' ? 'د.إ ' : 'AED ') + Math.round(n).toLocaleString('en-US')
    );
  }
  function updateCalc() {
    var km = parseFloat(kmRange.value);
    var petrol = (km / 100) * CALC.petrolCons * CALC.petrolPrice;
    var ev = (km / 100) * CALC.evCons * CALC.kwhPrice;
    kmOut.textContent = km.toLocaleString('en-US');
    petrolOut.textContent = money(petrol);
    evOut.textContent = money(ev);
    savedOut.textContent = money((petrol - ev) * 12);
    petrolBar.style.width = '100%';
    evBar.style.width = Math.max(4, (ev / petrol) * 100) + '%';
  }
  kmRange.addEventListener('input', updateCalc);
  updateCalc();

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
})();
