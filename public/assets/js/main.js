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
    var API = '/api/comments', OWNER = 'bn_owner_key';
    var ownerKey = ''; try { ownerKey = localStorage.getItem(OWNER) || ''; } catch (e) {}
    var rating = 0, cStatus = $('.form-status', cForm), cSubmit = $('button[type="submit"]', cForm);
    var stars = $$('.cm-star', cForm), rateText = $('[data-rate-text]', cForm);
    var labels = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
    var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    var cSay = function (box, cls, text) { box.hidden = false; box.className = 'form-status ' + cls; box.textContent = text; };
    var starStr = function (n) { var r = Math.round(n); return '★★★★★'.slice(0, r) + '☆☆☆☆☆'.slice(0, 5 - r); };
    var ago = function (t) {
      var s = Math.max(1, Math.round((Date.now() - t) / 1000));
      if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago';
      if (s < 86400) return Math.round(s / 3600) + ' h ago'; if (s < 604800) return Math.round(s / 86400) + ' d ago';
      return new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    };
    var setRating = function (n) {
      rating = n;
      stars.forEach(function (b, i) { b.classList.toggle('on', i < n); b.setAttribute('aria-checked', i + 1 === n ? 'true' : 'false'); });
      rateText.textContent = n ? n + ' / 5 – ' + labels[n] : 'Tap a star';
    };
    stars.forEach(function (b) { b.addEventListener('click', function () { setRating(+b.getAttribute('data-star')); }); });
    var applyOwner = function () {
      var on = !!ownerKey;
      $('[data-name-field]', cForm).hidden = on; $('[data-rating-field]', cForm).hidden = on;
      var ob = $('[data-owner-login]'); if (ob) ob.textContent = on ? 'Owner mode on (log out)' : 'Owner login';
    };
    var api = function (body) {
      if (ownerKey) body.ownerKey = ownerKey;
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.'); return d; }); });
    };
    var rememberName = function (n) { try { localStorage.setItem('bn_comment_name', n); } catch (e) {} };
    try { $('#c-name').value = localStorage.getItem('bn_comment_name') || ''; } catch (e) {}

    var reactBar = function (item, isReply) {
      var bar = el('div', 'cm-actions');
      [['like', '👍', 'Like'], ['dislike', '👎', 'Dislike']].forEach(function (k) {
        var b = el('button', 'cm-react' + (item.mine === k[0] ? ' on' : ''));
        b.type = 'button'; b.setAttribute('aria-pressed', item.mine === k[0] ? 'true' : 'false'); b.setAttribute('aria-label', k[2]);
        b.appendChild(el('span', null, k[1])); b.appendChild(el('span', null, String(k[0] === 'like' ? item.likes : item.dislikes)));
        b.addEventListener('click', function () {
          b.disabled = true;
          api({ action: 'react', id: item.id, value: item.mine === k[0] ? 'none' : k[0] }).then(render).catch(function (e) { alert(e.message); b.disabled = false; });
        });
        bar.appendChild(b);
      });
      if (!isReply) {
        var rb = el('button', 'cm-reply-btn', 'Reply'); rb.type = 'button';
        rb.addEventListener('click', function () { var f = bar.parentNode.querySelector('.cm-reply-form'); f.hidden = !f.hidden; if (!f.hidden) (f.querySelector('input:not([hidden])') || f.querySelector('textarea')).focus(); });
        bar.appendChild(rb);
      }
      if (ownerKey) {
        var db = el('button', 'cm-del', 'Delete'); db.type = 'button';
        db.addEventListener('click', function () { if (confirm('Delete this ' + (isReply ? 'reply' : 'comment') + ' permanently?')) api({ action: 'delete', id: item.id }).then(render).catch(function (e) { alert(e.message); }); });
        bar.appendChild(db);
      }
      return bar;
    };
    var who = function (item) {
      var h = el('div', 'cm-who');
      var av = el('span', 'cm-avatar' + (item.owner ? ' owner' : ''), (item.name || '?').charAt(0).toUpperCase());
      h.appendChild(av);
      var nm = el('div'); var line = el('strong', null, item.name);
      if (item.owner) line.appendChild(el('span', 'cm-badge', 'Owner'));
      nm.appendChild(line); nm.appendChild(el('span', 'cm-time', ago(item.createdAt)));
      h.appendChild(nm);
      if (item.rating) h.appendChild(el('span', 'cm-stars', starStr(item.rating)));
      return h;
    };
    var replyForm = function (c) {
      var f = el('form', 'cm-reply-form'); f.hidden = true; f.noValidate = true;
      var name = el('input'); name.placeholder = 'Your name'; name.maxLength = 60; name.hidden = !!ownerKey;
      try { name.value = localStorage.getItem('bn_comment_name') || ''; } catch (e) {}
      var txt = el('textarea'); txt.rows = 2; txt.maxLength = 1000; txt.placeholder = 'Write a reply…';
      var row = el('div', 'cm-reply-row'); var send = el('button', 'btn btn-primary', 'Post Reply'); send.type = 'submit';
      var st = el('div', 'form-status'); st.hidden = true;
      row.appendChild(send); f.appendChild(name); f.appendChild(txt); f.appendChild(row); f.appendChild(st);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!ownerKey && !name.value.trim()) { cSay(st, 'err', 'Please enter your name.'); name.focus(); return; }
        if (txt.value.trim().length < 2) { cSay(st, 'err', 'Please write a reply.'); txt.focus(); return; }
        send.disabled = true;
        api({ action: 'reply', parentId: c.id, name: name.value, text: txt.value })
          .then(function (d) { rememberName(name.value.trim()); render(d); })
          .catch(function (er) { cSay(st, 'err', er.message); send.disabled = false; });
      });
      return f;
    };
    function render(d) {
      var s = d.summary || { average: 0, count: 0 };
      var sum = $('[data-summary]');
      $('.cm-avg', sum).textContent = s.count ? s.average.toFixed(1) : '–';
      $('.cm-stars', sum).textContent = starStr(s.average || 0);
      $('.cm-count', sum).textContent = s.count + (s.count === 1 ? ' rating' : ' ratings');
      cList.innerHTML = '';
      if (!d.comments || !d.comments.length) { cList.appendChild(el('p', 'cm-empty', 'No comments yet. Be the first to post one!')); return; }
      d.comments.forEach(function (c) {
        var card = el('article', 'cm-item'); card.id = 'c-' + c.id;
        card.appendChild(who(c)); card.appendChild(el('p', 'cm-text', c.text)); card.appendChild(reactBar(c, false));
        if (c.replies && c.replies.length) {
          var rl = el('div', 'cm-replies');
          c.replies.forEach(function (r) { var ri = el('div', 'cm-reply'); ri.appendChild(who(r)); ri.appendChild(el('p', 'cm-text', r.text)); ri.appendChild(reactBar(r, true)); rl.appendChild(ri); });
          card.appendChild(rl);
        }
        card.appendChild(replyForm(c));
        cList.appendChild(card);
      });
    }
    var loadComments = function () {
      fetch(API, { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(render)
        .catch(function () { cList.innerHTML = ''; cList.appendChild(el('p', 'cm-empty', 'Comments could not be loaded right now. Please refresh the page.')); });
    };
    cForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#c-name').value.trim(), text = $('#c-text').value.trim();
      if (!ownerKey && !name) { cSay(cStatus, 'err', 'Please enter your name.'); $('#c-name').focus(); return; }
      if (!ownerKey && !rating) { cSay(cStatus, 'err', 'Please give a rating from 1 to 5 stars.'); return; }
      if (text.length < 2) { cSay(cStatus, 'err', 'Please write a comment.'); $('#c-text').focus(); return; }
      cSubmit.disabled = true; cSubmit.classList.add('loading'); cSay(cStatus, 'ok', 'Posting…');
      api({ action: 'comment', name: name, rating: rating, text: text, website: cForm.website.value })
        .then(function (d) {
          rememberName(name); $('#c-text').value = ''; setRating(0); render(d);
          cSay(cStatus, 'ok', 'Thank you! Your comment has been posted.');
          var sec = $('#comments'); if (sec) sec.scrollIntoView({ behavior: 'smooth' });
        })
        .catch(function (er) { cSay(cStatus, 'err', er.message); })
        .then(function () { cSubmit.disabled = false; cSubmit.classList.remove('loading'); });
    });
    var ob = $('[data-owner-login]');
    if (ob) ob.addEventListener('click', function () {
      if (ownerKey) { ownerKey = ''; try { localStorage.removeItem(OWNER); } catch (e) {} applyOwner(); loadComments(); return; }
      var k = prompt('Enter the owner key'); if (!k) return;
      fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'checkOwner', ownerKey: k.trim() }) })
        .then(function (r) { if (!r.ok) throw new Error(); ownerKey = k.trim(); try { localStorage.setItem(OWNER, ownerKey); } catch (e) {} applyOwner(); loadComments(); })
        .catch(function () { alert('Wrong owner key.'); });
    });
    applyOwner(); loadComments();
  }

  /* ---------- analytics events (only if Google Analytics is configured) ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-track]');
    if (el && typeof window.gtag === 'function') {
      window.gtag('event', el.getAttribute('data-track'), { page_path: location.pathname, link_url: el.href || '' });
    }
  });
})();
