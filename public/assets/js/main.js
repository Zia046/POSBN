/* Burhan Nexus - site behaviour (no dependencies) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- header: scrolled shadow + mobile menu ---------- */
  var header = $('.site-header');
  var onScroll = function () { header && header.classList.toggle('scrolled', window.scrollY > 8); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  var btn = $('.menu-btn');
  var nav = $('#primary-nav');
  function setMenu(open) {
    if (!btn || !nav) return;
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  if (btn && nav) {
    btn.addEventListener('click', function () { setMenu(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setMenu(false); btn.focus(); }
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', function (e) {
      if (btn.getAttribute('aria-expanded') === 'true' && !e.target.closest('.nav-bar')) setMenu(false);
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 900) setMenu(false); });
  }

  /* ---------- reveal on scroll ---------- */
  var reveals = $$('.reveal');
  if (!('IntersectionObserver' in window) || reduce) {
    reveals.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        // also reveal blocks the visitor jumped past (anchor links, End key), so nothing stays hidden
        if (en.isIntersecting || en.boundingClientRect.top < 0) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
    // fallback for very fast scrolling / jumps: reveal anything at or above the lower edge of the screen
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        reveals.forEach(function (el) {
          if (!el.classList.contains('in') && el.getBoundingClientRect().top < window.innerHeight * 0.92) { el.classList.add('in'); io.unobserve(el); }
        });
      });
    }, { passive: true });
  }

  /* ---------- screenshot placeholders (when an image file is not there yet) ---------- */
  var phIcon = '<svg class="icon" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"></rect><circle cx="9" cy="9" r="2"></circle><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"></path></svg>';
  function toPlaceholder(img) {
    if (img.__ph) return;
    img.__ph = true;
    var ph = document.createElement('div');
    ph.className = 'ph';
    ph.setAttribute('role', 'img');
    ph.setAttribute('aria-label', (img.alt || 'Screenshot') + ' (coming soon)');
    ph.innerHTML = phIcon + '<span>Screenshot coming soon</span>';
    var a = img.closest('a[data-lightbox]');
    img.replaceWith(ph);
    if (a) {
      a.removeAttribute('href');
      a.removeAttribute('data-lightbox');
      a.removeAttribute('aria-label');
      a.classList.add('is-ph');
    }
  }
  $$('img[data-shot]').forEach(function (img) {
    img.addEventListener('error', function () { toPlaceholder(img); });
    if (img.complete && img.naturalWidth === 0 && img.currentSrc !== '') toPlaceholder(img);
  });

  /* ---------- lightbox ---------- */
  var lb = $('#lightbox');
  if (lb) {
    var lbImg = $('.lb-img', lb), lbCap = $('.lb-cap', lb);
    var items = [], idx = 0, lastFocus = null;
    var collect = function (group) { return $$('a[data-lightbox="' + group + '"]').filter(function (a) { return a.hasAttribute('data-lightbox'); }); };
    var show = function () {
      var a = items[idx];
      lbImg.src = a.getAttribute('href');
      lbImg.alt = (a.querySelector('img') && a.querySelector('img').alt) || '';
      lbCap.textContent = a.getAttribute('data-caption') || '';
      lb.classList.toggle('single', items.length < 2);
    };
    var open = function (a) {
      items = collect(a.getAttribute('data-lightbox'));
      idx = Math.max(0, items.indexOf(a));
      lastFocus = document.activeElement;
      show();
      lb.hidden = false;
      document.body.classList.add('lb-open');
      $('.lb-close', lb).focus();
    };
    var close = function () {
      lb.hidden = true;
      document.body.classList.remove('lb-open');
      lbImg.removeAttribute('src');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    var step = function (d) { if (items.length > 1) { idx = (idx + d + items.length) % items.length; show(); } };
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-lightbox]');
      if (a) { e.preventDefault(); open(a); }
    });
    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target.closest('.lb-close')) close();
      else if (e.target.closest('.lb-prev')) step(-1);
      else if (e.target.closest('.lb-next')) step(1);
    });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'Tab') { // keep focus inside the dialog
        var f = $$('button', lb).filter(function (b) { return b.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------- product code decoder (illustrative example only) ---------- */
  $$('[data-decoder]').forEach(function (box) {
    var key = (box.getAttribute('data-key') || '').toUpperCase();
    var inP = $('[data-in-price]', box), inC = $('[data-in-code]', box);
    var outC = $('[data-out-code]', box), outP = $('[data-out-price]', box);
    inP.addEventListener('input', function () {
      var digits = inP.value.replace(/\D/g, '');
      outC.textContent = digits ? digits.split('').map(function (d) { return key[+d]; }).join('') : '-';
    });
    inC.addEventListener('input', function () {
      var letters = inC.value.toUpperCase().replace(/[^A-Z]/g, '');
      if (!letters) { outP.textContent = '-'; return; }
      var out = '', bad = false;
      for (var i = 0; i < letters.length; i++) { var p = key.indexOf(letters[i]); if (p < 0) { bad = true; break; } out += p; }
      outP.textContent = bad ? 'Letter not in the example key' : out;
    });
  });

  /* ---------- contact form (never shows success unless the server confirms it) ---------- */
  var form = $('form[name="contact"]');
  if (form) {
    var status = $('.form-status', form), submit = $('button[type="submit"]', form);
    var say = function (cls, html) { status.hidden = false; status.className = 'form-status ' + cls; status.innerHTML = html; };
    form.addEventListener('submit', function (e) {
      if (form.getAttribute('data-live') !== '1') { e.preventDefault(); return; }
      e.preventDefault();
      var bad = false;
      $$('input[required], textarea[required]', form).forEach(function (f) {
        var ok = f.type === 'email' ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.value.trim()) : f.value.trim() !== '';
        f.classList.toggle('invalid', !ok);
        f.setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (!ok && !bad) { bad = true; f.focus(); }
      });
      if (bad) { say('err', 'Please fill in your name, a valid email, a subject and a message.'); return; }
      submit.disabled = true; submit.classList.add('loading');
      say('ok', 'Sending...');
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          form.reset();
          say('ok', 'Thank you! Your message has been sent. We will reply soon.');
        })
        .catch(function () {
          say('err', 'Sorry, your message could not be sent. Please message us on <a href="https://wa.me/' + (document.querySelector('a[href^="https://wa.me/"]') || { href: '' }).href.split('wa.me/')[1].split('?')[0] + '" target="_blank" rel="noopener">WhatsApp</a> or send an email instead.');
        })
        .then(function () { submit.disabled = false; submit.classList.remove('loading'); });
    });
  }

  /* ---------- public comments, ratings, reactions and replies ---------- */
  var cForm = $('[data-comment-form]'), cList = $('[data-comment-list]');
  if (cForm && cList) {
    var API = '/api/comments', page = 1, busyReact = false;
    var rating = 0, cStatus = $('.form-status', cForm), cSubmit = $('button[type="submit"]', cForm);
    var rateBox = $('.cm-rate', cForm), rateInputs = $$('.cm-rate-input', cForm), rateText = $('[data-rate-text]', cForm), rateClear = $('[data-rate-clear]', cForm);
    var moreBtn = $('[data-load-more]');
    var labels = ['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'];
    var STAR_FILL = 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
    var STAR_LINE = 'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z';
    var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    var say = function (box, cls, text) { box.hidden = false; box.className = 'form-status ' + cls; box.textContent = text; };
    var uid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); };
    var starStr = function (n) { n = Math.max(0, Math.min(5, Math.round(n))); return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n); };
    /* read-only stars: exactly n stars filled, colour by rating (1 red … 5 dark green) */
    var starsEl = function (n, cls) {
      n = Math.max(0, Math.min(5, Math.round(n)));
      var w = el('span', 'cm-stars-view ' + (cls || '')); w.setAttribute('data-rating', n);
      w.setAttribute('role', 'img'); w.setAttribute('aria-label', n + ' out of 5 stars');
      var ns = 'http://www.w3.org/2000/svg';
      for (var i = 1; i <= 5; i++) {
        var svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('class', i <= n ? 'on' : 'off');
        [['s-fill', STAR_FILL], ['s-line', STAR_LINE]].forEach(function (d) { var p = document.createElementNS(ns, 'path'); p.setAttribute('class', d[0]); p.setAttribute('d', d[1]); svg.appendChild(p); });
        w.appendChild(svg);
      }
      return w;
    };
    var when = function (t) {
      var d = new Date(t);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    };
    var mobileOk = function (m) { return /^\+?\d{10,15}$/.test(m.replace(/[\s\-().]/g, '')); };
    var emailOk = function (e) { return /^[^\s@<>()]{1,64}@[^\s@<>()]+\.[A-Za-z]{2,24}$/.test(e); };
    /* returns an error message or '' */
    var checkVisitor = function (name, mobile, email, text, what) {
      if (name.length < 2) return 'Please enter your name.';
      if (!mobile && !email) return 'Please provide at least one contact detail: Mobile Number or Email Address.';
      if (mobile && !mobileOk(mobile)) return 'Please enter a valid mobile number (for example 03001234567 or +923001234567).';
      if (email && !emailOk(email)) return 'Please enter a valid email address (for example name@gmail.com).';
      if (text.length < 2) return 'Please write a ' + what + '.';
      return '';
    };
    var saved = function (k) { try { return localStorage.getItem('bn_c_' + k) || ''; } catch (e) { return ''; } };
    var remember = function (n, m, e) { try { localStorage.setItem('bn_c_name', n); localStorage.setItem('bn_c_mobile', m); localStorage.setItem('bn_c_email', e); } catch (x) {} };
    $('#c-name').value = saved('name'); $('#c-mobile').value = saved('mobile'); $('#c-email').value = saved('email');

    var paint = function (n) { /* n = stars to fill (selected or hover preview) */
      rateBox.setAttribute('data-rating', n);
      $$('.cm-rate-star', rateBox).forEach(function (l, i) { l.classList.toggle('on', i < n); });
    };
    var setRating = function (n) {
      rating = n;
      rateInputs.forEach(function (r) { r.checked = +r.value === n; });
      paint(n);
      rateText.textContent = n ? n + '/5 – ' + labels[n] : 'Tap a star to rate';
      rateText.setAttribute('data-rating', n);
      rateClear.hidden = !n;
    };
    rateInputs.forEach(function (r) { r.addEventListener('change', function () { if (r.checked) setRating(+r.value); }); });
    $$('.cm-rate-star', rateBox).forEach(function (l) {
      l.addEventListener('mouseenter', function () { if (window.matchMedia('(hover: hover)').matches) paint(+l.getAttribute('data-star')); });
    });
    $('.cm-rate-stars', rateBox).addEventListener('mouseleave', function () { paint(rating); });
    rateClear.addEventListener('click', function () { setRating(0); rateInputs[0].focus(); });

    var post = function (body) {
      body.page = page;
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.'); return d; }); });
    };

    var reactBar = function (item, isReply, card) {
      var bar = el('div', 'cm-actions');
      [['like', '👍', 'Like'], ['dislike', '👎', 'Dislike']].forEach(function (k) {
        var on = item.mine === k[0];
        var b = el('button', 'cm-react' + (on ? ' on' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.title = on ? 'Remove your ' + k[2].toLowerCase() : k[2];
        b.appendChild(el('span', 'cm-emoji', k[1])); b.appendChild(el('span', 'cm-label', k[2]));
        b.appendChild(el('span', 'cm-num', String(k[0] === 'like' ? item.likes : item.dislikes)));
        b.addEventListener('click', function () {
          if (busyReact) return; busyReact = true; b.disabled = true;
          post({ action: 'react', id: item.id, value: on ? 'none' : k[0] }).then(render)
            .catch(function (e) { alert(e.message); }).then(function () { busyReact = false; b.disabled = false; });
        });
        bar.appendChild(b);
      });
      if (!isReply) {
        var rb = el('button', 'cm-reply-btn', '↩ Reply'); rb.type = 'button';
        rb.addEventListener('click', function () { var f = card.querySelector('.cm-reply-form'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('textarea').focus(); });
        bar.appendChild(rb);
      }
      return bar;
    };
    var head = function (item) {
      var h = el('div', 'cm-who');
      h.appendChild(el('span', 'cm-avatar' + (item.official ? ' official' : ''), item.official ? 'BN' : (item.name || '?').charAt(0).toUpperCase()));
      var nm = el('div'); var line = el('strong', null, item.name);
      if (item.official) line.appendChild(el('span', 'cm-badge', '✔ Official Response'));
      nm.appendChild(line); nm.appendChild(el('span', 'cm-time', when(item.createdAt)));
      h.appendChild(nm);
      if (item.rating) h.appendChild(starsEl(item.rating));
      return h;
    };
    var replyForm = function (c) {
      var f = el('form', 'cm-reply-form'); f.hidden = true; f.noValidate = true;
      var mk = function (type, ph, max, val) { var i = el('input'); i.type = type; i.placeholder = ph; i.maxLength = max; i.value = val; return i; };
      var name = mk('text', 'Name *', 60, saved('name'));
      var mob = mk('tel', 'Mobile Number', 25, saved('mobile')), em = mk('email', 'Email Address', 120, saved('email'));
      var grid = el('div', 'cm-reply-grid'); grid.appendChild(mob); grid.appendChild(em);
      var note = el('p', 'cm-note small', 'Please provide at least one contact detail: Mobile Number or Email Address. It is never shown publicly.');
      var txt = el('textarea'); txt.rows = 3; txt.maxLength = 1000; txt.placeholder = 'Write a reply…';
      var row = el('div', 'cm-reply-row'); var cancel = el('button', 'btn btn-ghost', 'Cancel'); cancel.type = 'button';
      var send = el('button', 'btn btn-primary', 'Post Reply'); send.type = 'submit';
      cancel.addEventListener('click', function () { f.hidden = true; });
      var st = el('div', 'form-status'); st.hidden = true; st.setAttribute('role', 'status');
      row.appendChild(cancel); row.appendChild(send);
      [name, grid, note, txt, row, st].forEach(function (n) { f.appendChild(n); });
      var clientId = uid();
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (send.disabled) return;
        var v = { n: name.value.trim(), m: mob.value.trim(), e: em.value.trim(), t: txt.value.trim() };
        var err = checkVisitor(v.n, v.m, v.e, v.t, 'reply');
        if (err) { say(st, 'err', err); return; }
        send.disabled = true; send.classList.add('loading'); say(st, 'ok', 'Posting…');
        post({ action: 'reply', parentId: c.id, name: v.n, mobile: v.m, email: v.e, text: v.t, clientId: clientId })
          .then(function (d) { remember(v.n, v.m, v.e); render(d); var card = document.getElementById('c-' + c.id); if (card) card.scrollIntoView({ block: 'nearest' }); })
          .catch(function (er) { say(st, 'err', er.message); send.disabled = false; send.classList.remove('loading'); });
      });
      return f;
    };
    function render(d) {
      var s = d.summary || { average: 0, count: 0 };
      var sum = $('[data-summary]');
      $('.cm-avg', sum).textContent = s.count ? s.average.toFixed(1) : '0.0';
      var ss = $('.cm-stars-view', sum); ss.parentNode.replaceChild(starsEl(s.count ? s.average : 0, 'lg'), ss);
      $('.cm-count', sum).textContent = 'Based on ' + s.count + (s.count === 1 ? ' rating' : ' ratings');
      var open = {}; $$('.cm-reply-form', cList).forEach(function (f) { if (!f.hidden) open[f.parentNode.id] = true; });
      cList.innerHTML = '';
      if (!d.comments || !d.comments.length) { cList.appendChild(el('p', 'cm-empty', 'No comments yet. Be the first to post one!')); }
      (d.comments || []).forEach(function (c) {
        var card = el('article', 'cm-item' + (c.official ? ' official' : '')); card.id = 'c-' + c.id;
        card.appendChild(head(c)); card.appendChild(el('p', 'cm-text', c.text)); card.appendChild(reactBar(c, false, card));
        if (c.replies && c.replies.length) {
          var rl = el('div', 'cm-replies');
          c.replies.forEach(function (r) {
            var ri = el('div', 'cm-reply' + (r.official ? ' official' : '')); ri.id = 'c-' + r.id;
            ri.appendChild(head(r)); ri.appendChild(el('p', 'cm-text', r.text)); ri.appendChild(reactBar(r, true, card)); rl.appendChild(ri);
          });
          card.appendChild(rl);
        }
        var rf = replyForm(c); if (open[card.id]) rf.hidden = false; card.appendChild(rf);
        cList.appendChild(card);
      });
      moreBtn.hidden = !d.hasMore;
      moreBtn.textContent = 'Load more comments (' + (d.total - (d.comments || []).length) + ' more)';
    }
    var load = function () {
      return fetch(API + '?page=' + page, { headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(render)
        .catch(function () { cList.innerHTML = ''; cList.appendChild(el('p', 'cm-empty', 'Comments could not be loaded right now. Please refresh the page.')); });
    };
    moreBtn.addEventListener('click', function () { page++; moreBtn.disabled = true; load().then(function () { moreBtn.disabled = false; }); });

    var formId = uid();
    cForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (cSubmit.disabled) return;
      var v = { n: $('#c-name').value.trim(), m: $('#c-mobile').value.trim(), e: $('#c-email').value.trim(), t: $('#c-text').value.trim() };
      var err = checkVisitor(v.n, v.m, v.e, v.t, 'comment');
      $('#c-mobile').classList.toggle('invalid', /contact|mobile/.test(err)); $('#c-email').classList.toggle('invalid', /contact|email/.test(err));
      $('#c-name').classList.toggle('invalid', /name/.test(err)); $('#c-text').classList.toggle('invalid', /comment\./.test(err));
      if (err) { say(cStatus, 'err', err); return; }
      cSubmit.disabled = true; cSubmit.classList.add('loading'); say(cStatus, 'ok', 'Posting your comment…');
      page = 1;
      post({ action: 'comment', name: v.n, mobile: v.m, email: v.e, rating: rating || null, text: v.t, website: cForm.website.value, clientId: formId })
        .then(function (d) {
          remember(v.n, v.m, v.e); $('#c-text').value = ''; setRating(0); formId = uid(); render(d);
          say(cStatus, 'ok', 'Your comment has been published successfully.');
          var sec = $('#comments'); if (sec) sec.scrollIntoView({ behavior: 'smooth' });
        })
        .catch(function (er) { say(cStatus, 'err', er.message); })
        .then(function () { cSubmit.disabled = false; cSubmit.classList.remove('loading'); });
    });
    load();
  }

  /* ---------- analytics events (only if Google Analytics is configured) ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-track]');
    if (el && typeof window.gtag === 'function') {
      window.gtag('event', el.getAttribute('data-track'), { page_path: location.pathname, link_url: el.href || '' });
    }
  });
})();
