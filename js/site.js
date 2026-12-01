/* Mercado Guarani — site público (catálogo). Renderiza tudo a partir da configuração editável no painel. */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var PREVIEW = params.get('preview') === '1';
  var EMBED = params.get('embed') === '1';
  var S = { config: null, categories: [], products: [], catById: {}, catBySlug: {}, loaded: false };
  var heroTimer = null;

  // ---------------- utilidades ----------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function money(c) { return c == null ? '' : BRL.format(c / 100); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function ico(n, size, cls) { return window.mgIcon(n, size, cls); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  // Versão Supabase (GitHub Pages): dados vêm do Supabase e as fotos do Supabase Storage.
  var SB = window.MG_SUPABASE && window.MG_SUPABASE.url ? window.MG_SUPABASE : null;
  var SB_IMG = SB ? SB.url.replace(/\/+$/, '') + '/storage/v1/object/public/uploads/' : null;
  var HOME = SB ? './' : '/', ADMIN_URL = SB ? 'admin/' : '/admin';
  function safeImg(u) {
    u = u || '';
    if (/^\/?uploads\/[A-Za-z0-9._-]+$/.test(u)) return u;
    if (SB_IMG && u.indexOf(SB_IMG) === 0 && /^[A-Za-z0-9._-]+$/.test(u.slice(SB_IMG.length))) return u;
    return '';
  }

  function luminance(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return 0;
    var rgb = [m[1], m[2], m[3]].map(function (h) {
      var v = parseInt(h, 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }
  function onColor(hex) { return luminance(hex) > 0.45 ? '#0E1A33' : '#FFFFFF'; }

  function catIcon(icon, size) {
    if (!icon) return '';
    if (icon.indexOf('lucide:') === 0) return ico(icon.slice(7), size || 26);
    return '<span class="emoji" aria-hidden="true">' + esc(icon) + '</span>';
  }

  function effPrice(p) { return p.on_sale && p.promo_price_cents ? p.promo_price_cents : p.price_cents; }
  function discount(p) {
    if (!p.on_sale || !p.promo_price_cents || !p.price_cents || p.promo_price_cents >= p.price_cents) return 0;
    return Math.round((1 - p.promo_price_cents / p.price_cents) * 100);
  }
  function isNew(p) {
    var days = S.config.catalog.newDays;
    if (!days) return false;
    var t = Date.parse((p.created_at || '').replace(' ', 'T') + 'Z');
    return t && (Date.now() - t) < days * 86400000;
  }

  // ---------------- WhatsApp / endereço ----------------
  function waNumber() {
    var d = (S.config.contact.whatsapp || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length <= 11) d = '55' + d;
    return d;
  }
  function waLink(msg) {
    var n = waNumber();
    if (!n) return '';
    return 'https://wa.me/' + n + (msg ? '?text=' + encodeURIComponent(msg) : '');
  }
  function productMsg(p) {
    var price = effPrice(p);
    var tpl = S.config.contact.productMessage || '';
    return tpl.replace(/\{produto\}/g, p.name + (p.brand ? ' ' + p.brand : '') + (p.unit ? ' ' + p.unit : ''))
      .replace(/\{preco\}/g, price != null ? money(price) : 'sem preço')
      .replace(/\{marca\}/g, p.brand || '');
  }
  function addressLines() {
    var a = S.config.address;
    var l1 = [a.street, a.number].filter(Boolean).join(', ') + (a.complement ? ' - ' + a.complement : '');
    var l2 = [a.neighborhood, [a.city, a.state].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
    var l3 = a.zip ? 'CEP ' + a.zip : '';
    return [l1, l2, l3].filter(function (x) { return x && x.trim(); });
  }
  function addressQuery() {
    var a = S.config.address;
    return [a.street, a.number, a.neighborhood, a.city, a.state, a.zip].filter(Boolean).join(', ');
  }
  function hasAddress() { var a = S.config.address; return !!(a.street || a.city); }
  function directionsUrl() {
    var a = S.config.address;
    if (a.mapsLink) return a.mapsLink;
    if (!hasAddress()) return '';
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(addressQuery());
  }

  // Resolve links especiais configurados no painel
  function resolveLink(l) {
    if (!l) return { href: '', ext: false };
    if (l === 'whatsapp') return { href: waLink(S.config.contact.whatsappMessage), ext: true };
    if (l === 'mapa') return { href: directionsUrl(), ext: true };
    if (/^https?:/i.test(l)) return { href: l, ext: true };
    return { href: l, ext: false };
  }
  function linkAttrs(l) {
    var r = resolveLink(l);
    if (!r.href) return 'href="#contato"';
    return 'href="' + esc(r.href) + '"' + (r.ext ? ' target="_blank" rel="noopener"' : '');
  }

  // ---------------- tema ----------------
  var loadedFonts = {};
  function loadFont(name) {
    if (!name || loadedFonts[name]) return;
    loadedFonts[name] = true;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@400;500;600;700;800&display=swap';
    document.head.appendChild(l);
  }
  function applyTheme() {
    var t = S.config.theme, r = document.documentElement.style;
    loadFont(t.headingFont); loadFont(t.bodyFont);
    var vars = {
      '--primary': t.primary, '--primary-dark': t.primaryDark, '--accent': t.accent, '--bg': t.background, '--surface': t.surface,
      '--text': t.text, '--muted': t.muted, '--header-bg': t.headerBg, '--header-text': t.headerText, '--footer-bg': t.footerBg,
      '--footer-text': t.footerText, '--price': t.price, '--promo': t.promo,
      '--on-primary': onColor(t.primary), '--on-accent': onColor(t.accent), '--on-primary-dark': onColor(t.primaryDark),
      '--font-head': '"' + t.headingFont + '", system-ui, sans-serif', '--font-body': '"' + t.bodyFont + '", system-ui, sans-serif',
      '--fs': t.baseFontSize + 'px', '--h-scale': t.headingScale / 100, '--h-weight': t.headingWeight,
      '--radius': t.radius + 'px', '--btn-radius': t.buttonRadius + 'px',
      '--cols-d': t.cardColumnsDesktop, '--cols-m': t.cardColumnsMobile,
    };
    var btnBg = t.buttonColor === 'primary' ? t.primary : t.accent;
    vars['--btn-bg'] = btnBg; vars['--btn-fg'] = onColor(btnBg);
    Object.keys(vars).forEach(function (k) { r.setProperty(k, vars[k]); });
    var b = document.body;
    b.className = [
      'btn-' + t.buttonStyle, 'btn-' + t.buttonSize, t.buttonUppercase ? 'btn-upper' : '',
      'card-' + t.cardLayout, 'shadow-' + t.cardShadow, 'fit-' + t.cardImageFit,
      S.config.header.sticky ? 'sticky-header' : '', PREVIEW ? 'is-preview' : '',
    ].join(' ');
    document.title = (S.config.seo.title || S.config.store.name);
    var tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = t.primary;
  }

  // ---------------- dados ----------------
  function indexData() {
    S.catById = {}; S.catBySlug = {};
    S.categories.forEach(function (c) {
      S.catById[c.id] = c; S.catBySlug[c.slug] = c;
      c.children.forEach(function (s) { s.parent = c; S.catById[s.id] = s; S.catBySlug[s.slug] = s; });
    });
    S.products.forEach(function (p) {
      var c = S.catById[p.category_id], s = S.catById[p.subcategory_id];
      p._cat = c || null; p._sub = s || null;
      p._search = norm([p.name, p.brand, c && c.name, s && s.name, p.unit].join(' '));
    });
  }
  function visibleProducts() {
    var showUn = S.config.catalog.showUnavailable;
    return S.products.filter(function (p) { return showUn || p.available; });
  }
  function load() {
    var staticUrl = document.body.getAttribute('data-static');
    var req;
    if (SB && PREVIEW) {
      // Pré-visualização do rascunho: precisa da sessão do administrador (carrega o módulo completo)
      req = loadScript(SB.backend || 'js/backend.js').then(function () { return window.MGBackend.api('GET', '/api/site?preview=1'); });
    } else if (SB) {
      // Visitante: uma única chamada leve ao Supabase, sem bibliotecas extras
      req = fetch(SB.url.replace(/\/+$/, '') + '/rest/v1/rpc/site_public', {
        method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'Content-Type': 'application/json' }, body: '{}',
      }).then(function (r) { if (!r.ok) throw new Error('Falha ao carregar'); return r.json(); })
        .then(function (d) { if (!d || !d.config) throw new Error('Banco ainda não configurado'); return d; });
    } else {
      req = fetch(staticUrl || ('/api/site' + (PREVIEW ? '?preview=1' : '')), { credentials: 'same-origin' })
        .then(function (r) { if (!r.ok) throw new Error('Falha ao carregar'); return r.json(); });
    }
    return req
      .then(function (d) {
        if (!S.config || !EMBED) S.config = d.config;
        S.categories = d.categories; S.products = d.products;
        indexData();
        S.loaded = true;
      });
  }

  // ---------------- componentes ----------------
  function productImage(p, size) {
    var img = safeImg(p.image);
    if (img) return '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">';
    var c = p._cat || {}, s = p._sub || {};
    var color = c.color || S.config.theme.primary;
    return '<div class="ph" style="--c:' + esc(color) + '">' + catIcon(s.icon || c.icon || '🛒', size || 40) + '</div>';
  }

  function productCard(p) {
    var cfg = S.config, t = cfg.theme, d = discount(p), price = effPrice(p);
    var badges = '';
    if (!p.available) badges += '<span class="badge badge-off">' + esc(cfg.catalog.unavailableText) + '</span>';
    else if (d) badges += '<span class="badge badge-promo">-' + d + '%</span>';
    else if (p.on_sale && cfg.catalog.promoBadge) badges += '<span class="badge badge-promo">' + esc(cfg.catalog.promoBadge) + '</span>';
    if (p.available && p.featured && cfg.catalog.featuredBadge) badges += '<span class="badge badge-feat">' + ico('star', 12) + esc(cfg.catalog.featuredBadge) + '</span>';
    else if (p.available && isNew(p) && cfg.catalog.newBadge) badges += '<span class="badge badge-new">' + esc(cfg.catalog.newBadge) + '</span>';
    var wa = waLink(productMsg(p));
    var btn = '';
    if (t.cardShowButton) {
      btn = wa
        ? '<a class="card-btn card-btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener" data-stop title="' + esc(t.cardButtonText) + '" aria-label="' + esc(t.cardButtonText + ': ' + p.name) + '">' + ico('whatsapp', 16) + '<span>' + esc(t.cardButtonText) + '</span></a>'
        : '<button class="card-btn" type="button" data-open="' + p.id + '">' + ico('eye', 16) + '<span>Ver detalhes</span></button>';
    }
    btn = '<div class="card-actions' + (btn ? '' : ' single') + '">' + btn + cartButton(p) + '</div>';
    return '<article class="pcard' + (p.available ? '' : ' is-off') + '" data-open="' + p.id + '" tabindex="0" aria-label="' + esc(p.name) + '">' +
      '<div class="pcard-img">' + productImage(p) + '<div class="badges">' + badges + '</div></div>' +
      '<div class="pcard-body">' +
        (t.cardShowBrand && p.brand ? '<div class="pcard-brand">' + esc(p.brand) + '</div>' : '') +
        '<h3 class="pcard-name">' + esc(p.name) + '</h3>' +
        (p.unit ? '<div class="pcard-unit">' + esc(p.unit) + '</div>' : '') +
        '<div class="pcard-price">' +
          (d ? '<span class="old">' + money(p.price_cents) + '</span>' : '') +
          (price != null ? '<span class="now' + (d ? ' promo' : '') + '">' + money(price) + '</span>' : '<span class="now ask">Consulte</span>') +
        '</div>' + btn +
      '</div></article>';
  }

  function cartButton(p, big) {
    var cls = big ? 'btn btn-cart' : 'card-btn card-btn-cart';
    if (!p.available) {
      return '<button class="' + cls + '" type="button" disabled aria-label="Produto indisponível">' + ico('shopping-cart', big ? 20 : 16) + '<span>Indisponível</span></button>';
    }
    return '<button class="' + cls + '" type="button" data-add-cart="' + p.id + '" title="Adicionar ao carrinho" aria-label="Adicionar ao carrinho: ' + esc(p.name) + '">' +
      ico('shopping-cart', big ? 20 : 16) + '<span>' + (big ? 'Adicionar ao carrinho' : 'Adicionar') + '</span></button>';
  }

  // ---------------- carrinho (salvo no navegador do visitante) ----------------
  var CART_KEY = 'mg_cart_v1', CART_MAX_QTY = 99, cartMem = null;
  function cartLoad() {
    var raw = null;
    try { raw = window.localStorage.getItem(CART_KEY); } catch (e) { raw = cartMem; }
    var data;
    try { data = JSON.parse(raw || '[]'); } catch (e) { data = []; }
    if (data && !Array.isArray(data) && Array.isArray(data.items)) data = data.items;
    if (!Array.isArray(data)) data = [];
    var seen = {}, out = [];
    data.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var id = Number(it.id), qty = Math.floor(Number(it.qty));
      if (!isFinite(id) || id <= 0 || Math.floor(id) !== id || seen[id]) return;
      if (!isFinite(qty) || qty < 1) return;
      seen[id] = true;
      out.push({ id: id, qty: Math.min(qty, CART_MAX_QTY), name: typeof it.name === 'string' ? it.name.slice(0, 200) : '' });
    });
    return out;
  }
  function cartSave(items) {
    var raw = JSON.stringify({ v: 1, items: items });
    try { window.localStorage.setItem(CART_KEY, raw); } catch (e) { cartMem = raw; }
  }
  function productById(id) { return S.products.filter(function (x) { return x.id === Number(id); })[0]; }
  // Situação atual de cada item, sempre com o preço atual do catálogo
  function cartLines() {
    return cartLoad().map(function (it) {
      var p = productById(it.id);
      var ok = !!(p && p.available);
      var unit = p ? effPrice(p) : null;
      return { id: it.id, qty: it.qty, p: p, ok: ok, name: p ? p.name : (it.name || 'Produto removido do catálogo'),
        unit: ok ? unit : null, sub: ok && unit != null ? unit * it.qty : null };
    });
  }
  function cartCount() { return cartLines().reduce(function (n, l) { return n + (l.ok ? l.qty : 0); }, 0); }
  function cartAdd(id) {
    var p = productById(id);
    if (!p || !p.available) { toast('Este produto não está disponível no momento.', 'err'); return; }
    var items = cartLoad(), found = items.filter(function (x) { return x.id === p.id; })[0];
    if (found) {
      if (found.qty >= CART_MAX_QTY) { toast('Quantidade máxima atingida para este produto.', 'err'); return; }
      found.qty += 1; found.name = p.name;
    } else items.push({ id: p.id, qty: 1, name: p.name });
    cartSave(items);
    cartRefresh();
    toast('Produto adicionado ao carrinho!', 'ok', true);
  }
  function cartSetQty(id, qty) {
    var items = cartLoad();
    items = items.map(function (x) { if (x.id === Number(id)) x.qty = Math.min(CART_MAX_QTY, qty); return x; }).filter(function (x) { return x.qty >= 1; });
    cartSave(items);
    cartRefresh();
  }
  function cartRemove(id) { cartSave(cartLoad().filter(function (x) { return x.id !== Number(id); })); cartRefresh(); }
  function cartClear() { cartSave([]); cartRefresh(); }

  function cartOrderMessage(lines) {
    var ok = lines.filter(function (l) { return l.ok; });
    var total = 0, ask = false;
    var body = ok.map(function (l, i) {
      var p = l.p, title = p.name + (p.brand ? ' ' + p.brand : '') + (p.unit ? ' ' + p.unit : '');
      if (l.unit == null) { ask = true; return (i + 1) + '. ' + title + '\n   ' + l.qty + ' x preço a consultar'; }
      total += l.sub;
      return (i + 1) + '. ' + title + '\n   ' + l.qty + ' x ' + money(l.unit) + ' = ' + money(l.sub);
    }).join('\n\n');
    return 'Olá, ' + S.config.store.name + '! Gostaria de fazer este pedido:\n\n' + body +
      '\n\n*Total: ' + money(total) + '*' + (ask ? '\n(alguns itens com preço a consultar)' : '') +
      '\n\nPedido montado pelo catálogo do site.';
  }

  function cartPanelHtml() {
    var lines = cartLines();
    var valid = lines.filter(function (l) { return l.ok; });
    var total = valid.reduce(function (s, l) { return s + (l.sub || 0); }, 0);
    var count = valid.reduce(function (s, l) { return s + l.qty; }, 0);
    var hasAsk = valid.some(function (l) { return l.unit == null; });
    var num = waNumber();
    var head = '<div class="cart-top"><h2 id="cart-title">' + ico('shopping-cart', 24) + 'Seu carrinho</h2>' +
      '<button class="icon-btn" type="button" data-cart-close aria-label="Fechar carrinho">' + ico('x', 26) + '</button></div>';
    if (!lines.length) {
      return head + '<div class="cart-empty">' + ico('shopping-cart', 54) + '<p>Seu carrinho está vazio.</p>' +
        '<p class="muted">Toque em <strong>Adicionar</strong> nos produtos para montar seu pedido.</p>' +
        '<button class="btn btn-main" type="button" data-cart-close>Ver produtos</button></div>';
    }
    var list = '<ul class="cart-list">' + lines.map(function (l) {
      var p = l.p;
      var thumb = p ? productImage(p, 26) : '<div class="ph" style="--c:#5c6475">' + ico('package', 26) + '</div>';
      var info = p && (p.brand || p.unit) ? '<small>' + esc([p.brand, p.unit].filter(Boolean).join(' · ')) + '</small>' : '';
      var priceLine = l.ok
        ? (l.unit != null ? '<div class="ci-unit">' + money(l.unit) + ' cada</div>' : '<div class="ci-unit">Preço a consultar</div>')
        : '<div class="ci-warn">' + ico('circle-exclamation-point', 16) + (p ? 'Indisponível no momento' : 'Produto não está mais no catálogo') + ' — não entra no pedido</div>';
      var qty = l.ok
        ? '<div class="qty" role="group" aria-label="Quantidade de ' + esc(l.name) + '">' +
            '<button type="button" data-cart-dec="' + l.id + '" aria-label="Diminuir quantidade">' + ico('minus', 20) + '</button>' +
            '<span aria-live="polite">' + l.qty + '</span>' +
            '<button type="button" data-cart-inc="' + l.id + '" aria-label="Aumentar quantidade"' + (l.qty >= CART_MAX_QTY ? ' disabled' : '') + '>' + ico('plus', 20) + '</button></div>'
        : '';
      return '<li class="ci' + (l.ok ? '' : ' is-off') + '"><div class="ci-thumb">' + thumb + '</div><div class="ci-main">' +
        '<div class="ci-name">' + esc(l.name) + info + '</div>' + priceLine +
        '<div class="ci-row">' + qty + (l.sub != null ? '<strong class="ci-sub">' + money(l.sub) + '</strong>' : '') + '</div>' +
        '<button class="ci-remove" type="button" data-cart-remove="' + l.id + '">' + ico('trash', 16) + 'Remover</button>' +
        '</div></li>';
    }).join('') + '</ul>';
    var foot = '<div class="cart-foot">' +
      '<div class="cart-total"><span>Total (' + count + ' ' + (count === 1 ? 'item' : 'itens') + ')</span><strong>' + money(total) + '</strong></div>' +
      (hasAsk ? '<p class="cart-note">Alguns itens têm preço a consultar e não estão somados.</p>' : '') +
      (num ? '' : '<p class="cart-note warn">' + ico('circle-exclamation-point', 16) + 'O WhatsApp da loja ainda não foi configurado. Cadastre o número no painel em “Contato”.</p>') +
      '<button class="btn btn-wa cart-send" type="button" data-cart-send' + (num && valid.length ? '' : ' disabled') + '>' + ico('whatsapp', 22) + 'Finalizar pedido pelo WhatsApp</button>' +
      '<div class="cart-more"><button class="btn btn-ghost" type="button" data-cart-close>Continuar comprando</button>' +
      '<button class="link-btn cart-clear" type="button" data-cart-clear>' + ico('trash', 16) + 'Esvaziar carrinho</button></div>' +
      '<p class="cart-info">O pagamento é feito na loja ou combinado pelo WhatsApp.</p></div>';
    return head + list + foot;
  }
  function cartRoot() {
    var r = document.getElementById('cart-root');
    if (!r) { r = document.createElement('div'); r.id = 'cart-root'; document.body.appendChild(r); }
    return r;
  }
  function cartIsOpen() { var c = $('#cart-root .cart'); return !!(c && !c.hidden); }
  function cartOpen() {
    var r = cartRoot();
    r.innerHTML = '<div class="cart" role="dialog" aria-modal="true" aria-labelledby="cart-title"><div class="cart-bg" data-cart-close></div>' +
      '<aside class="cart-panel">' + cartPanelHtml() + '</aside></div>';
    document.body.classList.add('modal-open');
    var x = $('.cart-top .icon-btn', r); if (x) x.focus({ preventScroll: true });
  }
  function cartClose() {
    var r = cartRoot();
    if (!r.innerHTML) return;
    r.innerHTML = '';
    if (!$('#modal-root .modal') && !$('.drawer.open')) document.body.classList.remove('modal-open');
    var b = $('.hdr-cart'); if (b) b.focus({ preventScroll: true });
  }
  function cartRefresh() {
    var n = cartCount();
    $$('.cart-count').forEach(function (el) { el.textContent = n > 99 ? '99+' : String(n); el.hidden = !n; });
    $$('.hdr-cart').forEach(function (b) { b.setAttribute('aria-label', 'Abrir carrinho, ' + n + (n === 1 ? ' item' : ' itens')); });
    if (cartIsOpen()) {
      var panel = $('#cart-root .cart-panel'), y = panel.scrollTop;
      var focusSel = document.activeElement && document.activeElement.closest('#cart-root') ? cartFocusKey(document.activeElement) : null;
      panel.innerHTML = cartPanelHtml();
      panel.scrollTop = y;
      if (focusSel) { var f = $(focusSel, panel); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    }
  }
  function cartFocusKey(el) {
    var attrs = ['data-cart-inc', 'data-cart-dec'];
    for (var i = 0; i < attrs.length; i++) if (el.hasAttribute(attrs[i])) return '[' + attrs[i] + '="' + el.getAttribute(attrs[i]) + '"]';
    return null;
  }

  var toastTimer;
  function toast(msg, kind, withCart) {
    var root = $('#toast-root'); if (!root) return;
    clearTimeout(toastTimer);
    root.innerHTML = '<div class="toast toast-' + (kind || 'ok') + '">' + ico(kind === 'err' ? 'circle-exclamation-point' : 'circle-check', 20) +
      '<span>' + esc(msg) + '</span>' + (withCart ? '<button type="button" data-cart-open>Ver carrinho</button>' : '') + '</div>';
    toastTimer = setTimeout(function () { root.innerHTML = ''; }, 5000);
  }

  function productList(list, layout) {
    if (!list.length) return '<p class="empty">' + esc(S.config.catalog.emptyText) + '</p>';
    if (layout === 'carousel') {
      return '<div class="rail"><button class="rail-btn prev" type="button" aria-label="Anterior">' + ico('chevron-left', 22) + '</button>' +
        '<div class="rail-track">' + list.map(productCard).join('') + '</div>' +
        '<button class="rail-btn next" type="button" aria-label="Próximo">' + ico('chevron-right', 22) + '</button></div>';
    }
    return '<div class="pgrid">' + list.map(productCard).join('') + '</div>';
  }

  function sectionHead(s, extra) {
    if (!s.title && !s.subtitle) return '';
    return '<div class="sec-head"><div>' +
      (s.title ? '<h2>' + (s.icon ? '<span class="sec-ico">' + ico(s.icon, 22) + '</span>' : '') + esc(s.title) + '</h2>' : '') +
      (s.subtitle ? '<p>' + esc(s.subtitle) + '</p>' : '') + '</div>' + (extra || '') + '</div>';
  }

  function previewHint(text) { return PREVIEW ? '<div class="pv-hint">' + ico('info', 16) + '<span>' + esc(text) + ' <em>(aviso visível só na prévia)</em></span></div>' : ''; }

  function logoHtml() {
    var st = S.config.store, logo = safeImg(st.logo);
    return '<a class="brand" href="#/" aria-label="' + esc(st.name) + ' - início">' +
      (logo ? '<img src="' + esc(logo) + '" alt="' + esc(st.name) + '" style="height:' + st.logoHeight + 'px">' :
        '<span class="brand-mark">' + ico('shopping-basket', 22) + '</span>') +
      (st.showName || !logo ? '<span class="brand-text"><strong>' + esc(st.name) + '</strong>' + (st.tagline ? '<small>' + esc(st.tagline) + '</small>' : '') + '</span>' : '') +
      '</a>';
  }

  function searchBox(id, placeholder, big) {
    return '<form class="search' + (big ? ' search-big' : '') + '" role="search" data-search>' +
      '<span class="search-ico">' + ico('search', big ? 22 : 18) + '</span>' +
      '<input type="search" name="q" id="' + id + '" autocomplete="off" placeholder="' + esc(placeholder || 'Buscar produtos, marcas ou categorias') + '" aria-label="Buscar produtos">' +
      '<button type="submit" class="search-go">' + (big ? 'Buscar' : ico('arrow-right', 18)) + '</button>' +
      '<div class="suggest" hidden></div></form>';
  }

  // ---------------- cabeçalho / rodapé ----------------
  function renderHeader() {
    var h = S.config.header, an = h.announcement, wa = waLink(S.config.contact.whatsappMessage);
    var bar = an.enabled && an.text ? '<div class="announce" style="background:' + esc(an.bg) + ';color:' + esc(an.color) + '">' +
      (an.icon ? ico(an.icon, 16) : '') + '<span>' + esc(an.text) + '</span></div>' : '';
    var links = h.links.map(function (l) { return '<a ' + linkAttrs(l.target) + '>' + esc(l.label) + '</a>'; }).join('');
    return bar + '<header class="site-header" id="topo"><div class="wrap hdr">' +
      '<button class="icon-btn menu-btn" type="button" aria-label="Abrir menu" data-menu>' + ico('menu', 24) + '</button>' +
      logoHtml() +
      (h.showSearch ? '<div class="hdr-search">' + searchBox('q-top') + '</div>' : '<div class="hdr-space"></div>') +
      (h.showWhatsapp && wa ? '<a class="hdr-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ico('whatsapp', 20) + '<span>' + esc(h.whatsappText) + '</span></a>' : '') +
      '<button class="hdr-cart" type="button" data-cart-open aria-label="Abrir carrinho">' + ico('shopping-cart', 22) + '<span class="hdr-cart-txt">Carrinho</span>' +
        '<span class="cart-count" aria-hidden="true" hidden>0</span></button>' +
      (h.showSearch ? '<button class="icon-btn search-toggle" type="button" aria-label="Buscar" data-search-toggle>' + ico('search', 22) + '</button>' : '') +
      '</div>' +
      (links ? '<nav class="hdr-nav" aria-label="Principal"><div class="wrap">' + links +
        '</div></nav>' : '') +
      (h.showSearch ? '<div class="mobile-search" hidden><div class="wrap">' + searchBox('q-mobile') + '</div></div>' : '') +
      '</header>';
  }

  function renderDrawer() {
    var h = S.config.header;
    return '<div class="drawer" hidden><div class="drawer-bg" data-close-drawer></div><aside class="drawer-panel" aria-label="Menu">' +
      '<div class="drawer-top">' + logoHtml() + '<button class="icon-btn" type="button" data-close-drawer aria-label="Fechar">' + ico('x', 24) + '</button></div>' +
      '<nav class="drawer-links">' + h.links.map(function (l) { return '<a ' + linkAttrs(l.target) + ' data-close-drawer>' + esc(l.label) + '</a>'; }).join('') + '</nav>' +
      '<div class="drawer-title">Categorias</div><nav class="drawer-cats">' +
      S.categories.map(function (c) {
        return '<a href="#/categoria/' + esc(c.slug) + '" data-close-drawer><span class="dc-ico">' + catIcon(c.icon, 20) + '</span>' + esc(c.name) + '</a>';
      }).join('') + '</nav></aside></div>';
  }

  function renderFooter() {
    var f = S.config.footer, ct = S.config.contact, st = S.config.store;
    var year = new Date().getFullYear();
    var cols = '';
    var social = '';
    if (f.showSocial) {
      if (ct.instagram) social += '<a href="' + esc(socialUrl(ct.instagram, 'instagram')) + '" target="_blank" rel="noopener" aria-label="Instagram">' + ico('instagram', 20) + '</a>';
      if (ct.facebook) social += '<a href="' + esc(socialUrl(ct.facebook, 'facebook')) + '" target="_blank" rel="noopener" aria-label="Facebook">' + ico('facebook', 20) + '</a>';
      var wa = waLink(ct.whatsappMessage);
      if (wa) social += '<a href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="WhatsApp">' + ico('whatsapp', 20) + '</a>';
    }
    cols += '<div class="fcol fbrand">' + logoHtml() + (f.text ? '<p>' + nl2br(f.text) + '</p>' : '') + (social ? '<div class="social">' + social + '</div>' : '') + '</div>';
    if (f.showCategories && S.categories.length) {
      cols += '<div class="fcol"><h4>Departamentos</h4><ul>' + S.categories.slice(0, 9).map(function (c) {
        return '<li><a href="#/categoria/' + esc(c.slug) + '">' + esc(c.name) + '</a></li>';
      }).join('') + '</ul></div>';
    }
    if (f.showContact) {
      var items = '';
      if (waNumber()) items += '<li><a href="' + esc(waLink(ct.whatsappMessage)) + '" target="_blank" rel="noopener">' + ico('whatsapp', 16) + formatPhone(ct.whatsapp) + '</a></li>';
      if (ct.phone) items += '<li><a href="tel:' + esc(ct.phone.replace(/[^\d+]/g, '')) + '">' + ico('phone', 16) + esc(ct.phone) + '</a></li>';
      if (ct.email) items += '<li><a href="mailto:' + esc(ct.email) + '">' + ico('mail', 16) + esc(ct.email) + '</a></li>';
      var al = addressLines();
      if (al.length) items += '<li><a ' + linkAttrs('mapa') + '>' + ico('map-pin', 16) + '<span>' + al.map(esc).join('<br>') + '</span></a></li>';
      if (items) cols += '<div class="fcol"><h4>Contato</h4><ul class="ficons">' + items + '</ul></div>';
    }
    if (f.showHours && S.config.hours.length) {
      cols += '<div class="fcol"><h4>Horário de funcionamento</h4><ul class="fhours">' + S.config.hours.map(function (h) {
        return '<li><span>' + esc(h.label) + '</span><strong>' + esc(h.value) + '</strong></li>';
      }).join('') + '</ul></div>';
    }
    return '<footer class="site-footer"><div class="wrap fgrid">' + cols + '</div>' +
      '<div class="fbottom"><div class="wrap">' +
      '<span>' + esc((f.copyright || '').replace(/\{ano\}/g, year).replace(/\{loja\}/g, st.name)) + '</span>' +
      (f.note ? '<small>' + esc(f.note) + '</small>' : '') + '</div></div></footer>';
  }
  function socialUrl(v, net) {
    if (/^https?:\/\//i.test(v)) return v;
    var h = v.replace(/^@/, '').replace(/^(www\.)?(instagram|facebook)\.com\//i, '');
    return 'https://' + (net === 'instagram' ? 'instagram.com/' : 'facebook.com/') + h;
  }
  function formatPhone(v) {
    var d = (v || '').replace(/\D/g, '');
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return esc(v);
  }

  // ---------------- seções da página inicial ----------------
  var SECTIONS = {
    hero: function () {
      var b = S.config.banners;
      var slides = b.slides.filter(function (x) { return x.visible; });
      if (!slides.length) return PREVIEW ? previewHint('Nenhum banner visível. Adicione banners no painel em "Banners".') : '';
      return '<div class="hero hero-' + b.height + '" data-autoplay="' + (b.autoplay ? b.interval : 0) + '">' +
        '<div class="hero-track">' + slides.map(function (sl, i) {
          var img = safeImg(sl.image), imgM = safeImg(sl.imageMobile);
          var bg = img ? '<picture class="hero-bg">' + (imgM ? '<source media="(max-width: 700px)" srcset="' + esc(imgM) + '">' : '') +
            '<img src="' + esc(img) + '" alt="" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + '></picture><div class="hero-shade" style="opacity:' + (sl.overlay / 100) + '"></div>' :
            '<div class="hero-art" aria-hidden="true"><span class="blob b1"></span><span class="blob b2"></span><span class="hero-art-ico">' + ico(sl.icon || 'shopping-basket', 150) + '</span></div>';
          var r = resolveLink(sl.buttonLink);
          return '<div class="hero-slide' + (img ? ' has-img' : '') + ' al-' + sl.align + '">' + bg +
            '<div class="wrap hero-inner"><div class="hero-copy">' +
            (sl.eyebrow ? '<span class="eyebrow">' + esc(sl.eyebrow) + '</span>' : '') +
            (sl.title ? '<h1 class="hero-title">' + esc(sl.title) + '</h1>' : '') +
            (sl.subtitle ? '<p>' + esc(sl.subtitle) + '</p>' : '') +
            (sl.buttonText && r.href ? '<a class="btn btn-main btn-hero" ' + linkAttrs(sl.buttonLink) + '>' + esc(sl.buttonText) + ico('arrow-right', 18) + '</a>' : '') +
            '</div></div></div>';
        }).join('') + '</div>' +
        (slides.length > 1 ? '<button class="hero-nav prev" type="button" aria-label="Banner anterior">' + ico('chevron-left', 26) + '</button>' +
          '<button class="hero-nav next" type="button" aria-label="Próximo banner">' + ico('chevron-right', 26) + '</button>' +
          '<div class="hero-dots">' + slides.map(function (_, i) { return '<button type="button" aria-label="Banner ' + (i + 1) + '"' + (i ? '' : ' class="on"') + '></button>'; }).join('') + '</div>' : '') +
        '</div>';
    },
    search: function (s) {
      return '<div class="wrap narrow center search-sec">' + sectionHead(s) + searchBox('q-' + s.id, s.placeholder, true) +
        '<div class="search-tags">' + popularTerms().map(function (t) { return '<a href="#/busca/' + encodeURIComponent(t) + '">' + esc(t) + '</a>'; }).join('') + '</div></div>';
    },
    quickCategories: function (s) {
      return '<div class="wrap">' + sectionHead(s) + '<div class="quick ' + (s.style === 'chips' ? 'quick-chips' : 'quick-icons') + '">' +
        S.categories.map(function (c) {
          var img = safeImg(c.image);
          return '<a class="qcat" href="#/categoria/' + esc(c.slug) + '" style="--c:' + esc(c.color || S.config.theme.primary) + '">' +
            '<span class="qcat-ico">' + (img && s.style !== 'chips' ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : catIcon(c.icon, 26)) + '</span>' +
            '<span class="qcat-name">' + esc(c.name) + '</span></a>';
        }).join('') + '</div></div>';
    },
    promotions: function (s) { return productSection(s, visibleProducts().filter(function (p) { return p.on_sale && p.promo_price_cents; }), '#/ofertas'); },
    featured: function (s) { return productSection(s, visibleProducts().filter(function (p) { return p.featured; }), '#/destaques'); },
    recent: function (s) {
      var list = visibleProducts().slice().sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || '') || b.id - a.id; });
      return productSection(s, list, '#/novidades');
    },
    categoryProducts: function (s) {
      var c = S.catById[s.categoryId];
      if (!c) return '<div class="wrap">' + sectionHead(s) + previewHint('Escolha a categoria desta seção no Editor visual.') + '</div>';
      var list = visibleProducts().filter(function (p) { return p.category_id === c.id || p.subcategory_id === c.id; });
      return productSection(s, list, '#/categoria/' + c.slug);
    },
    categories: function (s) {
      return '<div class="wrap">' + sectionHead(s) + '<div class="dept' + (s.style === 'compact' ? ' dept-compact' : '') + '">' +
        S.categories.map(function (c) {
          var img = safeImg(c.image);
          var count = S.products.filter(function (p) { return p.category_id === c.id; }).length;
          return '<a class="dcard" href="#/categoria/' + esc(c.slug) + '" style="--c:' + esc(c.color || S.config.theme.primary) + '">' +
            '<div class="dcard-media">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="dcard-ico">' + catIcon(c.icon, 42) + '</span>') + '</div>' +
            '<div class="dcard-body"><h3>' + esc(c.name) + '</h3>' +
            '<p>' + c.children.slice(0, 4).map(function (x) { return esc(x.name); }).join(' · ') + (c.children.length > 4 ? ' e mais' : '') + '</p>' +
            '<span class="dcard-link">' + count + ' produto' + (count === 1 ? '' : 's') + ico('arrow-right', 16) + '</span></div></a>';
        }).join('') + '</div></div>';
    },
    about: function (s) { return textBlock(s, true); },
    text: function (s) { return textBlock(s, false); },
    features: function (s) {
      return '<div class="wrap">' + sectionHead(s) + '<div class="feats">' + (s.items || []).map(function (it) {
        return '<div class="feat"><span class="feat-ico">' + ico(it.icon, 26) + '</span><div><h3>' + esc(it.title) + '</h3><p>' + esc(it.text) + '</p></div></div>';
      }).join('') + '</div></div>';
    },
    banner: function (s) {
      var img = safeImg(s.image);
      return '<div class="wrap"><div class="pbanner pb-' + s.height + ' al-' + s.align + (img ? ' has-img' : '') + '">' +
        (img ? '<img src="' + esc(img) + '" alt="" loading="lazy"><div class="hero-shade" style="opacity:' + (s.overlay / 100) + '"></div>' : '<span class="blob b1"></span><span class="blob b2"></span>') +
        '<div class="pbanner-copy">' + (s.title ? '<h2>' + esc(s.title) + '</h2>' : '') + (s.subtitle ? '<p>' + esc(s.subtitle) + '</p>' : '') +
        (s.buttonText ? '<a class="btn btn-main" ' + linkAttrs(s.buttonLink) + '>' + esc(s.buttonText) + ico('arrow-right', 18) + '</a>' : '') +
        '</div></div></div>';
    },
    location: function (s) {
      var lines = addressLines(), a = S.config.address, dir = directionsUrl();
      var hours = S.config.hours;
      var map = s.showMap && hasAddress()
        ? '<div class="map"><iframe title="Mapa" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=' + encodeURIComponent(addressQuery()) + '&output=embed"></iframe></div>'
        : '<div class="map map-empty">' + ico('map', 54) + '<p>' + (hasAddress() ? 'Mapa desativado' : 'Endereço em breve') + '</p></div>';
      return '<div class="wrap">' + sectionHead(s) + (hasAddress() ? '' : previewHint('Preencha o endereço no painel em "Endereço" para mostrar o mapa e o botão Como chegar.')) +
        '<div class="loc">' + map + '<div class="loc-card">' +
        '<div class="loc-item"><span class="loc-ico">' + ico('map-pin', 22) + '</span><div><h3>Endereço</h3>' +
        (lines.length ? '<p>' + lines.map(esc).join('<br>') + '</p>' : '<p class="muted">Endereço em breve.</p>') +
        (a.reference ? '<p class="muted small">' + esc(a.reference) + '</p>' : '') + '</div></div>' +
        '<div class="loc-item"><span class="loc-ico">' + ico('clock', 22) + '</span><div><h3>Horário de funcionamento</h3>' +
        (hours.length ? '<ul class="hours">' + hours.map(function (h) { return '<li><span>' + esc(h.label) + '</span><strong>' + esc(h.value) + '</strong></li>'; }).join('') + '</ul>' : '<p class="muted">Horário em breve.</p>') +
        '</div></div>' +
        '<div class="loc-actions">' +
        (dir ? '<a class="btn btn-main" href="' + esc(dir) + '" target="_blank" rel="noopener">' + ico('navigation', 18) + 'Como chegar</a>' : '') +
        (waNumber() ? '<a class="btn btn-ghost" href="' + esc(waLink(S.config.contact.whatsappMessage)) + '" target="_blank" rel="noopener">' + ico('whatsapp', 18) + 'WhatsApp</a>' : '') +
        '</div></div></div></div>';
    },
    contact: function (s) {
      var ct = S.config.contact, items = '';
      if (waNumber()) items += contactCard('whatsapp', 'WhatsApp', formatPhone(ct.whatsapp), waLink(ct.whatsappMessage), true, 'Chamar agora');
      if (ct.phone) items += contactCard('phone', 'Telefone', esc(ct.phone), 'tel:' + ct.phone.replace(/[^\d+]/g, ''), false, 'Ligar');
      if (ct.email) items += contactCard('mail', 'E-mail', esc(ct.email), 'mailto:' + ct.email, false, 'Enviar e-mail');
      if (ct.instagram) items += contactCard('instagram', 'Instagram', esc('@' + ct.instagram.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '')), socialUrl(ct.instagram, 'instagram'), true, 'Seguir');
      if (ct.facebook) items += contactCard('facebook', 'Facebook', 'Curta nossa página', socialUrl(ct.facebook, 'facebook'), true, 'Abrir');
      return '<div class="wrap">' + sectionHead(s) + (s.text ? '<p class="sec-text">' + nl2br(s.text) + '</p>' : '') +
        (items ? '<div class="contacts">' + items + '</div>' : previewHint('Preencha WhatsApp, telefone, e-mail ou redes sociais no painel em "Contato".') +
          (PREVIEW ? '' : '<p class="muted center">Em breve, nossos canais de atendimento.</p>')) + '</div>';
    },
  };
  function contactCard(icon, title, value, href, ext, cta) {
    return '<a class="ccard ccard-' + icon + '" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' +
      '<span class="ccard-ico">' + ico(icon, 26) + '</span><span class="ccard-txt"><strong>' + esc(title) + '</strong><span>' + value + '</span></span>' +
      '<span class="ccard-cta">' + esc(cta) + ico('arrow-right', 16) + '</span></a>';
  }
  function productSection(s, list, moreHref) {
    var total = list.length;
    if (!total && !PREVIEW) return '';
    var more = total > s.limit ? '<a class="see-all" href="' + moreHref + '">' + esc(s.buttonText || 'Ver todos') + ico('arrow-right', 16) + '</a>' : '';
    return '<div class="wrap">' + sectionHead(s, more) +
      (total ? productList(list.slice(0, s.limit), s.layout) : previewHint('Nenhum produto nesta vitrine ainda. Marque produtos como oferta/destaque no painel.')) + '</div>';
  }
  function textBlock(s, isAbout) {
    var img = safeImg(s.image);
    var media = img ? '<div class="tb-media"><img src="' + esc(img) + '" alt="" loading="lazy"></div>' :
      (isAbout ? '<div class="tb-media tb-art">' + logoArt() + '</div>' : '');
    return '<div class="wrap"><div class="tb' + (media ? ' tb-has-media' : '') + ' tb-' + (s.imageSide || 'right') + '">' +
      '<div class="tb-copy">' + (s.title ? '<h2>' + esc(s.title) + '</h2>' : '') + (s.subtitle ? '<p class="tb-sub">' + esc(s.subtitle) + '</p>' : '') +
      (s.text ? '<div class="tb-text">' + nl2br(s.text) + '</div>' : '') +
      (s.buttonText ? '<a class="btn btn-main" ' + linkAttrs(s.buttonLink) + '>' + esc(s.buttonText) + ico('arrow-right', 18) + '</a>' : '') +
      '</div>' + media + '</div></div>';
  }
  function logoArt() {
    var logo = safeImg(S.config.store.logo);
    if (logo) return '<img src="' + esc(logo) + '" alt="" class="contain">';
    return '<div class="art-stack">' + ['🛒', '🥖', '🍎', '🥛', '🧀', '☕'].map(function (e) { return '<span>' + e + '</span>'; }).join('') + '</div>';
  }
  function popularTerms() {
    var t = [];
    S.categories.slice(0, 12).forEach(function (c) { if (c.children[0]) t.push(c.children[0].name); });
    return t.slice(0, 6);
  }

  function sectionWrap(s, inner) {
    if (!inner) return '';
    var style = s.bg === 'custom' ? ' style="background:' + esc(s.bgColor) + ';--sec-text:' + onColor(s.bgColor) + '"' : '';
    return '<section class="sec sec-' + s.type + ' bg-' + s.bg + '" id="' + esc(s.anchor || s.id) + '" data-sec="' + esc(s.id) + '"' + style + '>' + inner + '</section>';
  }

  // ---------------- páginas ----------------
  function viewHome() {
    return S.config.sections.filter(function (s) { return s.visible; }).map(function (s) {
      var fn = SECTIONS[s.type];
      return fn ? sectionWrap(s, fn(s)) : '';
    }).join('');
  }

  function sortList(list, sort) {
    var l = list.slice();
    if (sort === 'menor') l.sort(function (a, b) { return (effPrice(a) || 1e12) - (effPrice(b) || 1e12); });
    else if (sort === 'maior') l.sort(function (a, b) { return (effPrice(b) || 0) - (effPrice(a) || 0); });
    else if (sort === 'az') l.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
    else if (sort === 'ofertas') l.sort(function (a, b) { return discount(b) - discount(a); });
    return l;
  }
  function sortSelect(cur) {
    var o = [['', 'Relevância'], ['menor', 'Menor preço'], ['maior', 'Maior preço'], ['az', 'Nome (A-Z)'], ['ofertas', 'Maiores descontos']];
    return '<label class="sort"><span>Ordenar</span><select data-sort>' + o.map(function (x) {
      return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + x[1] + '</option>';
    }).join('') + '</select></label>';
  }
  function catSidebar(activeId, activeSub) {
    return '<aside class="cat-side"><h4>Departamentos</h4><ul>' + S.categories.map(function (c) {
      var on = c.id === activeId;
      return '<li class="' + (on ? 'on' : '') + '"><a href="#/categoria/' + esc(c.slug) + '"><span class="cs-ico">' + catIcon(c.icon, 18) + '</span>' + esc(c.name) + '</a>' +
        (on && c.children.length ? '<ul>' + c.children.map(function (s) {
          return '<li class="' + (s.id === activeSub ? 'on' : '') + '"><a href="#/categoria/' + esc(c.slug) + '/' + esc(s.slug) + '">' + esc(s.name) + '</a></li>';
        }).join('') + '</ul>' : '') + '</li>';
    }).join('') + '</ul></aside>';
  }
  function listingPage(opts) {
    // opts: title, subtitle, crumbs, list, chips, activeCat, activeSub, hero
    var sort = S.sort || '';
    var list = sortList(opts.list, sort);
    return '<section class="listing"><div class="list-hero" style="--c:' + esc(opts.color || S.config.theme.primary) + '">' +
      (opts.image ? '<img src="' + esc(opts.image) + '" alt="">' : '') + '<div class="wrap">' +
      '<nav class="crumbs" aria-label="Você está em"><a href="#/">Início</a>' + (opts.crumbs || []).map(function (c) {
        return ico('chevron-right', 14) + (c.href ? '<a href="' + c.href + '">' + esc(c.label) + '</a>' : '<span>' + esc(c.label) + '</span>');
      }).join('') + '</nav>' +
      '<h1>' + (opts.icon ? '<span class="lh-ico">' + opts.icon + '</span>' : '') + esc(opts.title) + '</h1>' +
      (opts.subtitle ? '<p>' + esc(opts.subtitle) + '</p>' : '') + '</div></div>' +
      '<div class="wrap list-body">' + (opts.sidebar ? catSidebar(opts.activeCat, opts.activeSub) : '') +
      '<div class="list-main">' + (opts.chips || '') +
      '<div class="list-tools"><span class="count">' + list.length + ' produto' + (list.length === 1 ? '' : 's') + '</span>' + sortSelect(sort) + '</div>' +
      (list.length ? '<div class="pgrid">' + list.map(productCard).join('') + '</div>' :
        '<div class="empty-box">' + ico('search', 40) + '<p>' + esc(opts.empty || S.config.catalog.emptyText) + '</p><a class="btn btn-main" href="#/">Voltar ao início</a></div>') +
      '</div></div></section>';
  }

  function viewCategory(slug, subSlug) {
    var c = S.catBySlug[slug];
    if (c && c.parent) { subSlug = c.slug; c = c.parent; }
    if (!c) return notFound();
    var sub = subSlug ? c.children.filter(function (x) { return x.slug === subSlug; })[0] : null;
    var list = visibleProducts().filter(function (p) { return p.category_id === c.id && (!sub || p.subcategory_id === sub.id); });
    var chips = c.children.length ? '<div class="chips" role="tablist">' +
      '<a class="chip' + (sub ? '' : ' on') + '" href="#/categoria/' + esc(c.slug) + '">Todos</a>' +
      c.children.map(function (s) {
        var n = S.products.filter(function (p) { return p.subcategory_id === s.id; }).length;
        return '<a class="chip' + (sub && sub.id === s.id ? ' on' : '') + '" href="#/categoria/' + esc(c.slug) + '/' + esc(s.slug) + '">' +
          '<span class="chip-ico">' + catIcon(s.icon, 16) + '</span>' + esc(s.name) + (n ? '<small>' + n + '</small>' : '') + '</a>';
      }).join('') + '</div>' : '';
    return listingPage({
      title: sub ? sub.name : c.name, subtitle: sub ? c.name : (c.description || c.children.map(function (x) { return x.name; }).slice(0, 6).join(', ')),
      crumbs: sub ? [{ label: c.name, href: '#/categoria/' + c.slug }, { label: sub.name }] : [{ label: c.name }],
      list: list, chips: chips, sidebar: true, activeCat: c.id, activeSub: sub && sub.id,
      color: c.color, image: safeImg((sub && sub.image) || c.image), icon: catIcon((sub && sub.icon) || c.icon, 30),
      empty: 'Ainda não há produtos nesta seção.',
    });
  }

  function search(q) {
    var tokens = norm(q).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    return visibleProducts().map(function (p) {
      var score = 0;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (p._search.indexOf(t) === -1) return null;
        var n = norm(p.name);
        if (n.indexOf(t) === 0) score += 6; else if (n.indexOf(t) > -1) score += 4;
        if (norm(p.brand).indexOf(t) > -1) score += 3;
      }
      if (p.available) score += 1;
      return { p: p, s: score };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.p; });
  }
  function searchCats(q) {
    var t = norm(q).trim();
    if (!t) return [];
    var out = [];
    S.categories.forEach(function (c) {
      if (norm(c.name).indexOf(t) > -1) out.push(c);
      c.children.forEach(function (s) { if (norm(s.name).indexOf(t) > -1) out.push(s); });
    });
    return out.slice(0, 6);
  }
  function catHref(c) { return c.parent ? '#/categoria/' + c.parent.slug + '/' + c.slug : '#/categoria/' + c.slug; }

  function viewSearch(q) {
    var cats = searchCats(q);
    var chips = cats.length ? '<div class="chips"><span class="chips-label">Categorias:</span>' + cats.map(function (c) {
      return '<a class="chip" href="' + catHref(c) + '"><span class="chip-ico">' + catIcon(c.icon, 16) + '</span>' + esc(c.name) + '</a>';
    }).join('') + '</div>' : '';
    return listingPage({
      title: 'Resultados para “' + q + '”', crumbs: [{ label: 'Busca' }], list: search(q), chips: chips, sidebar: true,
      empty: 'Não encontramos produtos para “' + q + '”. Tente outro nome, marca ou categoria.', icon: ico('search', 28),
    });
  }
  function viewSpecial(kind) {
    var map = {
      ofertas: ['Ofertas', 'Todos os produtos em promoção', function (p) { return p.on_sale && p.promo_price_cents; }, 'flame'],
      destaques: ['Mais procurados', 'Produtos em destaque', function (p) { return p.featured; }, 'star'],
      novidades: ['Novidades', 'Produtos adicionados recentemente', function () { return true; }, 'sparkles'],
    }[kind];
    if (!map) return notFound();
    var list = visibleProducts().filter(map[2]);
    if (kind === 'novidades') list = list.sort(function (a, b) { return (b.created_at || '').localeCompare(a.created_at || ''); }).slice(0, 48);
    return listingPage({ title: map[0], subtitle: map[1], crumbs: [{ label: map[0] }], list: list, sidebar: true, icon: ico(map[3], 28) });
  }
  function notFound() {
    return '<section class="sec"><div class="wrap center empty-box">' + ico('circle-question-mark', 48) + '<h2>Página não encontrada</h2><p>O conteúdo que você procura não existe ou foi removido.</p><a class="btn btn-main" href="#/">Ir para o início</a></div></section>';
  }

  // ---------------- modal de produto ----------------
  function openProduct(id) {
    var p = S.products.filter(function (x) { return x.id === Number(id); })[0];
    if (!p) return;
    var d = discount(p), price = effPrice(p), wa = waLink(productMsg(p));
    var c = p._cat, s = p._sub;
    var related = visibleProducts().filter(function (x) { return x.id !== p.id && x.subcategory_id && x.subcategory_id === p.subcategory_id; }).slice(0, 4);
    if (related.length < 4) related = related.concat(visibleProducts().filter(function (x) { return x.id !== p.id && x.category_id === p.category_id && related.indexOf(x) < 0; }).slice(0, 4 - related.length));
    var root = $('#modal-root');
    root.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(p.name) + '"><div class="modal-bg" data-close-modal></div>' +
      '<div class="modal-box"><button class="icon-btn modal-x" type="button" data-close-modal aria-label="Fechar">' + ico('x', 24) + '</button>' +
      '<div class="pd"><div class="pd-img">' + productImage(p, 90) + '</div><div class="pd-info">' +
      (c ? '<nav class="crumbs small"><a href="#/categoria/' + esc(c.slug) + '" data-close-modal>' + esc(c.name) + '</a>' + (s ? ico('chevron-right', 12) + '<a href="#/categoria/' + esc(c.slug) + '/' + esc(s.slug) + '" data-close-modal>' + esc(s.name) + '</a>' : '') + '</nav>' : '') +
      (p.brand ? '<div class="pcard-brand">' + esc(p.brand) + '</div>' : '') +
      '<h2>' + esc(p.name) + '</h2>' + (p.unit ? '<div class="pd-unit">' + esc(p.unit) + '</div>' : '') +
      '<div class="pd-price">' + (d ? '<span class="old">' + money(p.price_cents) + '</span>' : '') +
      (price != null ? '<span class="now' + (d ? ' promo' : '') + '">' + money(price) + '</span>' : '<span class="now ask">Preço sob consulta</span>') +
      (d ? '<span class="badge badge-promo">-' + d + '%</span>' : '') + '</div>' +
      '<div class="pd-stock ' + (p.available ? 'ok' : 'off') + '">' + ico(p.available ? 'circle-check' : 'circle-x', 16) + (p.available ? 'Disponível na loja' : esc(S.config.catalog.unavailableText)) + '</div>' +
      (p.description ? '<p class="pd-desc">' + nl2br(p.description) + '</p>' : '') +
      '<div class="pd-cart">' + cartButton(p, true) + '</div>' +
      '<div class="pd-actions">' + (wa ? '<a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ico('whatsapp', 20) + 'Perguntar no WhatsApp</a>' : '') +
      (directionsUrl() ? '<a class="btn btn-ghost" href="' + esc(directionsUrl()) + '" target="_blank" rel="noopener">' + ico('navigation', 18) + 'Como chegar</a>' : '') + '</div>' +
      (navigator.share ? '<button class="link-btn" type="button" data-share="' + p.id + '">' + ico('share-2', 16) + 'Compartilhar</button>' : '') +
      '</div></div>' +
      (related.length ? '<div class="pd-related"><h3>Veja também</h3><div class="pgrid pgrid-4">' + related.map(productCard).join('') + '</div></div>' : '') +
      '</div></div>';
    document.body.classList.add('modal-open');
    var box = $('.modal-box', root); if (box) box.scrollTop = 0;
    var x = $('.modal-x', root); if (x) x.focus({ preventScroll: true });
  }
  function closeModal() {
    $('#modal-root').innerHTML = '';
    document.body.classList.remove('modal-open');
    if (/^#\/produto\//.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/');
  }

  // ---------------- roteamento ----------------
  function currentView() {
    var h = decodeURIComponent(location.hash || '');
    var m;
    if ((m = h.match(/^#\/categoria\/([^/]+)(?:\/([^/]+))?/))) return { html: viewCategory(m[1], m[2]), page: true };
    if ((m = h.match(/^#\/busca\/(.+)$/))) return { html: viewSearch(m[1]), page: true, q: m[1] };
    if ((m = h.match(/^#\/(ofertas|destaques|novidades)$/))) return { html: viewSpecial(m[1]), page: true };
    return { html: viewHome(), page: false };
  }

  function render(keepScroll) {
    if (!S.config) return;
    var y = window.scrollY;
    applyTheme();
    var v = currentView();
    var wa = waLink(S.config.contact.whatsappMessage);
    $('#app').innerHTML = renderHeader() + renderDrawer() + '<main id="conteudo">' + v.html + '</main>' + renderFooter() +
      (S.config.contact.floatingButton && wa ? '<a class="wa-float" href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="Falar no WhatsApp">' + ico('whatsapp', 30) + '</a>' : '') +
      (PREVIEW && !EMBED ? '<div class="pv-bar">' + ico('eye', 16) + 'Pré-visualização do rascunho (não publicado) <a href="' + ADMIN_URL + '">Voltar ao painel</a></div>' : '');
    if (v.q) $$('input[type=search]').forEach(function (i) { i.value = v.q; });
    setupHero();
    setupRails();
    cartRefresh();
    if (keepScroll) window.scrollTo(0, y);
    var pm = (location.hash || '').match(/^#\/produto\/(\d+)/);
    if (pm) openProduct(pm[1]);
  }

  function go() {
    var h = location.hash || '';
    if (/^#\/produto\//.test(h)) {
      if (!$('main')) render(); else { var m = h.match(/^#\/produto\/(\d+)/); openProduct(m[1]); }
      return;
    }
    if (h && h.indexOf('#/') !== 0 && h.length > 1) {
      // âncora de seção: garante que estamos na página inicial
      if (!$('main') || $('.listing') || $('.empty-box')) { history.replaceState(null, '', location.pathname + location.search + '#/'); render(); }
      scrollToId(h.slice(1));
      return;
    }
    closeModal();
    render();
    window.scrollTo(0, 0);
  }
  function scrollToId(id) {
    var el = document.getElementById(id);
    if (!el) return;
    var hdr = $('.site-header');
    var off = S.config.header.sticky && hdr ? hdr.offsetHeight : 0;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off - 8, behavior: 'smooth' });
  }

  // ---------------- carrossel do banner ----------------
  function setupHero() {
    clearInterval(heroTimer);
    var hero = $('.hero'); if (!hero) return;
    var track = $('.hero-track', hero), dots = $$('.hero-dots button', hero), n = track.children.length;
    function idx() { return Math.round(track.scrollLeft / track.clientWidth); }
    function goTo(i) { i = (i + n) % n; track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); }
    track.addEventListener('scroll', function () { var i = idx(); dots.forEach(function (d, j) { d.classList.toggle('on', i === j); }); }, { passive: true });
    dots.forEach(function (d, i) { d.addEventListener('click', function () { goTo(i); restart(); }); });
    var pv = $('.hero-nav.prev', hero), nx = $('.hero-nav.next', hero);
    if (pv) pv.addEventListener('click', function () { goTo(idx() - 1); restart(); });
    if (nx) nx.addEventListener('click', function () { goTo(idx() + 1); restart(); });
    var secs = Number(hero.getAttribute('data-autoplay'));
    function restart() { clearInterval(heroTimer); if (secs && n > 1) heroTimer = setInterval(function () { if (!document.hidden) goTo(idx() + 1); }, secs * 1000); }
    hero.addEventListener('pointerenter', function () { clearInterval(heroTimer); });
    hero.addEventListener('pointerleave', restart);
    restart();
  }
  function setupRails() {
    $$('.rail').forEach(function (rail) {
      var t = $('.rail-track', rail);
      function upd() {
        $('.prev', rail).disabled = t.scrollLeft < 8;
        $('.next', rail).disabled = t.scrollLeft + t.clientWidth > t.scrollWidth - 8;
      }
      $('.prev', rail).addEventListener('click', function () { t.scrollBy({ left: -t.clientWidth * 0.85, behavior: 'smooth' }); });
      $('.next', rail).addEventListener('click', function () { t.scrollBy({ left: t.clientWidth * 0.85, behavior: 'smooth' }); });
      t.addEventListener('scroll', upd, { passive: true });
      upd();
    });
  }

  // ---------------- sugestões de busca ----------------
  function showSuggest(input) {
    var box = input.parentNode.querySelector('.suggest');
    var q = input.value.trim();
    if (q.length < 2) { box.hidden = true; return; }
    var prods = search(q).slice(0, 6), cats = searchCats(q).slice(0, 3);
    if (!prods.length && !cats.length) { box.innerHTML = '<div class="sg-empty">Nada encontrado para “' + esc(q) + '”</div>'; box.hidden = false; return; }
    box.innerHTML = cats.map(function (c) {
      return '<a class="sg-cat" href="' + catHref(c) + '"><span class="sg-ico">' + catIcon(c.icon, 18) + '</span><span>' + esc(c.name) + '<small>' + (c.parent ? esc(c.parent.name) : 'Departamento') + '</small></span></a>';
    }).join('') + prods.map(function (p) {
      var price = effPrice(p);
      return '<a class="sg-prod" href="#/produto/' + p.id + '"><span class="sg-thumb">' + productImage(p, 22) + '</span><span class="sg-name">' + esc(p.name) +
        '<small>' + esc([p.brand, p.unit].filter(Boolean).join(' · ')) + '</small></span><strong>' + (price != null ? money(price) : '') + '</strong></a>';
    }).join('') + '<a class="sg-all" href="#/busca/' + encodeURIComponent(q) + '">Ver todos os resultados ' + ico('arrow-right', 14) + '</a>';
    box.hidden = false;
  }

  // ---------------- eventos ----------------
  document.addEventListener('click', function (e) {
    var t = e.target, cb;
    // carrinho
    if ((cb = t.closest('[data-add-cart]'))) { e.preventDefault(); e.stopPropagation(); cartAdd(cb.getAttribute('data-add-cart')); return; }
    if (t.closest('[data-cart-open]')) { e.preventDefault(); $('#toast-root').innerHTML = ''; closeModal(); cartOpen(); return; }
    if ((cb = t.closest('[data-cart-inc]'))) { var li = cartLoad().filter(function (x) { return x.id === Number(cb.getAttribute('data-cart-inc')); })[0]; if (li) cartSetQty(li.id, li.qty + 1); return; }
    if ((cb = t.closest('[data-cart-dec]'))) {
      var ld = cartLoad().filter(function (x) { return x.id === Number(cb.getAttribute('data-cart-dec')); })[0];
      if (ld) { if (ld.qty <= 1) { if (window.confirm('Remover “' + (ld.name || 'este produto') + '” do carrinho?')) cartRemove(ld.id); } else cartSetQty(ld.id, ld.qty - 1); }
      return;
    }
    if ((cb = t.closest('[data-cart-remove]'))) { cartRemove(cb.getAttribute('data-cart-remove')); return; }
    if (t.closest('[data-cart-clear]')) { if (window.confirm('Deseja esvaziar o carrinho? Todos os produtos serão removidos.')) cartClear(); return; }
    if (t.closest('[data-cart-send]')) {
      var lines = cartLines(), url = waLink(cartOrderMessage(lines));
      if (!url) { toast('O WhatsApp da loja ainda não foi configurado.', 'err'); return; }
      if (!lines.some(function (l) { return l.ok; })) { toast('Não há produtos disponíveis no carrinho.', 'err'); return; }
      window.open(url, '_blank', 'noopener');
      return;
    }
    if (t.closest('[data-cart-close]')) { e.preventDefault(); cartClose(); return; }
    if (t.closest('[data-close-modal]')) {
      var a = t.closest('a[href^="#/"]');
      closeModal();
      if (a) return; // segue o link normalmente
      e.preventDefault(); return;
    }
    if (t.closest('[data-stop]')) return;
    var share = t.closest('[data-share]');
    if (share) {
      var p = S.products.filter(function (x) { return x.id === Number(share.getAttribute('data-share')); })[0];
      navigator.share({ title: p.name, text: p.name + ' - ' + S.config.store.name, url: location.href.split('#')[0] + '#/produto/' + p.id }).catch(function () {});
      return;
    }
    var open = t.closest('[data-open]');
    if (open && !t.closest('a')) { e.preventDefault(); openProduct(open.getAttribute('data-open')); return; }
    if (t.closest('[data-menu]')) { var d = $('.drawer'); d.hidden = false; requestAnimationFrame(function () { d.classList.add('open'); }); document.body.classList.add('modal-open'); return; }
    if (t.closest('[data-close-drawer]')) { var dr = $('.drawer'); dr.classList.remove('open'); document.body.classList.remove('modal-open'); setTimeout(function () { dr.hidden = true; }, 250); }
    if (t.closest('[data-search-toggle]')) { var ms = $('.mobile-search'); ms.hidden = !ms.hidden; if (!ms.hidden) $('input', ms).focus(); return; }
    var link = t.closest('a[href^="#"]');
    if (link) {
      var href = link.getAttribute('href');
      if (href === location.hash && href.indexOf('#/') !== 0) { e.preventDefault(); scrollToId(href.slice(1)); }
      else if (href === location.hash) { e.preventDefault(); go(); }
    }
    if (!t.closest('.search')) $$('.suggest').forEach(function (b) { b.hidden = true; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && cartIsOpen()) { cartClose(); return; }
    if (e.key === 'Escape') { closeModal(); $$('.suggest').forEach(function (b) { b.hidden = true; }); var dr = $('.drawer.open'); if (dr) dr.querySelector('[data-close-drawer]').click(); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('.pcard')) openProduct(e.target.getAttribute('data-open'));
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-search]');
    if (!f) return;
    e.preventDefault();
    var q = f.q.value.trim();
    if (q) { f.querySelector('.suggest').hidden = true; location.hash = '#/busca/' + encodeURIComponent(q); }
  });
  var sgTimer;
  document.addEventListener('input', function (e) {
    if (e.target.matches('.search input')) { clearTimeout(sgTimer); var i = e.target; sgTimer = setTimeout(function () { showSuggest(i); }, 120); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-sort]')) { S.sort = e.target.value; render(true); }
  });
  window.addEventListener('hashchange', function () { S.sort = ''; cartClose(); go(); });
  // mantém o carrinho igual entre abas abertas
  window.addEventListener('storage', function (e) { if (e.key === CART_KEY && S.loaded) cartRefresh(); });

  // Prévia ao vivo dentro do painel (mesma origem)
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'mg:config') { S.config = e.data.config; if (S.loaded) { indexData(); render(true); } }
    if (e.data.type === 'mg:reload') { load().then(function () { render(true); }); }
    if (e.data.type === 'mg:focus') {
      var el = document.querySelector('[data-sec="' + e.data.id + '"]');
      if (el) {
        if (location.hash && location.hash !== '#/') { location.hash = '#/'; }
        setTimeout(function () {
          var el2 = document.querySelector('[data-sec="' + e.data.id + '"]');
          if (!el2) return;
          scrollToId(el2.id);
          el2.classList.add('pv-flash'); setTimeout(function () { el2.classList.remove('pv-flash'); }, 1400);
        }, 30);
      }
    }
  });

  function loadScript(src) {
    if (window.MGBackend) return Promise.resolve();
    return new Promise(function (ok, ko) {
      var el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = ko; document.head.appendChild(el);
    });
  }

  load().then(function () {
    if (EMBED && window.parent !== window) window.parent.postMessage({ type: 'mg:ready' }, location.origin);
    render();
    if (location.hash && location.hash.indexOf('#/') !== 0) setTimeout(function () { scrollToId(location.hash.slice(1)); }, 100);
  }).catch(function () {
    $('#app').innerHTML = '<div class="boot"><p>Não foi possível carregar o catálogo. Verifique sua conexão e tente novamente.</p><a class="btn btn-main" href="' + HOME + '">Tentar novamente</a></div>';
  });
})();
