/* Mercado Guarani — painel administrativo */
(function () {
  'use strict';

  // =====================================================================
  // Utilidades
  // =====================================================================
  var ico = function (n, s) { return window.mgIcon(n, s || 18); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  function money(c) { return c == null ? '—' : BRL.format(c / 100); }
  function centsToInput(c) { return c == null ? '' : (c / 100).toFixed(2).replace('.', ','); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) {
    var ks = p.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null) a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function uid(p) { return (p || 's') + '-' + Math.random().toString(16).slice(2, 10); }
  function fmtDate(s) { if (!s) return ''; var d = new Date(s.replace(' ', 'T') + 'Z'); return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }

  // ---------------- API ----------------
  // Versão Supabase (GitHub Pages): o "servidor" roda no navegador (window.MGBackend) e o site fica uma pasta acima.
  var SITE = window.MG_SUPABASE ? '../' : '/';
  function api(method, url, body, isForm) {
    if (window.MGBackend) {
      return window.MGBackend.api(method, url, body).catch(function (e) {
        if (e && e.status === 401 && url.indexOf('/api/auth/') < 0) { state.admin = null; renderLogin('Sua sessão expirou. Entre novamente.'); throw new Error('Sessão expirada'); }
        throw new Error((e && e.message) || 'Erro ao comunicar com o servidor.');
      });
    }
    var opts = { method: method, credentials: 'same-origin', headers: { 'X-Requested-With': 'mercado-guarani' } };
    if (body !== undefined) {
      if (isForm) opts.body = body;
      else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    }
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401 && url.indexOf('/api/auth/login') < 0) { state.admin = null; renderLogin('Sua sessão expirou. Entre novamente.'); throw new Error('Sessão expirada'); }
        if (!r.ok) throw new Error(data.error || 'Erro ao comunicar com o servidor.');
        return data;
      });
    }, function () { throw new Error('Sem conexão com o servidor. Verifique a internet.'); });
  }

  // ---------------- toasts / diálogos ----------------
  function toast(msg, type) {
    var t = h('div', { class: 'toast ' + (type || 'ok'), html: ico(type === 'err' ? 'circle-exclamation-point' : 'circle-check', 18) + '<span>' + esc(msg) + '</span>' });
    $('#toasts').appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, type === 'err' ? 5000 : 2600);
  }
  function fail(e) { if (e && e.message !== 'Sessão expirada') toast(e.message || String(e), 'err'); }

  function modal(opts) {
    // opts: title, body (Node), wide, foot: [[label, cls, fn]], onClose
    var box = h('div', { class: 'mdl-box' + (opts.wide ? ' wide' : '') + (opts.cls ? ' ' + opts.cls : ''), role: 'dialog', 'aria-modal': 'true' });
    var wrap = h('div', { class: 'mdl' }, h('div', { class: 'mdl-bg', onclick: function () { if (!opts.sticky) close(); } }), box);
    function close() { wrap.classList.remove('open'); setTimeout(function () { wrap.remove(); }, 180); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); }
    function onKey(e) { if (e.key === 'Escape' && !opts.sticky) close(); }
    box.appendChild(h('div', { class: 'mdl-head' }, h('h3', { text: opts.title || '' }), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fechar', html: ico('x', 22), onclick: close })));
    var body = h('div', { class: 'mdl-body' }, opts.body);
    box.appendChild(body);
    if (opts.foot) {
      box.appendChild(h('div', { class: 'mdl-foot' }, opts.foot.map(function (f) {
        return h('button', { type: 'button', class: 'btn ' + (f[1] || ''), html: f[3] ? ico(f[3], 18) + esc(f[0]) : esc(f[0]), onclick: function (e) { f[2](close, e.currentTarget); } });
      })));
    }
    $('#modals').appendChild(wrap);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { wrap.classList.add('open'); var f = box.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select'); if (f && opts.focus !== false) f.focus(); });
    return { close: close, box: box, body: body };
  }
  function confirmDialog(title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      var done = false;
      modal({
        title: title, body: h('p', { class: 'confirm-text', text: text }), focus: false,
        onClose: function () { if (!done) resolve(false); },
        foot: [['Cancelar', '', function (c) { c(); }], [okLabel || 'Confirmar', danger ? 'btn-danger' : 'btn-primary', function (c) { done = true; resolve(true); c(); }]],
      });
    });
  }
  function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.classList.toggle('is-busy', on); }

  // =====================================================================
  // Estado
  // =====================================================================
  var state = {
    admin: null, cfg: null, savedJson: '', status: {}, defaults: null,
    categories: [], products: [], media: null, catById: {}, previewDevice: 'mobile', previewOpen: false,
  };
  var CONFIG_PAGES = { editor: 1, banners: 1, aparencia: 1, loja: 1, endereco: 1, contato: 1 };
  var NAV = [
    ['visao-geral', 'Visão geral', 'layout-dashboard'],
    ['editor', 'Editor visual', 'layout-template'],
    ['produtos', 'Produtos', 'package'],
    ['categorias', 'Categorias', 'folder'],
    ['subcategorias', 'Subcategorias', 'folder-tree'],
    ['banners', 'Banners', 'image'],
    ['ofertas', 'Ofertas', 'badge-percent'],
    ['aparencia', 'Aparência', 'palette'],
    ['imagens', 'Imagens', 'image-plus'],
    ['loja', 'Informações da loja', 'store'],
    ['endereco', 'Endereço', 'map-pin'],
    ['contato', 'Contato', 'message-circle'],
    ['configuracoes', 'Configurações', 'settings'],
  ];
  function isDirty() { return state.cfg && JSON.stringify(state.cfg) !== state.savedJson; }
  function indexCats() {
    state.catById = {};
    state.categories.forEach(function (c) { state.catById[c.id] = c; c.children.forEach(function (s) { state.catById[s.id] = s; }); });
  }
  function loadCats() { return api('GET', '/api/admin/categories').then(function (d) { state.categories = d.categories; indexCats(); }); }
  function loadProducts() { return api('GET', '/api/admin/products').then(function (d) { state.products = d.products; }); }
  function loadConfig() {
    return api('GET', '/api/admin/config').then(function (d) {
      state.cfg = d.draft; state.savedJson = JSON.stringify(d.draft); state.status = d.status; state.defaults = d.defaults;
    });
  }
  function loadMedia() { return api('GET', '/api/admin/media').then(function (d) { state.media = d.media; }); }

  // Binder para campos ligados à configuração do site
  var CB = {
    get: function (p) { return getPath(state.cfg, p); },
    set: function (p, v) { setPath(state.cfg, p, v); configChanged(); },
  };
  function objBinder(obj, onChange) {
    return { get: function (p) { return getPath(obj, p); }, set: function (p, v) { setPath(obj, p, v); if (onChange) onChange(p, v); } };
  }

  // =====================================================================
  // Campos de formulário
  // =====================================================================
  function field(label, control, hint, cls) {
    return h('label', { class: 'fld ' + (cls || '') }, label ? h('span', { class: 'fld-label', text: label }) : null, control, hint ? h('small', { class: 'fld-hint', html: hint }) : null);
  }
  function fText(B, label, path, o) {
    o = o || {};
    var el = h(o.rows ? 'textarea' : 'input', { class: 'inp', placeholder: o.placeholder || '', maxlength: o.max || null, rows: o.rows || null, type: o.rows ? null : (o.type || 'text'), inputmode: o.inputmode || null, autocomplete: 'off' });
    el.value = B.get(path) == null ? '' : B.get(path);
    el.addEventListener('input', function () { B.set(path, el.value); });
    return field(label, el, o.hint, o.cls);
  }
  function fNum(B, label, path, min, max, step, suffix, hint) {
    var out = h('output', { class: 'range-val' });
    var el = h('input', { type: 'range', min: min, max: max, step: step || 1, class: 'range' });
    el.value = B.get(path);
    function upd() { out.textContent = el.value + (suffix || ''); }
    el.addEventListener('input', function () { upd(); B.set(path, Number(el.value)); });
    upd();
    return field(label, h('div', { class: 'range-row' }, el, out), hint);
  }
  function fColor(B, label, path) {
    var v = B.get(path) || '#000000';
    var c = h('input', { type: 'color', class: 'color-swatch', value: v });
    var t = h('input', { type: 'text', class: 'inp inp-hex', value: v, maxlength: 7, spellcheck: 'false' });
    c.addEventListener('input', function () { t.value = c.value.toUpperCase(); B.set(path, t.value); });
    t.addEventListener('input', function () { if (/^#[0-9a-f]{6}$/i.test(t.value)) { c.value = t.value; B.set(path, t.value.toUpperCase()); } });
    return field(label, h('div', { class: 'color-row' }, c, t), null, 'fld-color');
  }
  function fSwitch(B, label, path, hint, onToggle) {
    var el = h('input', { type: 'checkbox', class: 'sw-inp' });
    el.checked = !!B.get(path);
    el.addEventListener('change', function () { B.set(path, el.checked); if (onToggle) onToggle(el.checked); });
    return h('label', { class: 'sw-fld' }, el, h('span', { class: 'sw' }), h('span', { class: 'sw-txt' }, h('strong', { text: label }), hint ? h('small', { html: hint }) : null));
  }
  function fSelect(B, label, path, options, hint, onChange) {
    var el = h('select', { class: 'inp' }, options.map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    el.value = String(B.get(path));
    el.addEventListener('change', function () {
      var v = el.value, orig = options.filter(function (o) { return String(o[0]) === v; })[0];
      B.set(path, orig ? orig[0] : v); if (onChange) onChange(v);
    });
    return field(label, el, hint);
  }
  function fSeg(B, label, path, options, onChange) {
    var wrap = h('div', { class: 'seg' });
    options.forEach(function (o) {
      var b = h('button', { type: 'button', class: 'seg-btn' + (B.get(path) === o[0] ? ' on' : ''), html: (o[2] ? ico(o[2], 16) : '') + esc(o[1]) });
      b.addEventListener('click', function () { $$('.seg-btn', wrap).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); B.set(path, o[0]); if (onChange) onChange(o[0]); });
      wrap.appendChild(b);
    });
    return field(label, wrap);
  }
  function linkOptions() {
    var o = [['', 'Escolher destino…'], ['whatsapp', 'Abrir WhatsApp da loja'], ['mapa', 'Abrir rota no mapa (Como chegar)'], ['#/ofertas', 'Página: todas as ofertas'], ['#/destaques', 'Página: mais procurados'], ['#/novidades', 'Página: novidades']];
    (state.cfg ? state.cfg.sections : []).forEach(function (s) { if (s.anchor) o.push(['#' + s.anchor, 'Seção: ' + (s.title || SECTION_LABEL[s.type] || s.anchor)]); });
    state.categories.forEach(function (c) {
      o.push(['#/categoria/' + c.slug, 'Categoria: ' + c.name]);
      c.children.forEach(function (s) { o.push(['#/categoria/' + c.slug + '/' + s.slug, '   ' + c.name + ' › ' + s.name]); });
    });
    return o;
  }
  function fLink(B, label, path) {
    var inp = h('input', { class: 'inp', placeholder: 'https://… ou escolha ao lado', value: B.get(path) || '' });
    var sel = h('select', { class: 'inp sel-link', 'aria-label': 'Escolher destino' }, linkOptions().map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    sel.value = '';
    inp.addEventListener('input', function () { B.set(path, inp.value.trim()); });
    sel.addEventListener('change', function () { if (sel.value) { inp.value = sel.value; B.set(path, sel.value); } sel.value = ''; });
    return field(label, h('div', { class: 'link-row' }, inp, sel), 'Pode ser um site (https://…), uma seção da página, uma categoria, “whatsapp” ou “mapa”.');
  }
  function fIcon(B, label, path, allowEmpty) {
    var btn = h('button', { type: 'button', class: 'icon-pick' });
    function paint() { var v = B.get(path); btn.innerHTML = (v ? ico(v, 22) : '<span class="muted">Nenhum</span>') + '<span>Trocar ícone</span>'; }
    paint();
    btn.addEventListener('click', function () { pickIcon({ allowEmpty: allowEmpty }).then(function (v) { if (v !== null) { B.set(path, v); paint(); } }); });
    return field(label, btn);
  }
  var ICON_LIST = Object.keys(window.MG_ICONS).filter(function (n) { return !/^(chevron|arrow|grip|x$|menu|minus|plus$|move|crop|zoom|log-out|panel|square-plus|layout|rotate)/.test(n); });
  var EMOJIS = '🛒 🧺 🍚 🫘 🍝 🌾 🫒 🧂 🥫 🫙 🍪 🥨 🍫 🧇 🧈 🍞 🍬 🍭 🫧 🥜 🍮 🥤 🧃 💧 ⚡ 🍵 🧋 🥛 🥣 🧀 ☕ 🍓 🍯 🌶️ 🧄 🌿 🍅 🌭 🥚 🍶 🧽 🧴 🧪 🫗 📦 🌸 ✨ 🗑️ 🧹 🧼 🪥 💨 🧻 🩹 🥡 🍽️ 🍴 🛍️ 🥄 🧊 🍔 🍟 🍕 🍗 🍨 🥬 🍎 🍌 🍇 🍊 🍉 🥕 🥔 🧅 🥦 🌽 🥩 🐟 🍤 🥖 🥐 🍰 🎂 🍷 🍺 🐾 🐶 🐱 🦴 🛁 👶 💊 🔥 ⭐ 🎁 💰 🏷️ ❤️'.split(' ');
  function pickIcon(o) {
    o = o || {};
    return new Promise(function (resolve) {
      var chosen = null;
      var tab = 'icons';
      var search = h('input', { class: 'inp', placeholder: 'Buscar ícone (em inglês, ex.: cart, milk, star)…' });
      var grid = h('div', { class: 'icon-grid' });
      var tabs = o.emoji ? h('div', { class: 'seg' },
        h('button', { type: 'button', class: 'seg-btn on', text: 'Ícones', onclick: function (e) { tab = 'icons'; setTab(e.currentTarget); } }),
        h('button', { type: 'button', class: 'seg-btn', text: 'Emojis', onclick: function (e) { tab = 'emoji'; setTab(e.currentTarget); } })) : null;
      var custom = o.emoji ? h('div', { class: 'emoji-custom' }, h('input', { class: 'inp', placeholder: 'Ou cole qualquer emoji aqui', maxlength: 8 }),
        h('button', { type: 'button', class: 'btn', text: 'Usar', onclick: function (e) { var v = e.currentTarget.previousSibling.value.trim(); if (v) { chosen = v; m.close(); } } })) : null;
      function setTab(b) { $$('.seg-btn', tabs).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); paint(); }
      function paint() {
        grid.innerHTML = '';
        var q = norm(search.value);
        search.style.display = tab === 'icons' ? '' : 'none';
        if (o.allowEmpty) grid.appendChild(h('button', { type: 'button', class: 'icon-cell', title: 'Sem ícone', html: ico('x', 22), onclick: function () { chosen = ''; m.close(); } }));
        if (tab === 'emoji') {
          EMOJIS.forEach(function (e) { grid.appendChild(h('button', { type: 'button', class: 'icon-cell emoji', text: e, onclick: function () { chosen = e; m.close(); } })); });
          return;
        }
        ICON_LIST.filter(function (n) { return !q || n.indexOf(q) > -1; }).forEach(function (n) {
          grid.appendChild(h('button', { type: 'button', class: 'icon-cell', title: n, html: ico(n, 24), onclick: function () { chosen = o.emoji ? 'lucide:' + n : n; m.close(); } }));
        });
      }
      search.addEventListener('input', paint);
      var m = modal({ title: 'Escolher ícone', body: h('div', { class: 'stack' }, tabs, search, grid, custom), wide: true, onClose: function () { resolve(chosen); } });
      paint();
    });
  }

  // Campo de imagem: enviar (com recorte), escolher da galeria, remover
  var ASPECTS = {
    product: [['Sem cortar', 0], ['Quadrado', 1], ['4:3', 4 / 3]],
    banner: [['Banner largo (16:6)', 16 / 6], ['16:9', 16 / 9], ['Sem cortar', 0]],
    bannerMobile: [['Retrato (4:5)', 4 / 5], ['Quadrado', 1], ['Sem cortar', 0]],
    wide: [['16:9', 16 / 9], ['4:3', 4 / 3], ['Quadrado', 1], ['Sem cortar', 0]],
    logo: [['Sem cortar', 0], ['Quadrado', 1]],
    square: [['Quadrado', 1], ['Sem cortar', 0]],
  };
  function fImage(B, label, path, o) {
    o = o || {};
    var wrap = h('div', { class: 'img-fld' + (o.small ? ' small' : '') });
    function paint() {
      var v = B.get(path);
      wrap.innerHTML = '';
      wrap.appendChild(h('div', { class: 'img-thumb' + (v ? '' : ' empty') + (o.contain ? ' contain' : '') }, v ? h('img', { src: v, alt: '' }) : h('span', { html: ico('image', 28) + '<small>Sem imagem</small>' })));
      var actions = h('div', { class: 'img-actions' },
        h('button', { type: 'button', class: 'btn btn-sm btn-primary', html: ico('upload', 16) + (v ? 'Trocar' : 'Enviar imagem'), onclick: function (e) { chooseAndUpload(o, e.currentTarget).then(function (url) { if (url) { B.set(path, url); paint(); } }); } }),
        h('button', { type: 'button', class: 'btn btn-sm', html: ico('image', 16) + 'Galeria', onclick: function () { pickMedia().then(function (url) { if (url) { B.set(path, url); paint(); } }); } }),
        v ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost-danger', html: ico('trash', 16) + 'Remover', onclick: function () { B.set(path, ''); paint(); } }) : null);
      wrap.appendChild(actions);
    }
    paint();
    return field(label, wrap, o.hint);
  }
  function chooseFile(multiple) {
    return new Promise(function (resolve) {
      var inp = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', multiple: multiple || false, style: 'display:none' });
      inp.addEventListener('change', function () { resolve(Array.prototype.slice.call(inp.files || [])); inp.remove(); });
      document.body.appendChild(inp);
      inp.click();
    });
  }
  function uploadBlob(res) {
    var fd = new FormData();
    fd.append('file', res.blob, res.name);
    fd.append('width', res.width); fd.append('height', res.height);
    return api('POST', '/api/admin/media', fd, true).then(function (d) { if (state.media) state.media.unshift(d.media); return d.media; });
  }
  function chooseAndUpload(o, btn) {
    return chooseFile(false).then(function (files) {
      if (!files.length) return null;
      return window.MGCrop.cropImage(files[0], { aspects: ASPECTS[o.aspect || 'product'], maxWidth: o.maxWidth || 1400, keepPng: o.keepPng !== false, title: o.cropTitle })
        .then(function (res) {
          if (!res) return null;
          busy(btn, true);
          return uploadBlob(res).then(function (m) { toast('Imagem enviada.'); return m.url; });
        });
    }).catch(function (e) { fail(e); return null; }).finally(function () { busy(btn, false); });
  }
  function pickMedia() {
    return new Promise(function (resolve) {
      var chosen = null;
      var grid = h('div', { class: 'media-grid pick' }, h('p', { class: 'muted', text: 'Carregando…' }));
      var m = modal({
        title: 'Escolher da galeria', wide: true, body: grid, onClose: function () { resolve(chosen); },
        foot: [['Enviar nova imagem', 'btn-primary', function (close, btn) {
          chooseFile(false).then(function (files) {
            if (!files.length) return;
            return window.MGCrop.resizeOnly(files[0], 1800).then(function (r) { busy(btn, true); return uploadBlob(r); }).then(function (md) { chosen = md.url; close(); });
          }).catch(fail).finally(function () { busy(btn, false); });
        }, 'upload']],
      });
      (state.media ? Promise.resolve() : loadMedia()).then(function () {
        grid.innerHTML = '';
        if (!state.media.length) grid.appendChild(h('p', { class: 'muted', text: 'Nenhuma imagem na galeria ainda.' }));
        state.media.forEach(function (md) {
          grid.appendChild(h('button', { type: 'button', class: 'media-cell', title: md.original_name, onclick: function () { chosen = md.url; m.close(); } }, h('img', { src: md.url, alt: '', loading: 'lazy' })));
        });
      }).catch(fail);
    });
  }

  // =====================================================================
  // Login
  // =====================================================================
  function renderLogin(msg) {
    var err = h('div', { class: 'login-err', hidden: !msg, text: msg || '' });
    var email = h('input', { class: 'inp', type: 'email', name: 'email', autocomplete: 'username', required: true, placeholder: 'seu@email.com' });
    var pass = h('input', { class: 'inp', type: 'password', name: 'password', autocomplete: 'current-password', required: true, placeholder: 'Sua senha' });
    var eye = h('button', { type: 'button', class: 'icon-btn pass-eye', 'aria-label': 'Mostrar senha', html: ico('eye', 18), onclick: function () { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.innerHTML = ico(pass.type === 'password' ? 'eye' : 'eye-off', 18); } });
    var btn = h('button', { type: 'submit', class: 'btn btn-primary btn-block', html: ico('lock', 18) + 'Entrar no painel' });
    var form = h('form', { class: 'login-card', onsubmit: function (e) {
      e.preventDefault(); err.hidden = true; busy(btn, true);
      api('POST', '/api/auth/login', { email: email.value, password: pass.value }).then(function (d) { state.admin = d.admin; start(); })
        .catch(function (e2) { err.textContent = e2.message; err.hidden = false; }).finally(function () { busy(btn, false); });
    } },
    h('div', { class: 'login-brand', html: '<span class="brand-mark">' + ico('shopping-basket', 26) + '</span><div><strong>Mercado Guarani</strong><small>Painel administrativo</small></div>' }),
    h('h1', { text: 'Entrar' }), h('p', { class: 'muted', text: 'Acesso restrito à administração da loja.' }), err,
    field('E-mail', email), field('Senha', h('div', { class: 'pass-row' }, pass, eye)), btn,
    window.MGBackend && window.MGBackend.canResetPassword ? h('button', { type: 'button', class: 'login-forgot', text: 'Esqueci minha senha', onclick: function () {
      if (!email.value) { err.textContent = 'Digite seu e-mail acima e clique de novo em "Esqueci minha senha".'; err.hidden = false; email.focus(); return; }
      api('POST', '/api/auth/reset', { email: email.value }).then(function () {
        err.hidden = true; toast('Se este e-mail tiver acesso, você vai receber um link para criar uma nova senha.');
      }).catch(function (e2) { err.textContent = e2.message; err.hidden = false; });
    } }) : null,
    h('a', { class: 'login-back', href: SITE, html: ico('arrow-left', 16) + 'Voltar ao site' }));
    var root = $('#root'); root.innerHTML = '';
    root.appendChild(h('div', { class: 'login' }, form));
    setTimeout(function () { email.focus(); }, 50);
  }

  // =====================================================================
  // Estrutura do painel
  // =====================================================================
  var shell = {};
  function renderShell() {
    var root = $('#root'); root.innerHTML = '';
    var nav = h('nav', { class: 'side-nav' }, NAV.map(function (n) {
      return h('a', { href: '#/' + n[0], 'data-page': n[0], html: ico(n[2], 19) + '<span>' + esc(n[1]) + '</span>' });
    }));
    var side = h('aside', { class: 'side' },
      h('div', { class: 'side-brand', html: '<span class="brand-mark">' + ico('shopping-basket', 20) + '</span><div><strong>Mercado Guarani</strong><small>Painel</small></div>' }),
      nav,
      h('div', { class: 'side-foot' },
        h('a', { class: 'side-link', href: SITE, target: '_blank', rel: 'noopener', html: ico('external-link', 17) + 'Ver site publicado' }),
        h('button', { type: 'button', class: 'side-link', html: ico('log-out', 17) + 'Sair', onclick: logout })));
    var title = h('h1', { class: 'top-title' });
    var top = h('header', { class: 'top' },
      h('button', { type: 'button', class: 'icon-btn menu-toggle', 'aria-label': 'Menu', html: ico('menu', 22), onclick: function () { document.body.classList.toggle('side-open'); } }),
      title,
      h('div', { class: 'top-right' },
        h('a', { class: 'btn btn-sm top-site', href: SITE, target: '_blank', rel: 'noopener', html: ico('external-link', 16) + '<span>Ver site</span>' }),
        h('span', { class: 'top-user', html: ico('lock', 15) + esc(state.admin.name || state.admin.email) })));
    var savebar = h('div', { class: 'savebar', hidden: true });
    var content = h('div', { class: 'content' });
    var iframe = h('iframe', { class: 'pv-frame', title: 'Prévia do site', src: SITE + '?preview=1&embed=1' });
    var frameBox = h('div', { class: 'pv-frame-box' }, iframe);
    var preview = h('aside', { class: 'pv-pane' },
      h('div', { class: 'pv-tools' },
        h('strong', { html: ico('eye', 16) + 'Prévia ao vivo' }),
        h('div', { class: 'seg seg-sm' }, [['mobile', 'smartphone', 'Celular'], ['tablet', 'tablet', 'Tablet'], ['desktop', 'monitor', 'Computador']].map(function (d) {
          return h('button', { type: 'button', class: 'seg-btn' + (state.previewDevice === d[0] ? ' on' : ''), title: d[2], 'aria-label': d[2], html: ico(d[1], 16), onclick: function (e) { state.previewDevice = d[0]; $$('.seg-btn', e.currentTarget.parentNode).forEach(function (x) { x.classList.remove('on'); }); e.currentTarget.classList.add('on'); fitPreview(); } });
        })),
        h('button', { type: 'button', class: 'icon-btn pv-close', 'aria-label': 'Fechar prévia', html: ico('x', 20), onclick: function () { togglePreview(false); } })),
      frameBox);
    var main = h('main', { class: 'main' }, savebar, h('div', { class: 'main-grid' }, content, preview));
    root.appendChild(h('div', { class: 'app' }, side, h('div', { class: 'side-scrim', onclick: function () { document.body.classList.remove('side-open'); } }), h('div', { class: 'app-body' }, top, main)));
    shell = { title: title, content: content, savebar: savebar, iframe: iframe, preview: preview, frameBox: frameBox, nav: nav };
    window.addEventListener('resize', fitPreview);
    if (window.ResizeObserver) new ResizeObserver(fitPreview).observe(frameBox);
  }

  // ---------------- prévia ao vivo ----------------
  var pvTimer;
  function postPreview(now) {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(function () {
      if (shell.iframe && shell.iframe.contentWindow) shell.iframe.contentWindow.postMessage({ type: 'mg:config', config: state.cfg }, location.origin);
    }, now ? 0 : 140);
  }
  function previewReload() { if (shell.iframe && shell.iframe.contentWindow) shell.iframe.contentWindow.postMessage({ type: 'mg:reload' }, location.origin); }
  function previewFocus(id) { if (shell.iframe && shell.iframe.contentWindow) shell.iframe.contentWindow.postMessage({ type: 'mg:focus', id: id }, location.origin); }
  window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.type === 'mg:ready') postPreview(true); });
  function fitPreview() {
    if (!shell.frameBox) return;
    var box = shell.frameBox, f = shell.iframe;
    var bw = box.clientWidth, bh = box.clientHeight;
    if (!bw) return;
    var dw = { mobile: 390, tablet: 820, desktop: 1366 }[state.previewDevice];
    var s = Math.min(1, (bw - 16) / dw);
    f.style.width = dw + 'px'; f.style.height = Math.max(200, (bh - 16) / s) + 'px';
    f.style.transform = 'scale(' + s + ')';
    f.style.left = Math.max(8, (bw - dw * s) / 2) + 'px';
  }
  function togglePreview(on) { state.previewOpen = on; document.body.classList.toggle('pv-open', on); setTimeout(fitPreview, 30); }

  // ---------------- barra de salvar / publicar ----------------
  function configChanged() { paintSavebar(); postPreview(); }
  function paintSavebar() {
    var bar = shell.savebar; if (!bar) return;
    var page = currentPage();
    var dirty = isDirty();
    var show = CONFIG_PAGES[page] || dirty || state.status.hasUnpublished;
    bar.hidden = !show;
    if (!show) return;
    var st = dirty ? ['warn', 'circle-exclamation-point', 'Alterações não salvas'] :
      state.status.hasUnpublished ? ['info', 'save', 'Rascunho salvo, ainda não publicado'] : ['ok', 'circle-check', 'Tudo publicado'];
    bar.innerHTML = '';
    bar.appendChild(h('div', { class: 'sb-status sb-' + st[0], html: ico(st[1], 18) + '<span>' + st[2] + '</span>' }));
    var acts = h('div', { class: 'sb-actions' });
    if (CONFIG_PAGES[page]) acts.appendChild(h('button', { type: 'button', class: 'btn btn-sm pv-toggle', html: ico('eye', 16) + 'Prévia', onclick: function () { togglePreview(!state.previewOpen); } }));
    acts.appendChild(h('button', { type: 'button', class: 'btn btn-sm', disabled: !dirty, html: ico('rotate-ccw', 16) + '<span>Cancelar</span>', title: 'Desfazer alterações não salvas', onclick: cancelChanges }));
    acts.appendChild(h('button', { type: 'button', class: 'btn btn-sm', disabled: !dirty, html: ico('save', 16) + '<span>Salvar</span>', onclick: function (e) { saveDraft(e.currentTarget); } }));
    acts.appendChild(h('button', { type: 'button', class: 'btn btn-sm', html: ico('external-link', 16) + '<span>Pré-visualizar</span>', title: 'Abrir o rascunho em uma nova aba', onclick: function (e) { openPreviewTab(e.currentTarget); } }));
    acts.appendChild(h('button', { type: 'button', class: 'btn btn-sm btn-accent', disabled: !dirty && !state.status.hasUnpublished, html: ico('send', 16) + 'Publicar', onclick: function (e) { publish(e.currentTarget); } }));
    bar.appendChild(acts);
  }
  function saveDraft(btn) {
    busy(btn, true);
    return api('PUT', '/api/admin/config', { config: state.cfg }).then(function (d) {
      state.cfg = d.draft; state.savedJson = JSON.stringify(d.draft); state.status = d.status;
      toast('Rascunho salvo.'); paintSavebar(); postPreview(true);
    }).catch(fail).finally(function () { busy(btn, false); });
  }
  function openPreviewTab(btn) {
    var w = window.open('about:blank', '_blank');
    var go = function () { if (w) w.location = SITE + '?preview=1'; };
    if (isDirty()) saveDraft(btn).then(go); else go();
  }
  function publish(btn) {
    busy(btn, true);
    api('POST', '/api/admin/config/publish', { config: state.cfg }).then(function (d) {
      state.cfg = d.draft; state.savedJson = JSON.stringify(d.draft); state.status = d.status;
      toast('Site publicado! As alterações já estão no ar.'); paintSavebar(); postPreview(true);
    }).catch(fail).finally(function () { busy(btn, false); });
  }
  function cancelChanges() {
    confirmDialog('Cancelar alterações?', 'As alterações que ainda não foram salvas serão desfeitas.', 'Desfazer alterações', true).then(function (ok) {
      if (!ok) return;
      state.cfg = JSON.parse(state.savedJson);
      route(); postPreview(true); toast('Alterações desfeitas.');
    });
  }
  window.addEventListener('beforeunload', function (e) { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

  function logout() {
    var go = function () { api('POST', '/api/auth/logout').finally(function () { state.admin = null; state.cfg = null; renderLogin(); }); };
    if (isDirty()) confirmDialog('Sair sem salvar?', 'Você tem alterações não salvas no site.', 'Sair mesmo assim', true).then(function (ok) { if (ok) go(); });
    else go();
  }

  // =====================================================================
  // Roteamento
  // =====================================================================
  function currentPage() { var m = (location.hash || '').match(/^#\/([\w-]+)/); var p = m ? m[1] : 'visao-geral'; return PAGES[p] ? p : 'visao-geral'; }
  function route() {
    if (!state.admin) return;
    var page = currentPage();
    var nav = NAV.filter(function (n) { return n[0] === page; })[0];
    shell.title.textContent = nav ? nav[1] : '';
    $$('a', shell.nav).forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-page') === page); });
    document.body.classList.remove('side-open');
    document.body.classList.toggle('has-preview', !!CONFIG_PAGES[page]);
    if (!CONFIG_PAGES[page]) togglePreview(false);
    shell.content.innerHTML = '';
    shell.content.scrollTop = 0; window.scrollTo(0, 0);
    paintSavebar();
    var r = PAGES[page]();
    if (r && r.then) r.catch(fail);
    setTimeout(fitPreview, 30);
  }
  window.addEventListener('hashchange', route);

  function pageHead(title, sub, actions) {
    return h('div', { class: 'page-head' }, h('div', {}, h('h2', { text: title }), sub ? h('p', { class: 'muted', html: sub }) : null), actions ? h('div', { class: 'page-actions' }, actions) : null);
  }
  function card(title, body, opts) {
    opts = opts || {};
    return h('section', { class: 'card ' + (opts.cls || '') }, title ? h('div', { class: 'card-head' }, h('h3', { html: (opts.icon ? ico(opts.icon, 18) : '') + esc(title) }), opts.extra || null) : null, h('div', { class: 'card-body' }, body));
  }
  function grid2() { return h('div', { class: 'grid2' }, Array.prototype.slice.call(arguments)); }

  // =====================================================================
  // Páginas
  // =====================================================================
  var PAGES = {};

  // ---------------- Visão geral ----------------
  PAGES['visao-geral'] = function () {
    var c = shell.content;
    c.appendChild(pageHead('Olá! 👋', 'Gerencie produtos, ofertas e a aparência do site do Mercado Guarani.'));
    var holder = h('div', { class: 'stack' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(holder);
    return api('GET', '/api/admin/overview').then(function (d) {
      holder.innerHTML = '';
      var stat = function (n, l, icon, href, tone) { return h('a', { class: 'stat ' + (tone || ''), href: href }, h('span', { class: 'stat-ico', html: ico(icon, 22) }), h('div', {}, h('strong', { text: n }), h('span', { text: l }))); };
      holder.appendChild(h('div', { class: 'stats' },
        stat(d.products, 'produtos cadastrados', 'package', '#/produtos'),
        stat(d.onSale, 'em oferta', 'badge-percent', '#/ofertas', 'orange'),
        stat(d.featured, 'em destaque', 'star', '#/produtos?f=destaque'),
        stat(d.categories + ' / ' + d.subcategories, 'categorias / subcategorias', 'folder-tree', '#/categorias'),
        stat(d.hidden, 'ocultos', 'eye-off', '#/produtos?f=ocultos', 'gray'),
        stat(d.noPhoto, 'sem foto', 'image', '#/produtos?f=semfoto', 'gray')));
      var pub = d.status.hasUnpublished || isDirty();
      holder.appendChild(card('Publicação do site', h('div', { class: 'pub-row' },
        h('div', { class: 'pub-ico ' + (pub ? 'warn' : 'ok'), html: ico(pub ? 'circle-exclamation-point' : 'circle-check', 26) }),
        h('div', { class: 'grow' }, h('strong', { text: pub ? 'Existem alterações de aparência/textos que ainda não foram publicadas.' : 'O site está atualizado com a última versão publicada.' }),
          h('p', { class: 'muted small', text: d.status.publishedAt ? 'Última publicação: ' + fmtDate(d.status.publishedAt) : '' })),
        pub ? h('button', { class: 'btn btn-accent', type: 'button', html: ico('send', 16) + 'Publicar agora', onclick: function (e) { publish(e.currentTarget); setTimeout(route, 800); } }) : h('a', { class: 'btn', href: SITE, target: '_blank', html: ico('external-link', 16) + 'Ver site' })), { icon: 'send' }));
      var ck = d.checklist;
      var items = [
        [ck.whatsapp, 'Cadastrar o número de WhatsApp', '#/contato'],
        [ck.address, 'Informar o endereço da loja', '#/endereco'],
        [ck.hours, 'Informar o horário de funcionamento', '#/endereco'],
        [ck.logo, 'Enviar o logotipo', '#/loja'],
        [ck.banners, 'Colocar fotos nos banners', '#/banners'],
        [!d.samples, d.samples ? 'Substituir/remover os ' + d.samples + ' produtos de exemplo' : 'Produtos de exemplo removidos', '#/configuracoes'],
        [!state.admin.must_change_password, 'Trocar a senha inicial', '#/configuracoes'],
      ];
      var done = items.filter(function (i) { return i[0]; }).length;
      holder.appendChild(grid2(
        card('Complete seu site (' + done + '/' + items.length + ')', h('ul', { class: 'checklist' }, items.map(function (i) {
          return h('li', { class: i[0] ? 'done' : '' }, h('a', { href: i[2], html: ico(i[0] ? 'circle-check' : 'circle-dashed', 18) + '<span>' + esc(i[1]) + '</span>' + (i[0] ? '' : ico('chevron-right', 16)) }));
        })), { icon: 'list' }),
        card('Atalhos', h('div', { class: 'quick-actions' },
          h('a', { class: 'qa', href: '#/produtos?novo=1', html: ico('plus', 22) + '<span>Novo produto</span>' }),
          h('a', { class: 'qa', href: '#/ofertas', html: ico('badge-percent', 22) + '<span>Gerenciar ofertas</span>' }),
          h('a', { class: 'qa', href: '#/banners', html: ico('image', 22) + '<span>Trocar banners</span>' }),
          h('a', { class: 'qa', href: '#/editor', html: ico('layout-template', 22) + '<span>Editor visual</span>' }),
          h('a', { class: 'qa', href: '#/aparencia', html: ico('palette', 22) + '<span>Cores e fontes</span>' }),
          h('a', { class: 'qa', href: '#/categorias', html: ico('folder', 22) + '<span>Categorias</span>' })), { icon: 'zap' })));
      if (d.recent.length) {
        holder.appendChild(card('Alterados recentemente', h('div', { class: 'recent' }, d.recent.map(function (p) {
          return h('a', { class: 'recent-item', href: '#/produtos?editar=' + p.id }, h('span', { class: 'thumb' }, p.image ? h('img', { src: p.image, alt: '' }) : h('span', { html: ico('package', 18) })),
            h('span', { class: 'grow' }, h('strong', { text: p.name }), h('small', { class: 'muted', text: fmtDate(p.updated_at) })), h('span', { html: ico('pencil', 16) }));
        })), { icon: 'clock' }));
      }
    });
  };

  // ---------------- Editor visual ----------------
  var SECTION_LABEL = {
    hero: 'Banner principal', search: 'Barra de busca', quickCategories: 'Atalhos de categorias', promotions: 'Ofertas', featured: 'Mais procurados',
    recent: 'Novidades', categories: 'Departamentos', about: 'Sobre a loja', location: 'Localização', contact: 'Contato', text: 'Texto com imagem',
    banner: 'Faixa promocional', categoryProducts: 'Produtos de uma categoria', features: 'Vantagens',
  };
  var SECTION_ICON = {
    hero: 'image', search: 'search', quickCategories: 'layers', promotions: 'badge-percent', featured: 'star', recent: 'sparkles', categories: 'folder',
    about: 'info', location: 'map-pin', contact: 'message-circle', text: 'type', banner: 'megaphone', categoryProducts: 'package', features: 'award',
  };
  var SECTION_DESC = {
    hero: 'O carrossel grande do topo (os slides são editados em Banners).', search: 'Campo de busca em destaque.', quickCategories: 'Botões redondos para cada categoria.',
    promotions: 'Vitrine com os produtos em oferta.', featured: 'Vitrine com os produtos marcados como destaque.', recent: 'Vitrine com os últimos produtos cadastrados.',
    categories: 'Cartões com todos os departamentos.', about: 'Texto sobre a loja com imagem.', location: 'Mapa, endereço, horário e botão Como chegar.',
    contact: 'Botões de WhatsApp, telefone, e-mail e redes sociais.', text: 'Bloco livre com título, texto, imagem e botão.',
    banner: 'Faixa com imagem de fundo, título e botão.', categoryProducts: 'Vitrine com produtos de uma categoria à sua escolha.', features: 'Lista de diferenciais com ícones.',
  };
  var BG_OPTS = [['default', 'Branco (padrão)'], ['surface', 'Cinza claro'], ['primary', 'Cor principal (azul)'], ['dark', 'Azul escuro'], ['accent', 'Destaque (laranja)'], ['custom', 'Cor personalizada']];
  var openSection = null;

  PAGES.editor = function () {
    var c = shell.content;
    c.appendChild(pageHead('Editor visual', 'Edite textos, imagens e a ordem das seções da página inicial. Arraste pelo ' + ico('grip-vertical', 14) + ' para reordenar. A prévia ao lado mostra as mudanças na hora.'));
    var cfg = state.cfg;

    // Cabeçalho
    var hd = collapsible('Cabeçalho (topo do site)', 'panel-top', function () {
      var linksBox = h('div', { class: 'stack' });
      function paintLinks() {
        linksBox.innerHTML = '';
        cfg.header.links.forEach(function (l, i) {
          linksBox.appendChild(h('div', { class: 'row-item' },
            h('span', { class: 'handle', html: ico('grip-vertical', 16) }),
            h('div', { class: 'grow grid2 tight' }, fText(CB, '', 'header.links.' + i + '.label', { placeholder: 'Nome do link' }), fLink(CB, '', 'header.links.' + i + '.target')),
            h('button', { type: 'button', class: 'icon-btn danger', title: 'Remover link', html: ico('trash', 17), onclick: function () { cfg.header.links.splice(i, 1); configChanged(); paintLinks(); } })));
        });
        sortable(linksBox, function (from, to) { move(cfg.header.links, from, to); configChanged(); paintLinks(); });
      }
      paintLinks();
      return h('div', { class: 'stack' },
        fSwitch(CB, 'Barra de aviso no topo', 'header.announcement.enabled', 'Faixa colorida acima do cabeçalho.'),
        fText(CB, 'Texto da barra de aviso', 'header.announcement.text', { max: 200 }),
        h('div', { class: 'grid3' }, fColor(CB, 'Fundo do aviso', 'header.announcement.bg'), fColor(CB, 'Texto do aviso', 'header.announcement.color'), fIcon(CB, 'Ícone do aviso', 'header.announcement.icon', true)),
        h('div', { class: 'grid2' }, fColor(CB, 'Cor de fundo do cabeçalho', 'theme.headerBg'), fColor(CB, 'Cor do texto do cabeçalho', 'theme.headerText')),
        fSwitch(CB, 'Cabeçalho fixo ao rolar', 'header.sticky'),
        fSwitch(CB, 'Mostrar busca no cabeçalho', 'header.showSearch'),
        fSwitch(CB, 'Mostrar botão de WhatsApp no cabeçalho', 'header.showWhatsapp'),
        fText(CB, 'Texto do botão de WhatsApp', 'header.whatsappText', { max: 40 }),
        h('div', { class: 'sub-title', text: 'Links do menu' }), linksBox,
        h('button', { type: 'button', class: 'btn btn-sm', html: ico('plus', 16) + 'Adicionar link', onclick: function () { cfg.header.links.push({ label: 'Novo link', target: '#ofertas' }); configChanged(); paintLinks(); } }),
        h('p', { class: 'fld-hint', html: 'O logotipo e o nome da loja são editados em <a href="#/loja">Informações da loja</a>.' }));
    });
    c.appendChild(hd);

    // Seções
    var list = h('div', { class: 'sec-list' });
    function paintList() {
      list.innerHTML = '';
      cfg.sections.forEach(function (s, i) { list.appendChild(sectionItem(s, i, paintList)); });
      sortable(list, function (from, to) { move(cfg.sections, from, to); configChanged(); paintList(); }, '.sec-handle');
    }
    paintList();
    c.appendChild(h('div', { class: 'sub-head' }, h('h3', { text: 'Seções da página inicial' }),
      h('button', { type: 'button', class: 'btn btn-primary btn-sm', html: ico('plus', 16) + 'Adicionar seção', onclick: function () { addSectionDialog(paintList); } })));
    c.appendChild(list);

    // Rodapé
    c.appendChild(collapsible('Rodapé (final do site)', 'panel-bottom', function () {
      return h('div', { class: 'stack' },
        fText(CB, 'Texto do rodapé', 'footer.text', { rows: 3, max: 500 }),
        h('div', { class: 'grid2' }, fColor(CB, 'Cor de fundo do rodapé', 'theme.footerBg'), fColor(CB, 'Cor do texto do rodapé', 'theme.footerText')),
        fSwitch(CB, 'Mostrar lista de departamentos', 'footer.showCategories'),
        fSwitch(CB, 'Mostrar contatos e endereço', 'footer.showContact'),
        fSwitch(CB, 'Mostrar horário de funcionamento', 'footer.showHours'),
        fSwitch(CB, 'Mostrar ícones das redes sociais', 'footer.showSocial'),
        fText(CB, 'Direitos autorais', 'footer.copyright', { hint: 'Use {ano} para o ano atual.' }),
        fText(CB, 'Observação (letras pequenas)', 'footer.note', { rows: 2, max: 400 }));
    }));
  };

  function collapsible(title, icon, build, open) {
    var body = h('div', { class: 'col-body', hidden: !open });
    var built = false;
    var head = h('button', { type: 'button', class: 'col-head', html: ico(icon, 18) + '<span>' + esc(title) + '</span>' + ico('chevron-down', 18) });
    var box = h('div', { class: 'col' + (open ? ' open' : '') }, head, body);
    function ensure() { if (!built) { body.appendChild(build()); built = true; } }
    if (open) ensure();
    head.addEventListener('click', function () { ensure(); body.hidden = !body.hidden; box.classList.toggle('open', !body.hidden); });
    return box;
  }

  function sectionItem(s, i, repaint) {
    var cfg = state.cfg, base = 'sections.' + i;
    var isOpen = openSection === s.id;
    var body = h('div', { class: 'sec-body', hidden: !isOpen });
    var eye = h('button', { type: 'button', class: 'icon-btn' + (s.visible ? '' : ' off'), title: s.visible ? 'Ocultar seção' : 'Mostrar seção', html: ico(s.visible ? 'eye' : 'eye-off', 18) });
    eye.addEventListener('click', function (e) { e.stopPropagation(); s.visible = !s.visible; configChanged(); repaint(); });
    var head = h('div', { class: 'sec-row' },
      h('span', { class: 'sec-handle', title: 'Arraste para reordenar', html: ico('grip-vertical', 18) }),
      h('span', { class: 'sec-type-ico', html: ico(SECTION_ICON[s.type], 18) }),
      h('div', { class: 'sec-names' }, h('strong', { text: s.title || SECTION_LABEL[s.type] }), h('small', { text: SECTION_LABEL[s.type] + (s.visible ? '' : ' · oculta') })),
      eye,
      h('button', { type: 'button', class: 'icon-btn', title: 'Duplicar', html: ico('copy', 17), onclick: function (e) { e.stopPropagation(); var copy = clone(s); copy.id = uid('s'); copy.anchor = (s.anchor || 'secao') + '-2'; cfg.sections.splice(i + 1, 0, copy); configChanged(); repaint(); toast('Seção duplicada.'); } }),
      h('button', { type: 'button', class: 'icon-btn danger', title: 'Excluir seção', html: ico('trash', 17), onclick: function (e) {
        e.stopPropagation();
        confirmDialog('Excluir seção?', 'A seção “' + (s.title || SECTION_LABEL[s.type]) + '” será removida da página. Você pode cancelar antes de salvar.', 'Excluir', true).then(function (ok) {
          if (ok) { cfg.sections.splice(i, 1); configChanged(); repaint(); }
        });
      } }),
      h('span', { class: 'sec-chev', html: ico('chevron-down', 18) }));
    var item = h('div', { class: 'sec-item' + (isOpen ? ' open' : '') + (s.visible ? '' : ' is-hidden') }, head, body);
    function build() { body.innerHTML = ''; body.appendChild(sectionForm(s, base)); }
    if (isOpen) build();
    head.addEventListener('click', function () {
      var willOpen = body.hidden;
      $$('.sec-item.open').forEach(function (o) { if (o !== item) { o.classList.remove('open'); $('.sec-body', o).hidden = true; } });
      if (willOpen) { build(); openSection = s.id; previewFocus(s.id); } else openSection = null;
      body.hidden = !willOpen; item.classList.toggle('open', willOpen);
    });
    // atualiza o título exibido ao digitar
    body.addEventListener('input', function () { $('.sec-names strong', head).textContent = s.title || SECTION_LABEL[s.type]; });
    return item;
  }

  function sectionForm(s, base) {
    var P = function (k) { return base + '.' + k; };
    var parts = [];
    var common = [
      fText(CB, 'Título', P('title'), { max: 200 }),
      fText(CB, 'Subtítulo', P('subtitle'), { max: 400 }),
    ];
    if (s.type === 'hero') {
      parts.push(h('div', { class: 'note', html: ico('info', 16) + '<span>Os slides (imagens, títulos e botões) são editados na página <a href="#/banners">Banners</a>.</span>' }));
      parts.push(fSeg(CB, 'Altura do banner', 'banners.height', [['sm', 'Baixo'], ['md', 'Médio'], ['lg', 'Alto']]));
      return h('div', { class: 'stack' }, parts, advanced(s, base, true));
    }
    parts = parts.concat(common);
    switch (s.type) {
      case 'search': parts.push(fText(CB, 'Texto de exemplo dentro da busca', P('placeholder'), { max: 120 })); break;
      case 'quickCategories': parts.push(fSeg(CB, 'Estilo', P('style'), [['icons', 'Ícones redondos'], ['chips', 'Botões compactos']])); break;
      case 'categories': parts.push(fSeg(CB, 'Estilo', P('style'), [['cards', 'Cartões grandes'], ['compact', 'Lista compacta']])); break;
      case 'promotions': case 'featured': case 'recent': case 'categoryProducts':
        if (s.type === 'categoryProducts') {
          var opts = [[0, 'Escolha uma categoria…']];
          state.categories.forEach(function (c) { opts.push([c.id, c.name]); c.children.forEach(function (x) { opts.push([x.id, '   ' + c.name + ' › ' + x.name]); }); });
          parts.push(fSelect(CB, 'Categoria exibida', P('categoryId'), opts));
        }
        parts.push(fIcon(CB, 'Ícone do título', P('icon'), true));
        parts.push(fNum(CB, 'Quantidade de produtos exibidos', P('limit'), 2, 48, 1));
        parts.push(fSeg(CB, 'Exibição', P('layout'), [['grid', 'Grade', 'layers'], ['carousel', 'Carrossel (deslizar)', 'move']]));
        parts.push(fText(CB, 'Texto do link “ver todos”', P('buttonText'), { placeholder: 'Ver todos', max: 60 }));
        parts.push(h('p', { class: 'fld-hint', html: s.type === 'promotions' ? 'Mostra os produtos marcados como oferta. Gerencie em <a href="#/ofertas">Ofertas</a>.' :
          s.type === 'featured' ? 'Mostra os produtos marcados como “Destaque” no cadastro do produto.' : s.type === 'recent' ? 'Mostra os produtos cadastrados mais recentemente.' : '' }));
        break;
      case 'about': case 'text':
        parts.push(fText(CB, 'Texto', P('text'), { rows: 6, max: 4000 }));
        parts.push(fImage(CB, 'Imagem', P('image'), { aspect: 'wide', maxWidth: 1400 }));
        parts.push(fSeg(CB, 'Posição da imagem', P('imageSide'), [['left', 'Esquerda'], ['right', 'Direita']]));
        parts.push(h('div', { class: 'grid2' }, fText(CB, 'Texto do botão (opcional)', P('buttonText'), { max: 60 }), h('div')));
        parts.push(fLink(CB, 'Link do botão', P('buttonLink')));
        break;
      case 'banner':
        parts.push(fImage(CB, 'Imagem de fundo (opcional)', P('image'), { aspect: 'banner', maxWidth: 1920 }));
        parts.push(fNum(CB, 'Escurecer imagem (para o texto aparecer)', P('overlay'), 0, 90, 5, '%'));
        parts.push(fSeg(CB, 'Alinhamento do texto', P('align'), [['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']]));
        parts.push(fSeg(CB, 'Altura', P('height'), [['sm', 'Baixa'], ['md', 'Média'], ['lg', 'Alta']]));
        parts.push(fText(CB, 'Texto do botão', P('buttonText'), { max: 60 }));
        parts.push(fLink(CB, 'Link do botão', P('buttonLink')));
        break;
      case 'features': parts.push(featuresEditor(s, base)); break;
      case 'location':
        parts.push(fSwitch(CB, 'Mostrar mapa do Google', P('showMap'), 'O mapa aparece quando o endereço estiver preenchido.'));
        parts.push(h('div', { class: 'note', html: ico('info', 16) + '<span>Endereço e horários são editados em <a href="#/endereco">Endereço</a>.</span>' }));
        break;
      case 'contact':
        parts.push(fText(CB, 'Texto adicional', P('text'), { rows: 3, max: 1000 }));
        parts.push(h('div', { class: 'note', html: ico('info', 16) + '<span>WhatsApp, telefone, e-mail e redes sociais são editados em <a href="#/contato">Contato</a>.</span>' }));
        break;
    }
    return h('div', { class: 'stack' }, parts, advanced(s, base));
  }
  function advanced(s, base, noBg) {
    var P = function (k) { return base + '.' + k; };
    var colorBox = h('div', { hidden: s.bg !== 'custom' }, fColor(CB, 'Cor de fundo personalizada', P('bgColor')));
    return h('details', { class: 'adv' }, h('summary', { html: ico('settings', 15) + 'Fundo e link da seção' }),
      h('div', { class: 'stack' },
        noBg ? null : fSelect(CB, 'Cor de fundo da seção', P('bg'), BG_OPTS, null, function (v) { colorBox.hidden = v !== 'custom'; }),
        noBg ? null : colorBox,
        fText(CB, 'Âncora (endereço da seção)', P('anchor'), { hint: 'Usado nos links do menu: <code>#' + esc(s.anchor || 'nome') + '</code>. Use letras minúsculas e hífen.', max: 40 })));
  }
  function featuresEditor(s, base) {
    var box = h('div', { class: 'stack' });
    function paint() {
      box.innerHTML = '';
      box.appendChild(h('div', { class: 'sub-title', text: 'Itens' }));
      var listEl = h('div', { class: 'stack' });
      s.items.forEach(function (it, i) {
        var P = base + '.items.' + i + '.';
        listEl.appendChild(h('div', { class: 'row-item card-lite' },
          h('span', { class: 'handle', html: ico('grip-vertical', 16) }),
          h('div', { class: 'grow stack' }, fIcon(CB, 'Ícone', P + 'icon'), fText(CB, 'Título', P + 'title', { max: 100 }), fText(CB, 'Texto', P + 'text', { rows: 2, max: 300 })),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Remover item', html: ico('trash', 17), onclick: function () { s.items.splice(i, 1); configChanged(); paint(); } })));
      });
      sortable(listEl, function (a, b) { move(s.items, a, b); configChanged(); paint(); });
      box.appendChild(listEl);
      box.appendChild(h('button', { type: 'button', class: 'btn btn-sm', html: ico('plus', 16) + 'Adicionar item', onclick: function () { s.items.push({ icon: 'star', title: 'Novo diferencial', text: '' }); configChanged(); paint(); } }));
    }
    paint();
    return box;
  }
  function addSectionDialog(repaint) {
    var grid = h('div', { class: 'type-grid' });
    var m = modal({ title: 'Adicionar seção', wide: true, body: grid });
    Object.keys(SECTION_LABEL).forEach(function (t) {
      grid.appendChild(h('button', { type: 'button', class: 'type-card', onclick: function () {
        var s = newSection(t);
        state.cfg.sections.push(s); openSection = s.id; configChanged(); repaint(); m.close();
        toast('Seção adicionada no final da página. Arraste para mudar a posição.');
        setTimeout(function () { previewFocus(s.id); var el = $('.sec-item.open'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 300);
      } }, h('span', { class: 'type-ico', html: ico(SECTION_ICON[t], 22) }), h('strong', { text: SECTION_LABEL[t] }), h('small', { text: SECTION_DESC[t] })));
    });
  }
  function newSection(t) {
    var s = { id: uid('s'), type: t, visible: true, title: SECTION_LABEL[t], subtitle: '', bg: 'default', bgColor: '#FFFFFF', anchor: '' };
    s.anchor = norm(s.title).replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).slice(2, 5);
    if (t === 'hero') s.title = '';
    if (t === 'search') s.placeholder = 'Buscar produtos…';
    if (/promotions|featured|recent|categoryProducts/.test(t)) { s.limit = 10; s.layout = 'grid'; s.icon = ''; s.buttonText = ''; s.categoryId = 0; }
    if (t === 'text' || t === 'about') { s.text = 'Escreva aqui o seu texto.'; s.image = ''; s.imageSide = 'right'; s.buttonText = ''; s.buttonLink = ''; }
    if (t === 'banner') { s.title = 'Aproveite nossas ofertas'; s.subtitle = 'Preços especiais toda semana'; s.image = ''; s.align = 'center'; s.overlay = 40; s.buttonText = 'Ver ofertas'; s.buttonLink = '#/ofertas'; s.height = 'sm'; }
    if (t === 'features') s.items = [{ icon: 'star', title: 'Diferencial', text: 'Descreva aqui.' }];
    if (t === 'location') s.showMap = true;
    if (t === 'contact') s.text = '';
    if (t === 'quickCategories' || t === 'categories') s.style = t === 'categories' ? 'cards' : 'icons';
    return s;
  }
  function move(arr, from, to) { var x = arr.splice(from, 1)[0]; arr.splice(to, 0, x); }
  function sortable(el, onEnd, handle) {
    if (!window.Sortable) return;
    window.Sortable.create(el, { handle: handle || '.handle', animation: 160, ghostClass: 'drag-ghost', onEnd: function (e) { if (e.oldIndex !== e.newIndex) onEnd(e.oldIndex, e.newIndex); } });
  }

  // ---------------- Banners ----------------
  PAGES.banners = function () {
    var c = shell.content, b = state.cfg.banners;
    c.appendChild(pageHead('Banners', 'Os banners aparecem no carrossel grande do topo da página. Use fotos horizontais (ex.: 1920×720). Sem foto, o banner usa um fundo azul decorado.'));
    c.appendChild(card('Configurações do carrossel', h('div', { class: 'stack' },
      fSwitch(CB, 'Passar automaticamente', 'banners.autoplay'),
      fNum(CB, 'Tempo de cada banner', 'banners.interval', 3, 20, 1, ' s'),
      fSeg(CB, 'Altura', 'banners.height', [['sm', 'Baixo'], ['md', 'Médio'], ['lg', 'Alto']])), { icon: 'settings' }));
    var list = h('div', { class: 'stack' });
    function paint() {
      list.innerHTML = '';
      if (!b.slides.length) list.appendChild(h('div', { class: 'empty-card', html: ico('image', 30) + '<p>Nenhum banner. Clique em “Adicionar banner”.</p>' }));
      b.slides.forEach(function (sl, i) {
        var P = 'banners.slides.' + i + '.';
        var head = h('div', { class: 'slide-head' },
          h('span', { class: 'handle', html: ico('grip-vertical', 18) }),
          h('span', { class: 'slide-thumb' }, sl.image ? h('img', { src: sl.image, alt: '' }) : h('span', { html: ico(sl.icon || 'image', 20) })),
          h('strong', { class: 'grow', text: sl.title || 'Banner ' + (i + 1) }),
          fSwitch(CB, 'Visível', P + 'visible'),
          h('button', { type: 'button', class: 'icon-btn', title: 'Duplicar', html: ico('copy', 17), onclick: function () { var cp = clone(sl); cp.id = uid('b'); b.slides.splice(i + 1, 0, cp); configChanged(); paint(); } }),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Excluir banner', html: ico('trash', 17), onclick: function () {
            confirmDialog('Excluir banner?', 'Este banner será removido.', 'Excluir', true).then(function (ok) { if (ok) { b.slides.splice(i, 1); configChanged(); paint(); } });
          } }));
        list.appendChild(h('div', { class: 'card slide' }, head, h('div', { class: 'card-body stack' },
          grid2(fImage(CB, 'Imagem do banner (computador)', P + 'image', { aspect: 'banner', maxWidth: 1920, hint: 'Ideal: 1920×720 px.' }),
            fImage(CB, 'Imagem para celular (opcional)', P + 'imageMobile', { aspect: 'bannerMobile', maxWidth: 900, hint: 'Se vazio, usa a imagem do computador.' })),
          fText(CB, 'Etiqueta (texto pequeno acima do título)', P + 'eyebrow', { max: 60 }),
          fText(CB, 'Título', P + 'title', { max: 140 }),
          fText(CB, 'Subtítulo', P + 'subtitle', { rows: 2, max: 300 }),
          grid2(fText(CB, 'Texto do botão', P + 'buttonText', { max: 40 }), fIcon(CB, 'Ícone decorativo (quando não há foto)', P + 'icon')),
          fLink(CB, 'Link do botão', P + 'buttonLink'),
          grid2(fSeg(CB, 'Alinhamento do texto', P + 'align', [['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']]),
            fNum(CB, 'Escurecer a foto', P + 'overlay', 0, 90, 5, '%')))));
        $('.slide-head .sw-fld', list.lastChild).addEventListener('click', function (e) { e.stopPropagation(); });
      });
      sortable(list, function (a, z) { move(b.slides, a, z); configChanged(); paint(); });
    }
    paint();
    c.appendChild(h('div', { class: 'sub-head' }, h('h3', { text: 'Banners (' + b.slides.length + ')' }),
      h('button', { type: 'button', class: 'btn btn-primary btn-sm', html: ico('plus', 16) + 'Adicionar banner', onclick: function () {
        b.slides.push({ id: uid('b'), visible: true, image: '', imageMobile: '', align: 'left', overlay: 35, eyebrow: '', title: 'Novo banner', subtitle: '', buttonText: 'Ver ofertas', buttonLink: '#ofertas', icon: 'shopping-basket' });
        configChanged(); paint(); list.lastChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } })));
    c.appendChild(list);
  };

  // ---------------- Aparência ----------------
  var PRESETS = [
    ['Guarani (padrão)', { primary: '#123A91', primaryDark: '#09265F', accent: '#F39A35', headerBg: '#123A91', footerBg: '#09265F', surface: '#F4F6FA', price: '#123A91' }],
    ['Azul noturno', { primary: '#0B2C6F', primaryDark: '#061B45', accent: '#F39A35', headerBg: '#061B45', footerBg: '#061B45', surface: '#F2F4F8', price: '#0B2C6F' }],
    ['Azul vibrante', { primary: '#1A4FD1', primaryDark: '#0D2F86', accent: '#FFA733', headerBg: '#1A4FD1', footerBg: '#0D2F86', surface: '#F3F6FD', price: '#1A4FD1' }],
    ['Cabeçalho branco', { primary: '#123A91', primaryDark: '#09265F', accent: '#F39A35', headerBg: '#FFFFFF', headerText: '#123A91', footerBg: '#09265F', surface: '#F4F6FA', price: '#123A91' }],
  ];
  PAGES.aparencia = function () {
    var c = shell.content, t = state.cfg.theme;
    c.appendChild(pageHead('Aparência', 'Cores, fontes, botões e cartões de produto. As mudanças aparecem na prévia na hora.',
      [h('button', { type: 'button', class: 'btn btn-sm', html: ico('rotate-ccw', 16) + 'Restaurar padrão', onclick: function () {
        confirmDialog('Restaurar aparência padrão?', 'Cores, fontes, botões e cartões voltarão ao padrão do Mercado Guarani. Você ainda pode cancelar antes de salvar.', 'Restaurar').then(function (ok) {
          if (ok) { state.cfg.theme = clone(state.defaults.theme); configChanged(); route(); }
        });
      } })]));
    var presets = h('div', { class: 'presets' }, PRESETS.map(function (p) {
      var v = p[1];
      return h('button', { type: 'button', class: 'preset', onclick: function () { Object.assign(state.cfg.theme, { headerText: '#FFFFFF' }, v); configChanged(); route(); toast('Paleta aplicada.'); } },
        h('span', { class: 'preset-sw' }, [v.primary, v.primaryDark, v.accent, v.headerBg].map(function (col) { return h('i', { style: 'background:' + col }); })), h('span', { text: p[0] }));
    }));
    c.appendChild(card('Paletas prontas', presets, { icon: 'palette' }));
    c.appendChild(card('Cores', h('div', { class: 'stack' },
      h('div', { class: 'grid3' }, fColor(CB, 'Cor principal (azul)', 'theme.primary'), fColor(CB, 'Azul escuro', 'theme.primaryDark'), fColor(CB, 'Cor de destaque (laranja)', 'theme.accent')),
      h('div', { class: 'grid3' }, fColor(CB, 'Fundo do site', 'theme.background'), fColor(CB, 'Fundo secundário (cinza)', 'theme.surface'), fColor(CB, 'Texto', 'theme.text')),
      h('div', { class: 'grid3' }, fColor(CB, 'Texto secundário', 'theme.muted'), fColor(CB, 'Cor do preço', 'theme.price'), fColor(CB, 'Cor do preço promocional', 'theme.promo')),
      h('div', { class: 'grid3' }, fColor(CB, 'Fundo do cabeçalho', 'theme.headerBg'), fColor(CB, 'Texto do cabeçalho', 'theme.headerText'), h('div')),
      h('div', { class: 'grid3' }, fColor(CB, 'Fundo do rodapé', 'theme.footerBg'), fColor(CB, 'Texto do rodapé', 'theme.footerText'), h('div'))), { icon: 'droplets' }));
    var fonts = (window.MG_FONTS || []).map(function (f) { return [f, f]; });
    c.appendChild(card('Fontes e tamanhos', h('div', { class: 'stack' },
      grid2(fSelect(CB, 'Fonte dos títulos', 'theme.headingFont', fonts), fSelect(CB, 'Fonte dos textos', 'theme.bodyFont', fonts)),
      fNum(CB, 'Tamanho do texto', 'theme.baseFontSize', 13, 20, 1, ' px'),
      fNum(CB, 'Tamanho dos títulos', 'theme.headingScale', 70, 150, 5, '%'),
      fSeg(CB, 'Espessura dos títulos', 'theme.headingWeight', [[500, 'Média'], [600, 'Seminegrito'], [700, 'Negrito'], [800, 'Extra']])), { icon: 'type' }));
    c.appendChild(card('Botões', h('div', { class: 'stack' },
      fSeg(CB, 'Estilo', 'theme.buttonStyle', [['solid', 'Preenchido'], ['outline', 'Contorno'], ['soft', 'Suave']]),
      fSeg(CB, 'Cor dos botões', 'theme.buttonColor', [['accent', 'Destaque (laranja)'], ['primary', 'Principal (azul)']]),
      fSeg(CB, 'Tamanho', 'theme.buttonSize', [['sm', 'Pequeno'], ['md', 'Médio'], ['lg', 'Grande']]),
      fNum(CB, 'Arredondamento dos botões', 'theme.buttonRadius', 0, 40, 1, ' px', 'Use 40 para botões totalmente arredondados.'),
      fSwitch(CB, 'Texto dos botões em MAIÚSCULAS', 'theme.buttonUppercase')), { icon: 'square-plus' }));
    c.appendChild(card('Cartões de produto', h('div', { class: 'stack' },
      fSeg(CB, 'Layout do cartão', 'theme.cardLayout', [['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['compact', 'Compacto']]),
      fSeg(CB, 'Sombra / borda', 'theme.cardShadow', [['soft', 'Sombra suave'], ['strong', 'Sombra forte'], ['border', 'Só borda'], ['none', 'Nenhuma']]),
      fSeg(CB, 'Foto do produto', 'theme.cardImageFit', [['contain', 'Inteira (sem cortar)'], ['cover', 'Preencher (pode cortar)']]),
      fNum(CB, 'Arredondamento dos cartões', 'theme.radius', 0, 32, 1, ' px'),
      grid2(fNum(CB, 'Produtos por linha (computador)', 'theme.cardColumnsDesktop', 3, 6, 1), fNum(CB, 'Produtos por linha (celular)', 'theme.cardColumnsMobile', 1, 2, 1)),
      fSwitch(CB, 'Mostrar marca no cartão', 'theme.cardShowBrand'),
      fSwitch(CB, 'Mostrar botão no cartão', 'theme.cardShowButton'),
      fText(CB, 'Texto do botão do cartão', 'theme.cardButtonText', { max: 30, hint: 'O botão abre o WhatsApp com o nome e o preço do produto.' })), { icon: 'package' }));
  };

  // ---------------- Informações da loja ----------------
  PAGES.loja = function () {
    var c = shell.content;
    c.appendChild(pageHead('Informações da loja', 'Nome, logotipo, textos gerais do catálogo e informações para o Google.'));
    c.appendChild(card('Identidade', h('div', { class: 'stack' },
      fText(CB, 'Nome da loja', 'store.name', { max: 80 }),
      fText(CB, 'Frase de apresentação (slogan)', 'store.tagline', { max: 160 }),
      fImage(CB, 'Logotipo', 'store.logo', { aspect: 'logo', maxWidth: 800, contain: true, hint: 'Prefira PNG com fundo transparente. A imagem não é cortada.' }),
      fNum(CB, 'Tamanho do logotipo', 'store.logoHeight', 24, 120, 2, ' px'),
      fSwitch(CB, 'Mostrar o nome da loja ao lado do logotipo', 'store.showName'),
      fImage(CB, 'Ícone da aba do navegador (favicon)', 'store.favicon', { aspect: 'square', maxWidth: 256, small: true, contain: true, hint: 'Opcional. Se vazio, usa o logotipo.' })), { icon: 'store' }));
    c.appendChild(card('Textos do catálogo', h('div', { class: 'stack' },
      grid2(fText(CB, 'Etiqueta de oferta', 'catalog.promoBadge', { max: 20 }), fText(CB, 'Etiqueta de destaque', 'catalog.featuredBadge', { max: 20 })),
      grid2(fText(CB, 'Etiqueta de produto novo', 'catalog.newBadge', { max: 20 }), fNum(CB, 'Produto é “novo” por', 'catalog.newDays', 0, 90, 1, ' dias')),
      grid2(fText(CB, 'Texto de indisponível', 'catalog.unavailableText', { max: 30 }), fText(CB, 'Mensagem quando não há produtos', 'catalog.emptyText', { max: 120 })),
      fSwitch(CB, 'Mostrar produtos indisponíveis no site', 'catalog.showUnavailable', 'Se desligado, produtos marcados como indisponíveis somem do site.')), { icon: 'tag' }));
    c.appendChild(card('Google e compartilhamento', h('div', { class: 'stack' },
      fText(CB, 'Título da página', 'seo.title', { max: 120 }),
      fText(CB, 'Descrição', 'seo.description', { rows: 3, max: 300, hint: 'Aparece no Google e quando o link é compartilhado no WhatsApp.' })), { icon: 'globe' }));
  };

  // ---------------- Endereço ----------------
  PAGES.endereco = function () {
    var c = shell.content, cfg = state.cfg;
    c.appendChild(pageHead('Endereço e horário', 'Usado na seção “Onde estamos”, no rodapé e no botão “Como chegar”.'));
    var cep = fText(CB, 'CEP', 'address.zip', { max: 12, inputmode: 'numeric', placeholder: '00000-000' });
    c.appendChild(card('Endereço', h('div', { class: 'stack' },
      h('div', { class: 'grid-addr' }, fText(CB, 'Rua / Avenida', 'address.street', { max: 160 }), fText(CB, 'Número', 'address.number', { max: 20 })),
      grid2(fText(CB, 'Complemento', 'address.complement', { max: 80 }), fText(CB, 'Bairro', 'address.neighborhood', { max: 80 })),
      h('div', { class: 'grid3' }, fText(CB, 'Cidade', 'address.city', { max: 80 }), fText(CB, 'Estado', 'address.state', { max: 40, placeholder: 'Ex.: SP' }), cep),
      fText(CB, 'Ponto de referência', 'address.reference', { max: 160, placeholder: 'Ex.: em frente à praça' }),
      fText(CB, 'Link do Google Maps (opcional)', 'address.mapsLink', { max: 500, placeholder: 'https://maps.app.goo.gl/…', hint: 'No Google Maps, busque a loja, toque em “Compartilhar” e cole o link aqui. Se vazio, o botão “Como chegar” usa o endereço acima.' })), { icon: 'map-pin' }));
    var hoursBox = h('div', { class: 'stack' });
    function paint() {
      hoursBox.innerHTML = '';
      if (!cfg.hours.length) hoursBox.appendChild(h('p', { class: 'muted', text: 'Nenhum horário cadastrado.' }));
      cfg.hours.forEach(function (hr, i) {
        hoursBox.appendChild(h('div', { class: 'row-item' }, h('span', { class: 'handle', html: ico('grip-vertical', 16) }),
          h('div', { class: 'grow grid2 tight' }, fText(CB, '', 'hours.' + i + '.label', { placeholder: 'Ex.: Segunda a sábado', max: 60 }), fText(CB, '', 'hours.' + i + '.value', { placeholder: 'Ex.: 07:00 às 21:00', max: 80 })),
          h('button', { type: 'button', class: 'icon-btn danger', title: 'Remover', html: ico('trash', 17), onclick: function () { cfg.hours.splice(i, 1); configChanged(); paint(); } })));
      });
      sortable(hoursBox, function (a, b) { move(cfg.hours, a, b); configChanged(); paint(); });
    }
    paint();
    c.appendChild(card('Horário de funcionamento', h('div', { class: 'stack' }, hoursBox,
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn btn-sm', html: ico('plus', 16) + 'Adicionar linha', onclick: function () { cfg.hours.push({ label: '', value: '' }); configChanged(); paint(); } }),
        h('button', { type: 'button', class: 'btn btn-sm', html: ico('calendar', 16) + 'Preencher modelo', onclick: function () {
          cfg.hours = [{ label: 'Segunda a sexta', value: '07:00 às 20:00' }, { label: 'Sábado', value: '07:00 às 18:00' }, { label: 'Domingo e feriados', value: '08:00 às 12:00' }];
          configChanged(); paint(); toast('Modelo preenchido. Ajuste para os horários reais.');
        } }))), { icon: 'clock' }));
  };

  // ---------------- Contato ----------------
  PAGES.contato = function () {
    var c = shell.content;
    c.appendChild(pageHead('Contato e WhatsApp', 'Os botões de WhatsApp do site usam o número e as mensagens abaixo.'));
    var test = h('button', { type: 'button', class: 'btn btn-sm', html: ico('external-link', 16) + 'Testar link do WhatsApp', onclick: function () {
      var d = (state.cfg.contact.whatsapp || '').replace(/\D/g, '');
      if (!d) return toast('Informe o número de WhatsApp primeiro.', 'err');
      if (d.length <= 11) d = '55' + d;
      window.open('https://wa.me/' + d + '?text=' + encodeURIComponent(state.cfg.contact.whatsappMessage), '_blank');
    } });
    c.appendChild(card('WhatsApp', h('div', { class: 'stack' },
      fText(CB, 'Número do WhatsApp (com DDD)', 'contact.whatsapp', { inputmode: 'tel', placeholder: '(00) 00000-0000', max: 30, hint: 'Ex.: (11) 98765-4321. O código do Brasil (+55) é adicionado automaticamente.' }),
      fText(CB, 'Mensagem padrão', 'contact.whatsappMessage', { rows: 2, max: 500, hint: 'Texto que já vem escrito quando o cliente clica em “Fale conosco”.' }),
      fText(CB, 'Mensagem ao perguntar sobre um produto', 'contact.productMessage', { rows: 2, max: 500, hint: 'Use <code>{produto}</code> para o nome do produto e <code>{preco}</code> para o preço.' }),
      fSwitch(CB, 'Botão flutuante de WhatsApp', 'contact.floatingButton', 'Botão verde fixo no canto da tela.'),
      test), { icon: 'whatsapp' }));
    c.appendChild(card('Outros contatos', h('div', { class: 'stack' },
      grid2(fText(CB, 'Telefone fixo', 'contact.phone', { inputmode: 'tel', max: 30 }), fText(CB, 'E-mail', 'contact.email', { type: 'email', max: 120 })),
      grid2(fText(CB, 'Instagram', 'contact.instagram', { placeholder: '@mercadoguarani', max: 200 }), fText(CB, 'Facebook', 'contact.facebook', { placeholder: 'Link da página', max: 200 }))), { icon: 'phone' }));
  };

  // ---------------- Importar planilha do sistema da loja ----------------
  var IMPORT_FIELDS = [
    ['name', 'Nome do produto', true, ['nome do produto', 'descricao do produto', 'nome', 'produto', 'descricao', 'mercadoria', 'item']],
    ['price', 'Preço de venda', false, ['preco de venda', 'preco venda', 'pr venda', 'vlr venda', 'valor de venda', 'valor venda', 'preco varejo', 'preco unitario', 'preco', 'valor', 'venda']],
    ['promo_price', 'Preço promocional', false, ['preco promocional', 'promocao', 'promocional', 'oferta', 'promo']],
    ['category', 'Categoria / grupo', false, ['categoria', 'departamento', 'grupo', 'secao', 'familia', 'setor']],
    ['subcategory', 'Subcategoria / subgrupo', false, ['subcategoria', 'subgrupo', 'sub grupo', 'sub-grupo', 'subsecao', 'subfamilia']],
    ['brand', 'Marca', false, ['marca', 'fabricante']],
    ['unit', 'Peso / volume / unidade', false, ['peso/volume', 'peso volume', 'peso', 'volume', 'conteudo', 'gramatura']],
    ['stock', 'Estoque (quantidade)', false, ['estoque atual', 'estoque', 'saldo', 'quantidade', 'qtde', 'qtd']],
    ['description', 'Descrição longa', false, ['descricao complementar', 'descricao longa', 'descricao detalhada', 'observacao', 'observacoes', 'detalhes']],
  ];
  var NOT_PRICE = /custo|compra|promo|oferta|margem|atacado|minimo/;
  function guessColumns(headers) {
    var used = {}, map = {};
    // primeiro os nomes exatos, depois "contém"
    [true, false].forEach(function (exact) {
      IMPORT_FIELDS.forEach(function (f) {
        if (map[f[0]] != null) return;
        for (var w = 0; w < f[3].length && map[f[0]] == null; w++) {
          for (var i = 0; i < headers.length; i++) {
            var hn = norm(headers[i]).replace(/[^a-z0-9/ -]/g, ' ').replace(/\s+/g, ' ').trim();
            if (used[i] || !hn) continue;
            var hit = exact ? hn === f[3][w] : (f[3][w].length > 3 && hn.indexOf(f[3][w]) > -1);
            if (!hit) continue;
            if (f[0] === 'price' && NOT_PRICE.test(hn)) continue;
            if (f[0] === 'category' && /sub/.test(hn)) continue;
            if (f[0] === 'name' && /complement|longa|detalh|observ/.test(hn)) continue;
            map[f[0]] = i; used[i] = 1; break;
          }
        }
      });
    });
    return map;
  }
  function headerRowIndex(rows) {
    for (var i = 0; i < Math.min(rows.length, 15); i++) {
      var cells = rows[i].filter(function (c) { return c !== '' && c != null; });
      var texts = cells.filter(function (c) { return typeof c === 'string' && !/^[\d.,R$\s-]+$/.test(c); });
      if (cells.length >= 2 && texts.length >= cells.length * 0.7) return i;
    }
    return -1;
  }
  var SMALL_WORDS = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, com: 1, sem: 1, para: 1, em: 1, c: 1, s: 1, p: 1 };
  function niceName(s) {
    // "ARROZ TIO JOÃO 5KG" → "Arroz Tio João 5kg"
    return String(s).toLowerCase().split(/(\s+)/).map(function (w, i) {
      if (/^\s+$/.test(w) || !w) return w;
      var u = /^(\d+(?:[.,]\d+)?)(kg|g|mg|ml|l|lt|un|cm|m|mm)$/.exec(w);
      if (u) return u[1] + (u[2] === 'l' || u[2] === 'lt' ? 'L' : u[2]);
      if (i > 0 && SMALL_WORDS[w.replace(/[\/.]$/, '')]) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
  }
  function mostlyUpper(list) {
    var names = list.filter(function (x) { return /[a-zà-ú]/i.test(x); });
    return names.length > 0 && names.filter(function (x) { return x === x.toUpperCase(); }).length >= names.length * 0.6;
  }
  function colLetter(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  function importDialog() {
    var data = null, map = {}, hr = -1, opts = { mode: 'both', publish: true, removeSamples: false, fixCase: false };
    var samples = state.products.filter(function (p) { return p.is_sample; }).length;
    var body = h('div', { class: 'stack imp' });
    var m = modal({ title: 'Importar produtos de uma planilha', body: body, wide: true, sticky: true, focus: false });
    stepFile();

    function foot() { return h('div', { class: 'imp-foot' }, Array.prototype.slice.call(arguments)); }
    function stepFile(msg) {
      body.innerHTML = '';
      var input = h('input', { type: 'file', accept: '.csv,.txt,.xlsx,.xls,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel', hidden: true });
      var drop = h('label', { class: 'imp-drop' }, h('span', { html: ico('upload', 30) }), h('strong', { text: 'Escolher a planilha' }), h('small', { class: 'muted', text: 'Arquivo Excel (.xlsx) ou CSV' }), input);
      body.appendChild(h('div', { class: 'note', html: ico('info', 18) + '<div><strong>Como fazer:</strong> no sistema que o mercado usa (o programa do caixa ou do estoque), procure a opção <em>Exportar produtos</em>, <em>Relatório de produtos</em> ou <em>Lista de preços</em> e salve em Excel ou CSV. Depois escolha o arquivo aqui. Nada muda no site antes de você conferir e confirmar.</div>' }));
      if (msg) body.appendChild(h('div', { class: 'note warn', html: ico('circle-exclamation-point', 18) + '<div>' + esc(msg) + '</div>' }));
      body.appendChild(drop);
      ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
      drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
      drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
      input.addEventListener('change', function () { if (input.files[0]) load(input.files[0]); });
      body.appendChild(foot(h('button', { type: 'button', class: 'btn', text: 'Cancelar', onclick: m.close })));
    }
    function load(file) {
      body.innerHTML = '';
      body.appendChild(h('p', { class: 'muted', text: 'Lendo ' + file.name + '…' }));
      window.MGPlanilha.read(file).then(function (r) {
        hr = headerRowIndex(r.rows);
        var width = r.rows.reduce(function (n, row) { return Math.max(n, row.length); }, 0);
        var headers = [];
        for (var i = 0; i < width; i++) headers.push(hr >= 0 && r.rows[hr][i] !== '' && r.rows[hr][i] != null ? String(r.rows[hr][i]) : 'Coluna ' + colLetter(i));
        data = { name: file.name, headers: headers, rows: r.rows.slice(hr + 1) };
        map = guessColumns(hr >= 0 ? headers : []);
        opts.fixCase = map.name != null && mostlyUpper(data.rows.slice(0, 200).map(function (row) { return String(row[map.name] == null ? '' : row[map.name]); }));
        stepMap();
      }).catch(function (e) { stepFile(e.message || 'Não consegui ler esse arquivo.'); });
    }
    function mappedRows() {
      return data.rows.map(function (row, i) {
        var o = { line: hr + 2 + i };
        IMPORT_FIELDS.forEach(function (f) { if (map[f[0]] != null) o[f[0]] = row[map[f[0]]] == null ? '' : row[map[f[0]]]; });
        if (opts.fixCase) ['name', 'brand', 'category', 'subcategory'].forEach(function (k) { if (typeof o[k] === 'string' && o[k] === o[k].toUpperCase()) o[k] = niceName(o[k]); });
        return o;
      }).filter(function (o) { return Object.keys(o).some(function (k) { return k !== 'line' && o[k] !== ''; }); });
    }
    function fields() { return IMPORT_FIELDS.filter(function (f) { return map[f[0]] != null; }).map(function (f) { return f[0]; }); }
    function stepMap() {
      body.innerHTML = '';
      body.appendChild(h('p', { html: 'Arquivo <strong>' + esc(data.name) + '</strong> com <strong>' + data.rows.length + '</strong> linha(s). Confira qual coluna da planilha corresponde a cada informação (já tentei adivinhar):' }));
      var preview = h('div', { class: 'imp-prev' });
      var grid = h('div', { class: 'imp-map' }, IMPORT_FIELDS.map(function (f) {
        var sel = h('select', { class: 'inp' }, [h('option', { value: '', text: f[2] ? '— escolha a coluna —' : '— não importar —' })].concat(data.headers.map(function (hd, i) {
          var ex = data.rows.slice(0, 30).map(function (r) { return r[i]; }).filter(function (v) { return v !== '' && v != null; })[0];
          return h('option', { value: String(i), text: hd + (ex != null ? '  (ex.: ' + String(ex).slice(0, 30) + ')' : '') });
        })));
        sel.value = map[f[0]] != null ? String(map[f[0]]) : '';
        sel.addEventListener('change', function () { if (sel.value === '') delete map[f[0]]; else map[f[0]] = Number(sel.value); paintPreview(); });
        return field(f[1] + (f[2] ? ' *' : ''), sel);
      }));
      body.appendChild(grid);
      body.appendChild(h('h4', { class: 'imp-h', text: 'Prévia (primeiros produtos)' }));
      body.appendChild(preview);
      var radios = [['both', 'Atualizar os que já existem e adicionar os novos'], ['add', 'Só adicionar os novos (não mexer nos que já existem)'], ['update', 'Só atualizar os que já existem (preço, estoque…)']].map(function (o) {
        var r = h('input', { type: 'radio', name: 'imp-mode', value: o[0], checked: opts.mode === o[0], onchange: function () { opts.mode = o[0]; } });
        return h('label', { class: 'imp-opt' }, r, h('span', { text: o[1] }));
      });
      body.appendChild(h('h4', { class: 'imp-h', text: 'O que fazer' }));
      body.appendChild(h('div', { class: 'stack tight' }, radios,
        h('small', { class: 'muted', text: 'Um produto é considerado "o mesmo" quando o nome é igual (sem diferenciar maiúsculas e acentos).' }),
        h('label', { class: 'imp-opt' }, h('input', { type: 'checkbox', class: 'cb', checked: opts.fixCase, onchange: function (e) { opts.fixCase = e.target.checked; paintPreview(); } }), h('span', { text: 'Trocar nomes TODOS EM MAIÚSCULAS por "Primeira Letra Maiúscula" (ex.: ARROZ 5KG → Arroz 5kg)' })),
        h('label', { class: 'imp-opt' }, h('input', { type: 'checkbox', class: 'cb', checked: opts.publish, onchange: function (e) { opts.publish = e.target.checked; } }), h('span', { text: 'Mostrar os produtos novos no site imediatamente' })),
        samples ? h('label', { class: 'imp-opt' }, h('input', { type: 'checkbox', class: 'cb', checked: opts.removeSamples, onchange: function (e) { opts.removeSamples = e.target.checked; } }), h('span', { text: 'Apagar os ' + samples + ' produtos de exemplo que vieram com o site' })) : null));
      var check = h('button', { type: 'button', class: 'btn btn-primary', html: ico('check', 18) + 'Conferir antes de importar' });
      check.addEventListener('click', function () {
        if (map.name == null) return toast('Escolha a coluna com o nome do produto.', 'err');
        send(true, check);
      });
      body.appendChild(foot(h('button', { type: 'button', class: 'btn', text: 'Outro arquivo', onclick: function () { stepFile(); } }), h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn', text: 'Cancelar', onclick: m.close }), check));
      function paintPreview() {
        preview.innerHTML = '';
        var f = IMPORT_FIELDS.filter(function (x) { return map[x[0]] != null; });
        if (!f.length) { preview.appendChild(h('p', { class: 'muted', text: 'Escolha as colunas acima.' })); return; }
        var t = h('table', { class: 'imp-tbl' }, h('thead', {}, h('tr', {}, f.map(function (x) { return h('th', { text: x[1] }); }))),
          h('tbody', {}, mappedRows().slice(0, 6).map(function (r) { return h('tr', {}, f.map(function (x) { return h('td', { text: String(r[x[0]] == null ? '' : r[x[0]]).slice(0, 60) }); })); })));
        preview.appendChild(t);
      }
      paintPreview();
    }
    function payload(dry) { return { rows: mappedRows(), fields: fields(), mode: opts.mode, publish: opts.publish, removeSamples: opts.removeSamples, dryRun: dry }; }
    function send(dry, btn) {
      busy(btn, true);
      api('POST', '/api/admin/products/import', payload(dry)).then(function (r) {
        if (dry) stepConfirm(r); else stepDone(r);
      }).catch(fail).finally(function () { busy(btn, false); });
    }
    function summaryList(r, done) {
      var li = function (icon, txt) { return h('li', { html: ico(icon, 17) + '<span>' + txt + '</span>' }); };
      var v = done ? ['foram adicionados', 'foram atualizados', 'foram criadas'] : ['serão adicionados', 'serão atualizados', 'serão criadas'];
      return h('ul', { class: 'imp-sum' },
        li('plus', '<strong>' + r.added + '</strong> produto(s) novo(s) ' + v[0]),
        li('refresh-cw', '<strong>' + r.updated + '</strong> produto(s) que já existiam ' + v[1]),
        r.skipped ? li('eye-off', '<strong>' + r.skipped + '</strong> ignorado(s) pela opção escolhida') : null,
        r.newCategories.length ? li('folder', '<strong>' + r.newCategories.length + '</strong> categoria(s) nova(s) ' + v[2] + ': ' + esc(r.newCategories.slice(0, 12).join(', ')) + (r.newCategories.length > 12 ? '…' : '')) : null,
        opts.removeSamples ? li('trash', 'Os produtos de exemplo ' + (done ? 'foram apagados' : 'serão apagados')) : null,
        r.errorCount ? li('circle-exclamation-point', '<strong>' + r.errorCount + '</strong> linha(s) com problema ' + (done ? 'ficaram de fora' : 'vão ficar de fora') + ' (veja abaixo)') : null);
    }
    function errorBox(r) {
      if (!r.errorCount) return null;
      return h('details', { class: 'imp-err' }, h('summary', { text: 'Ver linhas com problema' }),
        h('ul', {}, r.errors.map(function (e) { return h('li', { text: 'Linha ' + e.line + (e.name ? ' (' + e.name + ')' : '') + ': ' + e.msg }); }),
          r.errorCount > r.errors.length ? h('li', { text: '…e mais ' + (r.errorCount - r.errors.length) + '.' }) : null));
    }
    function stepConfirm(r) {
      body.innerHTML = '';
      body.appendChild(h('p', { text: 'Conferi a planilha. Se você confirmar:' }));
      body.appendChild(summaryList(r, false));
      append(body, errorBox(r));
      if (!r.added && !r.updated) body.appendChild(h('div', { class: 'note warn', html: ico('info', 18) + '<div>Nenhum produto para importar. Volte e confira as colunas.</div>' }));
      var go = h('button', { type: 'button', class: 'btn btn-primary', html: ico('upload', 18) + 'Importar agora', disabled: !r.added && !r.updated });
      go.addEventListener('click', function () { send(false, go); });
      body.appendChild(foot(h('button', { type: 'button', class: 'btn', html: ico('arrow-left', 18) + 'Voltar', onclick: stepMap }), h('span', { class: 'grow' }), go));
    }
    function stepDone(r) {
      body.innerHTML = '';
      body.appendChild(h('div', { class: 'note', html: ico('circle-check', 18) + '<div><strong>Pronto!</strong> Os produtos já estão no painel' + (opts.publish ? ' e no site' : ' (ocultos; publique quando quiser)') + '. As fotos você coloca depois, editando cada produto.</div>' }));
      body.appendChild(summaryList(r, true));
      append(body, errorBox(r));
      body.appendChild(foot(h('span', { class: 'grow' }), h('button', { type: 'button', class: 'btn btn-primary', text: 'Fechar', onclick: m.close })));
      Promise.all([loadProducts(), loadCats()]).then(function () {
        if (PAGES.produtos.repaint && location.hash.indexOf('produtos') > -1) PAGES.produtos.repaint();
        previewReload();
      }).catch(fail);
    }
  }

  // ---------------- Produtos ----------------
  var prodUI = { q: '', cat: '', f: '', shown: 60, sel: {} };
  PAGES.produtos = function () {
    var c = shell.content;
    var qs = new URLSearchParams((location.hash.split('?')[1] || ''));
    if (qs.get('f')) prodUI.f = { destaque: 'featured', ocultos: 'hidden', semfoto: 'nophoto' }[qs.get('f')] || '';
    var addBtn = h('button', { type: 'button', class: 'btn btn-primary', html: ico('plus', 18) + 'Novo produto', onclick: function () { productForm(null); } });
    var impBtn = h('button', { type: 'button', class: 'btn', html: ico('upload', 18) + 'Importar planilha', onclick: importDialog });
    c.appendChild(pageHead('Produtos', 'Cadastre, edite, duplique, oculte e exclua produtos. Alterações em produtos vão para o site na hora.', [impBtn, addBtn]));
    var search = h('input', { class: 'inp', type: 'search', placeholder: 'Buscar por nome, marca ou categoria…', value: prodUI.q });
    var catSel = h('select', { class: 'inp' });
    var fSel = h('select', { class: 'inp' }, [['', 'Todos'], ['published', 'Publicados'], ['hidden', 'Ocultos'], ['sale', 'Em oferta'], ['featured', 'Em destaque'], ['unavailable', 'Indisponíveis'], ['nophoto', 'Sem foto'], ['sample', 'Exemplos']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
    fSel.value = prodUI.f;
    var tools = h('div', { class: 'toolbar' }, h('div', { class: 'search-inp' }, h('span', { html: ico('search', 18) }), search), catSel, fSel);
    var bulk = h('div', { class: 'bulkbar', hidden: true });
    var listEl = h('div', { class: 'plist' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(tools); c.appendChild(bulk); c.appendChild(listEl);

    function fillCats() {
      catSel.innerHTML = '';
      catSel.appendChild(h('option', { value: '', text: 'Todas as categorias' }));
      catSel.appendChild(h('option', { value: 'none', text: 'Sem categoria' }));
      state.categories.forEach(function (cat) {
        catSel.appendChild(h('option', { value: 'c' + cat.id, text: cat.name }));
        cat.children.forEach(function (s) { catSel.appendChild(h('option', { value: 's' + s.id, text: '   › ' + s.name })); });
      });
      catSel.value = prodUI.cat;
    }
    function filtered() {
      var q = norm(prodUI.q).split(/\s+/).filter(Boolean);
      return state.products.filter(function (p) {
        if (prodUI.cat === 'none' && p.category_id) return false;
        if (prodUI.cat && prodUI.cat[0] === 'c' && p.category_id !== Number(prodUI.cat.slice(1))) return false;
        if (prodUI.cat && prodUI.cat[0] === 's' && p.subcategory_id !== Number(prodUI.cat.slice(1))) return false;
        switch (prodUI.f) {
          case 'published': if (!p.published) return false; break;
          case 'hidden': if (p.published) return false; break;
          case 'sale': if (!p.on_sale) return false; break;
          case 'featured': if (!p.featured) return false; break;
          case 'unavailable': if (p.available) return false; break;
          case 'nophoto': if (p.image) return false; break;
          case 'sample': if (!p.is_sample) return false; break;
        }
        if (!q.length) return true;
        var cat = state.catById[p.category_id], sub = state.catById[p.subcategory_id];
        var hay = norm([p.name, p.brand, p.unit, cat && cat.name, sub && sub.name].join(' '));
        return q.every(function (t) { return hay.indexOf(t) > -1; });
      });
    }
    function paint() {
      var list = filtered();
      listEl.innerHTML = '';
      var allSel = list.length && list.every(function (p) { return prodUI.sel[p.id]; });
      var headCb = h('input', { type: 'checkbox', class: 'cb', title: 'Selecionar todos', checked: !!allSel, onchange: function (e) { list.forEach(function (p) { if (e.target.checked) prodUI.sel[p.id] = 1; else delete prodUI.sel[p.id]; }); paint(); } });
      listEl.appendChild(h('div', { class: 'plist-head' }, headCb, h('span', { class: 'grow', text: list.length + ' produto' + (list.length === 1 ? '' : 's') }), h('span', { class: 'hide-m', text: 'Preço' }), h('span', { class: 'hide-m w-st', text: 'Publicado / Disponível' }), h('span', { class: 'w-act' })));
      if (!list.length) listEl.appendChild(h('div', { class: 'empty-card', html: ico('package', 30) + '<p>Nenhum produto encontrado.</p>' }));
      list.slice(0, prodUI.shown).forEach(function (p) { listEl.appendChild(productRow(p, paint)); });
      if (list.length > prodUI.shown) listEl.appendChild(h('button', { type: 'button', class: 'btn btn-block', text: 'Mostrar mais (' + (list.length - prodUI.shown) + ')', onclick: function () { prodUI.shown += 60; paint(); } }));
      paintBulk();
    }
    function paintBulk() {
      var ids = Object.keys(prodUI.sel).map(Number).filter(function (id) { return state.products.some(function (p) { return p.id === id; }); });
      bulk.hidden = !ids.length;
      bulk.innerHTML = '';
      if (!ids.length) return;
      var act = function (label, action, icon, cls) {
        return h('button', { type: 'button', class: 'btn btn-sm ' + (cls || ''), html: ico(icon, 15) + label, onclick: function (e) { bulkAction(action, ids, e.currentTarget); } });
      };
      bulk.appendChild(h('strong', { text: ids.length + ' selecionado' + (ids.length > 1 ? 's' : '') }));
      bulk.appendChild(h('div', { class: 'bulk-acts' }, act('Publicar', 'publish', 'eye'), act('Ocultar', 'hide', 'eye-off'), act('Disponível', 'available', 'circle-check'), act('Indisponível', 'unavailable', 'circle-x'),
        act('Destacar', 'feature', 'star'), act('Tirar destaque', 'unfeature', 'star'), act('Tirar da oferta', 'unsale', 'percent'), act('Mover', 'move', 'folder'), act('Excluir', 'delete', 'trash', 'btn-danger'),
        h('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: 'Limpar seleção', onclick: function () { prodUI.sel = {}; paint(); } })));
    }
    function bulkAction(action, ids, btn) {
      var go = function (extra) {
        busy(btn, true);
        api('POST', '/api/admin/products/bulk', Object.assign({ action: action, ids: ids }, extra || {})).then(function (d) {
          toast(d.changed + ' produto(s) atualizado(s).');
          if (action === 'delete') prodUI.sel = {};
          return Promise.all([loadProducts(), loadCats()]);
        }).then(function () { paint(); previewReload(); }).catch(fail).finally(function () { busy(btn, false); });
      };
      if (action === 'delete') return confirmDialog('Excluir produtos?', 'Os ' + ids.length + ' produtos selecionados serão excluídos definitivamente.', 'Excluir', true).then(function (ok) { if (ok) go(); });
      if (action === 'move') return categoryPicker('Mover produtos para…').then(function (catId) { if (catId) go({ categoryId: catId }); });
      go();
    }
    search.addEventListener('input', function () { prodUI.q = search.value; prodUI.shown = 60; paint(); });
    catSel.addEventListener('change', function () { prodUI.cat = catSel.value; prodUI.shown = 60; paint(); });
    fSel.addEventListener('change', function () { prodUI.f = fSel.value; prodUI.shown = 60; paint(); });
    PAGES.produtos.repaint = paint;
    return Promise.all([loadCats(), loadProducts()]).then(function () {
      fillCats(); paint();
      if (qs.get('novo')) productForm(null);
      if (qs.get('editar')) { var p = state.products.filter(function (x) { return x.id === Number(qs.get('editar')); })[0]; if (p) productForm(p); }
    });
  };
  function prodIcon(p) {
    var s = state.catById[p.subcategory_id], c = state.catById[p.category_id];
    var icon = (s && s.icon) || (c && c.icon);
    return icon ? catIconHtml(icon, 20) : ico('image', 18);
  }
  function catLabel(p) {
    var c = state.catById[p.category_id], s = state.catById[p.subcategory_id];
    if (!c) return 'Sem categoria';
    return c.name + (s ? ' › ' + s.name : '');
  }
  function productRow(p, repaint) {
    var toggle = function (key, label) {
      var cb = h('input', { type: 'checkbox', class: 'sw-inp', checked: p[key] });
      cb.addEventListener('change', function () {
        var body = {}; body[key] = cb.checked;
        api('PATCH', '/api/admin/products/' + p.id, body).then(function (d) {
          Object.assign(p, d.product); toast(label + (cb.checked ? ': sim' : ': não') + ' — ' + p.name); previewReload();
        }).catch(function (e) { cb.checked = !cb.checked; fail(e); });
      });
      return h('label', { class: 'sw-mini', title: label }, cb, h('span', { class: 'sw' }), h('small', { text: label }));
    };
    var cb = h('input', { type: 'checkbox', class: 'cb', checked: !!prodUI.sel[p.id], onchange: function (e) { if (e.target.checked) prodUI.sel[p.id] = 1; else delete prodUI.sel[p.id]; repaint(); } });
    var price = p.on_sale && p.promo_price_cents ? h('span', { class: 'price' }, h('s', { text: money(p.price_cents) }), h('strong', { class: 'promo', text: money(p.promo_price_cents) })) : h('span', { class: 'price' }, h('strong', { text: money(p.price_cents) }));
    var tags = [];
    if (p.on_sale) tags.push(h('span', { class: 'tag tag-orange', text: 'Oferta' }));
    if (p.featured) tags.push(h('span', { class: 'tag tag-blue', text: 'Destaque' }));
    if (!p.published) tags.push(h('span', { class: 'tag', text: 'Oculto' }));
    if (!p.available) tags.push(h('span', { class: 'tag', text: 'Indisponível' }));
    if (p.is_sample) tags.push(h('span', { class: 'tag tag-dashed', text: 'Exemplo' }));
    return h('div', { class: 'prow' + (p.published ? '' : ' is-hidden') },
      cb,
      h('button', { type: 'button', class: 'prow-main', onclick: function () { productForm(p); } },
        h('span', { class: 'thumb' }, p.image ? h('img', { src: p.image, alt: '', loading: 'lazy' }) : h('span', { class: 'thumb-ph', html: prodIcon(p) })),
        h('span', { class: 'prow-txt' }, h('strong', { text: p.name }), h('small', { text: [p.brand, p.unit].filter(Boolean).join(' · ') }), h('small', { class: 'muted', text: catLabel(p) }), tags.length ? h('span', { class: 'tags' }, tags) : null)),
      price,
      h('div', { class: 'w-st prow-sw' }, toggle('published', 'Publicado'), toggle('available', 'Disponível')),
      h('div', { class: 'w-act prow-act' },
        h('button', { type: 'button', class: 'icon-btn', title: 'Editar', html: ico('pencil', 17), onclick: function () { productForm(p); } }),
        h('button', { type: 'button', class: 'icon-btn', title: 'Duplicar', html: ico('copy', 17), onclick: function () {
          api('POST', '/api/admin/products/' + p.id + '/duplicate').then(function (d) { state.products.unshift(d.product); toast('Produto duplicado (fica oculto até você publicar).'); repaint(); productForm(d.product); }).catch(fail);
        } }),
        h('button', { type: 'button', class: 'icon-btn danger', title: 'Excluir', html: ico('trash', 17), onclick: function () {
          confirmDialog('Excluir produto?', '“' + p.name + '” será excluído definitivamente.', 'Excluir', true).then(function (ok) {
            if (!ok) return;
            api('DELETE', '/api/admin/products/' + p.id).then(function () { state.products = state.products.filter(function (x) { return x.id !== p.id; }); delete prodUI.sel[p.id]; toast('Produto excluído.'); repaint(); previewReload(); }).catch(fail);
          });
        } })));
  }
  function categoryOptions(includeEmpty) {
    var o = includeEmpty ? [['', 'Sem categoria']] : [];
    state.categories.forEach(function (c) { o.push([String(c.id), c.name]); });
    return o;
  }
  function categoryPicker(title) {
    return new Promise(function (resolve) {
      var v = null;
      var sel = h('select', { class: 'inp' }, h('option', { value: '', text: 'Escolha…' }));
      state.categories.forEach(function (c) {
        sel.appendChild(h('option', { value: c.id, text: c.name }));
        c.children.forEach(function (s) { sel.appendChild(h('option', { value: s.id, text: '   ' + c.name + ' › ' + s.name })); });
      });
      modal({ title: title, body: field('Categoria ou subcategoria de destino', sel), onClose: function () { resolve(v); },
        foot: [['Cancelar', '', function (c) { c(); }], ['Mover', 'btn-primary', function (c) { if (!sel.value) return toast('Escolha a categoria.', 'err'); v = Number(sel.value); c(); }]] });
    });
  }

  function productForm(p) {
    var isNew = !p;
    var d = p ? clone(p) : { name: '', brand: '', description: '', price_cents: null, promo_price_cents: null, unit: '', image: '', category_id: null, subcategory_id: null, available: true, featured: false, on_sale: false, published: true };
    var form = {
      name: d.name, brand: d.brand, description: d.description, unit: d.unit, image: d.image,
      price: centsToInput(d.price_cents), promo_price: centsToInput(d.promo_price_cents),
      category_id: d.category_id ? String(d.category_id) : '', subcategory_id: d.subcategory_id ? String(d.subcategory_id) : '',
      available: d.available, featured: d.featured, on_sale: d.on_sale, published: d.published,
    };
    var dirty = false;
    var B = objBinder(form, function () { dirty = true; });
    var subWrap = h('div');
    function paintSub() {
      subWrap.innerHTML = '';
      var cat = state.catById[Number(form.category_id)];
      var opts = [['', cat && cat.children.length ? 'Escolha a subcategoria…' : 'Sem subcategoria']];
      if (cat) cat.children.forEach(function (s) { opts.push([String(s.id), s.name]); });
      if (!opts.some(function (o) { return o[0] === form.subcategory_id; })) form.subcategory_id = '';
      subWrap.appendChild(fSelect(B, 'Subcategoria', 'subcategory_id', opts));
    }
    paintSub();
    var promoWrap = h('div', { hidden: !form.on_sale }, fText(B, 'Preço promocional (R$)', 'promo_price', { inputmode: 'decimal', placeholder: '0,00' }));
    var discountInfo = h('small', { class: 'fld-hint' });
    function paintDiscount() {
      var a = parseFloat(String(form.price).replace(/\./g, '').replace(',', '.')), b = parseFloat(String(form.promo_price).replace(/\./g, '').replace(',', '.'));
      discountInfo.textContent = form.on_sale && a > 0 && b > 0 && b < a ? 'Desconto de ' + Math.round((1 - b / a) * 100) + '%' : '';
    }
    var body = h('form', { class: 'pform', onsubmit: function (e) { e.preventDefault(); save(); } },
      h('div', { class: 'pform-grid' },
        h('div', { class: 'stack' },
          fImage(B, 'Foto do produto', 'image', { aspect: 'product', maxWidth: 1200, contain: true, hint: 'Envie do computador ou tire uma foto pelo celular. Você pode recortar antes de enviar.' }),
          h('div', { class: 'stack sw-stack' },
            fSwitch(B, 'Publicado no site', 'published', 'Desligue para esconder sem excluir.'),
            fSwitch(B, 'Disponível', 'available', 'Desligue quando estiver em falta.'),
            fSwitch(B, 'Destaque', 'featured', 'Aparece em “Mais procurados”.'),
            fSwitch(B, 'Em promoção', 'on_sale', 'Aparece em “Ofertas”.', function (on) { promoWrap.hidden = !on; paintDiscount(); }))),
        h('div', { class: 'stack' },
          fText(B, 'Nome do produto *', 'name', { max: 140, placeholder: 'Ex.: Arroz Branco Tipo 1' }),
          h('div', { class: 'grid2' }, fText(B, 'Marca', 'brand', { max: 80 }), fText(B, 'Peso ou volume', 'unit', { max: 40, placeholder: 'Ex.: 5 kg, 2 L, 500 g' })),
          h('div', { class: 'grid2' }, fSelect(B, 'Categoria', 'category_id', categoryOptions(true), null, function () { paintSub(); }), subWrap),
          h('div', { class: 'grid2' }, fText(B, 'Preço (R$)', 'price', { inputmode: 'decimal', placeholder: '0,00', hint: 'Deixe vazio para mostrar “Consulte”.' }), h('div', {}, promoWrap, discountInfo)),
          fText(B, 'Descrição', 'description', { rows: 5, max: 3000 }))));
    body.addEventListener('input', paintDiscount); paintDiscount();
    var m = modal({
      title: isNew ? 'Novo produto' : 'Editar produto', body: body, wide: true, cls: 'mdl-product', sticky: true,
      foot: [
        !isNew ? ['Excluir', 'btn-ghost-danger left', function (close) {
          confirmDialog('Excluir produto?', '“' + p.name + '” será excluído definitivamente.', 'Excluir', true).then(function (ok) {
            if (!ok) return;
            api('DELETE', '/api/admin/products/' + p.id).then(function () { state.products = state.products.filter(function (x) { return x.id !== p.id; }); toast('Produto excluído.'); close(); after(); }).catch(fail);
          });
        }, 'trash'] : null,
        ['Cancelar', '', function (close) {
          if (!dirty) return close();
          confirmDialog('Descartar alterações?', 'As alterações feitas neste produto serão perdidas.', 'Descartar', true).then(function (ok) { if (ok) close(); });
        }],
        ['Salvar produto', 'btn-primary', function (close, btn) { save(btn); }, 'check'],
      ].filter(Boolean),
    });
    function save(btn) {
      var payload = Object.assign({}, form, { category_id: form.category_id || null, subcategory_id: form.subcategory_id || null });
      busy(btn, true);
      api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/products' : '/api/admin/products/' + p.id, payload).then(function (res) {
        if (isNew) state.products.unshift(res.product);
        else state.products = state.products.map(function (x) { return x.id === res.product.id ? res.product : x; });
        toast(isNew ? 'Produto cadastrado!' : 'Produto salvo!');
        dirty = false; m.close(); after();
      }).catch(fail).finally(function () { busy(btn, false); });
    }
    function after() {
      previewReload();
      if (currentPage() === 'produtos' && PAGES.produtos.repaint) PAGES.produtos.repaint();
      else if (currentPage() === 'ofertas') route();
      if (/[?&](novo|editar)=/.test(location.hash)) history.replaceState(null, '', '#/' + currentPage());
    }
  }

  // ---------------- Ofertas ----------------
  PAGES.ofertas = function () {
    var c = shell.content;
    c.appendChild(pageHead('Ofertas', 'Produtos em promoção aparecem na vitrine “Ofertas” e na página de ofertas do site, com o preço antigo riscado e a % de desconto.',
      [h('button', { type: 'button', class: 'btn btn-primary', html: ico('plus', 18) + 'Adicionar produto à oferta', onclick: addOffer })]));
    var listEl = h('div', { class: 'stack' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(listEl);
    function paint() {
      listEl.innerHTML = '';
      var list = state.products.filter(function (p) { return p.on_sale; });
      if (!list.length) { listEl.appendChild(h('div', { class: 'empty-card', html: ico('badge-percent', 30) + '<p>Nenhum produto em oferta.</p>' })); return; }
      listEl.appendChild(h('div', { class: 'offer-list' }, list.map(function (p) {
        var inp = h('input', { class: 'inp inp-price', inputmode: 'decimal', value: centsToInput(p.promo_price_cents) });
        var pct = h('span', { class: 'tag tag-orange' });
        function upd() { var v = parseFloat(inp.value.replace(/\./g, '').replace(',', '.')); pct.textContent = p.price_cents && v > 0 && v * 100 < p.price_cents ? '-' + Math.round((1 - v * 100 / p.price_cents) * 100) + '%' : '—'; }
        inp.addEventListener('input', upd); upd();
        return h('div', { class: 'offer' },
          h('span', { class: 'thumb' }, p.image ? h('img', { src: p.image, alt: '' }) : h('span', { html: ico('image', 18) })),
          h('div', { class: 'grow' }, h('strong', { text: p.name }), h('small', { class: 'muted', text: [p.brand, p.unit].filter(Boolean).join(' · ') + ' · De ' + money(p.price_cents) })),
          h('label', { class: 'offer-price' }, h('small', { text: 'Por (R$)' }), inp), pct,
          h('button', { type: 'button', class: 'btn btn-sm btn-primary', html: ico('check', 15) + 'Salvar', onclick: function (e) {
            var btn = e.currentTarget; busy(btn, true);
            api('PATCH', '/api/admin/products/' + p.id, { promo_price: inp.value, on_sale: true }).then(function (d) { Object.assign(p, d.product); toast('Preço da oferta salvo.'); previewReload(); }).catch(fail).finally(function () { busy(btn, false); });
          } }),
          h('button', { type: 'button', class: 'btn btn-sm', html: ico('x', 15) + 'Encerrar', onclick: function () {
            api('PATCH', '/api/admin/products/' + p.id, { on_sale: false }).then(function (d) { Object.assign(p, d.product); toast('Oferta encerrada.'); paint(); previewReload(); }).catch(fail);
          } }));
      })));
    }
    function addOffer() {
      var q = h('input', { class: 'inp', type: 'search', placeholder: 'Buscar produto…' });
      var res = h('div', { class: 'pick-list' });
      var m;
      function paintRes() {
        res.innerHTML = '';
        var t = norm(q.value);
        state.products.filter(function (p) { return !p.on_sale && (!t || norm(p.name + ' ' + p.brand).indexOf(t) > -1); }).slice(0, 30).forEach(function (p) {
          res.appendChild(h('button', { type: 'button', class: 'pick-item', onclick: function () { m.close(); setPromo(p); } },
            h('span', { class: 'thumb' }, p.image ? h('img', { src: p.image, alt: '' }) : h('span', { html: ico('image', 16) })),
            h('span', { class: 'grow' }, h('strong', { text: p.name }), h('small', { class: 'muted', text: [p.brand, p.unit].filter(Boolean).join(' · ') })), h('span', { text: money(p.price_cents) })));
        });
      }
      q.addEventListener('input', paintRes);
      m = modal({ title: 'Adicionar produto à oferta', body: h('div', { class: 'stack' }, q, res), wide: true });
      paintRes();
    }
    function setPromo(p) {
      var inp = h('input', { class: 'inp', inputmode: 'decimal', placeholder: '0,00' });
      modal({ title: 'Preço promocional', body: h('div', { class: 'stack' }, h('p', { html: '<strong>' + esc(p.name) + '</strong><br><span class="muted">Preço normal: ' + money(p.price_cents) + '</span>' }), field('Preço da oferta (R$)', inp)),
        foot: [['Cancelar', '', function (c2) { c2(); }], ['Colocar em oferta', 'btn-primary', function (c2, btn) {
          busy(btn, true);
          api('PATCH', '/api/admin/products/' + p.id, { promo_price: inp.value, on_sale: true }).then(function (d) { Object.assign(p, d.product); toast('Produto em oferta!'); c2(); paint(); previewReload(); }).catch(fail).finally(function () { busy(btn, false); });
        }]] });
    }
    return loadProducts().then(paint);
  };

  // ---------------- Categorias / Subcategorias ----------------
  PAGES.categorias = function () {
    var c = shell.content;
    c.appendChild(pageHead('Categorias', 'Categorias principais (departamentos). Arraste pelo ' + ico('grip-vertical', 14) + ' para mudar a ordem no site.',
      [h('button', { type: 'button', class: 'btn btn-primary', html: ico('plus', 18) + 'Nova categoria', onclick: function () { categoryForm(null, null, refresh); } })]));
    var listEl = h('div', { class: 'cat-list' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(listEl);
    function refresh() { return loadCats().then(paint).then(previewReload); }
    function paint() {
      listEl.innerHTML = '';
      state.categories.forEach(function (cat) { listEl.appendChild(catRow(cat, refresh, true)); });
      if (!state.categories.length) listEl.appendChild(h('div', { class: 'empty-card', text: 'Nenhuma categoria.' }));
      sortable(listEl, function () {
        var ids = $$('.cat-row', listEl).map(function (r) { return Number(r.getAttribute('data-id')); });
        api('POST', '/api/admin/categories/reorder', { ids: ids }).then(function () { toast('Ordem salva.'); return refresh(); }).catch(fail);
      });
    }
    return loadCats().then(paint);
  };
  var subUI = { parent: null };
  PAGES.subcategorias = function () {
    var c = shell.content;
    var sel = h('select', { class: 'inp' });
    var listEl = h('div', { class: 'cat-list' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(pageHead('Subcategorias', 'Escolha a categoria principal para ver e organizar as subcategorias dela.',
      [h('button', { type: 'button', class: 'btn btn-primary', html: ico('plus', 18) + 'Nova subcategoria', onclick: function () { categoryForm(null, subUI.parent, refresh); } })]));
    c.appendChild(h('div', { class: 'toolbar' }, field('Categoria principal', sel)));
    c.appendChild(listEl);
    function refresh() { return loadCats().then(paint).then(previewReload); }
    function paint() {
      sel.innerHTML = '';
      state.categories.forEach(function (cat) { sel.appendChild(h('option', { value: cat.id, text: cat.name + ' (' + cat.children.length + ')' })); });
      if (!state.catById[subUI.parent] && state.categories[0]) subUI.parent = state.categories[0].id;
      sel.value = subUI.parent;
      var parent = state.catById[subUI.parent];
      listEl.innerHTML = '';
      if (!parent) return;
      if (!parent.children.length) listEl.appendChild(h('div', { class: 'empty-card', html: ico('folder-tree', 30) + '<p>Esta categoria ainda não tem subcategorias.</p>' }));
      parent.children.forEach(function (s) { listEl.appendChild(catRow(s, refresh, false)); });
      sortable(listEl, function () {
        var ids = $$('.cat-row', listEl).map(function (r) { return Number(r.getAttribute('data-id')); });
        api('POST', '/api/admin/categories/reorder', { ids: ids }).then(function () { toast('Ordem salva.'); return refresh(); }).catch(fail);
      });
    }
    sel.addEventListener('change', function () { subUI.parent = Number(sel.value); paint(); });
    var qs = new URLSearchParams((location.hash.split('?')[1] || ''));
    if (qs.get('pai')) subUI.parent = Number(qs.get('pai'));
    return loadCats().then(paint);
  };
  function catIconHtml(icon, size) {
    if (!icon) return ico('folder', size);
    if (icon.indexOf('lucide:') === 0) return ico(icon.slice(7), size);
    return '<span class="emoji">' + esc(icon) + '</span>';
  }
  function catRow(cat, refresh, isMain) {
    var vis = h('input', { type: 'checkbox', class: 'sw-inp', checked: cat.visible });
    vis.addEventListener('change', function () {
      api('PUT', '/api/admin/categories/' + cat.id, Object.assign({}, cat, { visible: vis.checked })).then(function () { toast(vis.checked ? 'Categoria visível no site.' : 'Categoria oculta no site.'); refresh(); }).catch(function (e) { vis.checked = !vis.checked; fail(e); });
    });
    return h('div', { class: 'cat-row' + (cat.visible ? '' : ' is-hidden'), 'data-id': cat.id },
      h('span', { class: 'handle', html: ico('grip-vertical', 18) }),
      h('span', { class: 'cat-ico', style: 'background:' + (cat.color ? cat.color + '22' : '#eef2fa') }, cat.image ? h('img', { src: cat.image, alt: '' }) : h('span', { html: catIconHtml(cat.icon, 22) })),
      h('div', { class: 'grow' }, h('strong', { text: cat.name }),
        h('small', { class: 'muted', text: (isMain ? cat.children.length + ' subcategoria' + (cat.children.length === 1 ? '' : 's') + ' · ' : '') + cat.product_count + ' produto' + (cat.product_count === 1 ? '' : 's') })),
      h('label', { class: 'sw-mini', title: 'Visível no site' }, vis, h('span', { class: 'sw' }), h('small', { text: 'Visível' })),
      isMain ? h('a', { class: 'btn btn-sm hide-m', href: '#/subcategorias?pai=' + cat.id, html: ico('folder-tree', 15) + 'Subcategorias' }) : null,
      h('a', { class: 'icon-btn', title: 'Ver produtos', href: '#/produtos', html: ico('package', 17), onclick: function () { prodUI.cat = (isMain ? 'c' : 's') + cat.id; prodUI.q = ''; prodUI.f = ''; } }),
      h('button', { type: 'button', class: 'icon-btn', title: 'Editar', html: ico('pencil', 17), onclick: function () { categoryForm(cat, cat.parent_id, refresh); } }),
      h('button', { type: 'button', class: 'icon-btn danger', title: 'Excluir', html: ico('trash', 17), onclick: function () { deleteCategory(cat, refresh); } }));
  }
  function categoryForm(cat, parentId, refresh) {
    var isNew = !cat;
    var isSub = cat ? !!cat.parent_id : !!parentId;
    var form = { name: cat ? cat.name : '', icon: cat ? cat.icon : '', image: cat ? cat.image : '', color: cat ? (cat.color || '') : '', description: cat ? cat.description : '', visible: cat ? cat.visible : true, parent_id: cat ? (cat.parent_id ? String(cat.parent_id) : '') : (parentId ? String(parentId) : '') };
    var B = objBinder(form);
    var iconBtn = h('button', { type: 'button', class: 'icon-pick big' });
    function paintIcon() { iconBtn.innerHTML = '<span class="cat-ico">' + catIconHtml(form.icon, 24) + '</span><span>Trocar ícone</span>'; }
    paintIcon();
    iconBtn.addEventListener('click', function () { pickIcon({ emoji: true, allowEmpty: true }).then(function (v) { if (v !== null) { form.icon = v; paintIcon(); } }); });
    var parentOpts = [['', '— Nenhuma (é uma categoria principal) —']].concat(state.categories.filter(function (c) { return !cat || c.id !== cat.id; }).map(function (c) { return [String(c.id), c.name]; }));
    if (!form.color) form.color = '';
    var colorFld = fColor(objBinder(form), 'Cor da categoria', 'color');
    var body = h('div', { class: 'stack' },
      fText(B, 'Nome *', 'name', { max: 80 }),
      fSelect(B, isSub ? 'Fica dentro da categoria' : 'Categoria principal acima (para transformar em subcategoria)', 'parent_id', parentOpts, isSub ? 'Mude para mover esta subcategoria (e seus produtos) para outra categoria.' : null),
      field('Ícone', iconBtn),
      fImage(B, 'Imagem da categoria (opcional)', 'image', { aspect: 'wide', maxWidth: 1000, hint: 'Se tiver imagem, ela aparece no lugar do ícone nos cartões de departamento.' }),
      colorFld,
      fText(B, 'Descrição (opcional)', 'description', { rows: 2, max: 500 }),
      fSwitch(B, 'Visível no site', 'visible'));
    if (!form.color) { var t = $('.inp-hex', colorFld); t.value = ''; t.placeholder = 'Automática'; }
    modal({
      title: isNew ? (isSub ? 'Nova subcategoria' : 'Nova categoria') : 'Editar ' + (isSub ? 'subcategoria' : 'categoria'), body: body,
      foot: [['Cancelar', '', function (c) { c(); }], ['Salvar', 'btn-primary', function (close, btn) {
        busy(btn, true);
        var payload = Object.assign({}, form, { parent_id: form.parent_id ? Number(form.parent_id) : null });
        api(isNew ? 'POST' : 'PUT', isNew ? '/api/admin/categories' : '/api/admin/categories/' + cat.id, payload)
          .then(function () { toast('Salvo!'); close(); return refresh(); }).catch(fail).finally(function () { busy(btn, false); });
      }, 'check']],
    });
  }
  function deleteCategory(cat, refresh) {
    var isMain = !cat.parent_id;
    var opts = [['', isMain ? 'Deixar os produtos sem categoria' : 'Manter os produtos só na categoria principal']];
    state.categories.forEach(function (c) {
      if (c.id !== cat.id) opts.push([String(c.id), c.name]);
      c.children.forEach(function (s) { if (s.id !== cat.id && c.id !== cat.id) opts.push([String(s.id), '   ' + c.name + ' › ' + s.name]); });
    });
    var form = { moveTo: '' };
    var body = h('div', { class: 'stack' },
      h('p', { html: 'Excluir <strong>' + esc(cat.name) + '</strong>?' + (isMain && cat.children.length ? ' As <strong>' + cat.children.length + ' subcategorias</strong> dela também serão excluídas.' : '') }),
      cat.product_count ? fSelect(objBinder(form), 'O que fazer com os ' + cat.product_count + ' produtos?', 'moveTo', opts) : h('p', { class: 'muted', text: 'Não há produtos nesta categoria.' }));
    modal({ title: 'Excluir ' + (isMain ? 'categoria' : 'subcategoria'), body: body, focus: false,
      foot: [['Cancelar', '', function (c) { c(); }], ['Excluir', 'btn-danger', function (close, btn) {
        busy(btn, true);
        api('DELETE', '/api/admin/categories/' + cat.id + (form.moveTo ? '?moveTo=' + form.moveTo : '')).then(function () { toast('Excluída.'); close(); return Promise.all([refresh(), loadProducts()]); }).catch(fail).finally(function () { busy(btn, false); });
      }, 'trash']] });
  }

  // ---------------- Imagens ----------------
  PAGES.imagens = function () {
    var c = shell.content;
    var filter = 'all';
    var up = h('button', { type: 'button', class: 'btn btn-primary', html: ico('upload', 18) + 'Enviar imagens', onclick: function (e) {
      var btn = e.currentTarget;
      chooseFile(true).then(function (files) {
        if (!files.length) return;
        busy(btn, true);
        var chain = Promise.resolve(), n = 0;
        files.forEach(function (f) { chain = chain.then(function () { return window.MGCrop.resizeOnly(f, 1920).then(uploadBlob).then(function () { n++; }); }); });
        return chain.then(function () { toast(n + ' imagem(ns) enviada(s).'); return loadMedia(); }).then(paint);
      }).catch(fail).finally(function () { busy(btn, false); });
    } });
    c.appendChild(pageHead('Imagens', 'Todas as fotos enviadas ficam aqui. Você pode reutilizá-las em produtos, banners e seções. Formatos: JPG, PNG, WEBP (até 8 MB).', [up]));
    var seg = h('div', { class: 'seg' }, [['all', 'Todas'], ['used', 'Em uso'], ['unused', 'Sem uso']].map(function (o) {
      return h('button', { type: 'button', class: 'seg-btn' + (o[0] === 'all' ? ' on' : ''), text: o[1], onclick: function (e) { filter = o[0]; $$('.seg-btn', seg).forEach(function (x) { x.classList.remove('on'); }); e.currentTarget.classList.add('on'); paint(); } });
    }));
    var gridEl = h('div', { class: 'media-grid' }, h('p', { class: 'muted', text: 'Carregando…' }));
    c.appendChild(h('div', { class: 'toolbar' }, seg));
    c.appendChild(gridEl);
    function paint() {
      gridEl.innerHTML = '';
      var list = state.media.filter(function (m) { return filter === 'all' || (filter === 'used' ? m.usedIn.length : !m.usedIn.length); });
      if (!list.length) gridEl.appendChild(h('div', { class: 'empty-card', html: ico('image', 30) + '<p>Nenhuma imagem.</p>' }));
      list.forEach(function (m) {
        gridEl.appendChild(h('div', { class: 'media-item' },
          h('a', { href: m.url, target: '_blank', class: 'media-img' }, h('img', { src: m.url, alt: '', loading: 'lazy' })),
          h('div', { class: 'media-info' }, h('small', { class: 'ellipsis', text: m.original_name || m.filename }),
            h('small', { class: 'muted', text: (m.width ? m.width + '×' + m.height + ' · ' : '') + Math.round(m.size / 1024) + ' KB' }),
            m.usedIn.length ? h('small', { class: 'used', title: m.usedIn.join('\n'), text: 'Em uso: ' + m.usedIn.length + ' lugar(es)' }) : h('small', { class: 'muted', text: 'Sem uso' })),
          h('button', { type: 'button', class: 'icon-btn danger media-del', title: 'Excluir imagem', html: ico('trash', 16), onclick: function () {
            var msg = m.usedIn.length ? 'Esta imagem está em uso em: ' + m.usedIn.join(', ') + '. Ao excluir, ela será removida desses lugares.' : 'A imagem será excluída definitivamente.';
            confirmDialog('Excluir imagem?', msg, 'Excluir', true).then(function (ok) {
              if (!ok) return;
              api('DELETE', '/api/admin/media/' + m.id).then(function () {
                state.media = state.media.filter(function (x) { return x.id !== m.id; });
                return loadConfig();
              }).then(function () { toast('Imagem excluída.'); paint(); previewReload(); }).catch(fail);
            });
          } })));
      });
    }
    return loadMedia().then(paint);
  };

  // ---------------- Configurações ----------------
  PAGES.configuracoes = function () {
    var c = shell.content;
    c.appendChild(pageHead('Configurações', 'Sua conta de acesso, cópia de segurança e ferramentas.'));
    var acc = { name: state.admin.name, email: state.admin.email, current_password: '', new_password: '', confirm: '' };
    var B = objBinder(acc);
    if (state.admin.recovery) c.appendChild(h('div', { class: 'note warn', html: ico('circle-exclamation-point', 18) + '<span>Você entrou pelo link de recuperação. Defina a nova senha abaixo (a senha atual não é necessária agora).</span>' }));
    else if (state.admin.must_change_password) c.appendChild(h('div', { class: 'note warn', html: ico('circle-exclamation-point', 18) + '<span>Você está usando a senha inicial. Defina uma nova senha abaixo.</span>' }));
    c.appendChild(card('Minha conta', h('form', { class: 'stack', onsubmit: function (e) {
      e.preventDefault();
      if (acc.new_password && acc.new_password !== acc.confirm) return toast('A confirmação da nova senha não confere.', 'err');
      var btn = $('button[type=submit]', e.target); busy(btn, true);
      api('POST', '/api/auth/account', acc).then(function (d) { state.admin = Object.assign(state.admin, d.admin); toast('Conta atualizada.'); route(); }).catch(fail).finally(function () { busy(btn, false); });
    } },
      grid2(fText(B, 'Seu nome', 'name', { max: 80 }), fText(B, 'E-mail de acesso', 'email', { type: 'email', max: 200 })),
      grid2(fText(B, 'Nova senha (opcional)', 'new_password', { type: 'password', hint: 'Mínimo de 8 caracteres.' }), fText(B, 'Confirmar nova senha', 'confirm', { type: 'password' })),
      state.admin.recovery ? null : fText(B, 'Senha atual (obrigatória para salvar)', 'current_password', { type: 'password' }),
      h('div', {}, h('button', { type: 'submit', class: 'btn btn-primary', html: ico('check', 18) + 'Salvar conta' }))), { icon: 'lock' }));
    c.appendChild(card('Publicação', h('div', { class: 'stack' },
      h('p', { class: 'muted', text: 'Se você quiser jogar fora todas as alterações de aparência e textos que ainda não foram publicadas, volte o rascunho para a versão que está no ar.' }),
      h('div', {}, h('button', { type: 'button', class: 'btn', html: ico('rotate-ccw', 16) + 'Voltar para a versão publicada', onclick: function () {
        confirmDialog('Voltar para a versão publicada?', 'Todas as alterações de aparência e textos não publicadas serão descartadas.', 'Descartar rascunho', true).then(function (ok) {
          if (!ok) return;
          api('POST', '/api/admin/config/discard').then(function (d) { state.cfg = d.draft; state.savedJson = JSON.stringify(d.draft); state.status = d.status; toast('Rascunho descartado.'); paintSavebar(); postPreview(true); }).catch(fail);
        });
      } }))), { icon: 'send' }));
    c.appendChild(card('Produtos de exemplo', h('div', { class: 'stack' },
      h('p', { class: 'muted', text: 'O catálogo veio com produtos de exemplo (nomes e preços ilustrativos) para você ver como o site fica. Produtos de exemplo que você editar deixam de ser exemplo e não são removidos.' }),
      h('div', {}, h('button', { type: 'button', class: 'btn btn-danger', html: ico('trash', 16) + 'Remover produtos de exemplo', onclick: function (e) {
        var btn = e.currentTarget;
        confirmDialog('Remover produtos de exemplo?', 'Todos os produtos marcados como exemplo serão excluídos. As categorias continuam.', 'Remover', true).then(function (ok) {
          if (!ok) return;
          busy(btn, true);
          api('DELETE', '/api/admin/sample-products').then(function (d) { toast(d.removed + ' produtos de exemplo removidos.'); previewReload(); }).catch(fail).finally(function () { busy(btn, false); });
        });
      } }))), { icon: 'package' }));
    c.appendChild(card('Cópia de segurança', h('div', { class: 'stack' },
      h('p', { class: 'muted', text: 'Baixe um arquivo com todos os produtos, categorias e configurações do site. Guarde em local seguro.' }),
      h('div', {}, h('button', { type: 'button', class: 'btn', html: ico('download', 16) + 'Baixar cópia de segurança', onclick: function (e) {
        var btn = e.currentTarget; busy(btn, true);
        api('GET', '/api/admin/backup').then(function (d) {
          var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })), download: 'mercado-guarani-backup-' + new Date().toISOString().slice(0, 10) + '.json' });
          document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        }).catch(fail).finally(function () { busy(btn, false); });
      } }))), { icon: 'download' }));
  };

  // =====================================================================
  // Início
  // =====================================================================
  function start() {
    renderShell();
    $('#root').classList.add('ready');
    Promise.all([loadConfig(), loadCats()]).then(function () {
      if (!location.hash) history.replaceState(null, '', '#/visao-geral');
      route();
      if (state.admin.recovery) location.hash = '#/configuracoes';
      else if (state.admin.must_change_password && currentPage() === 'visao-geral') toast('Dica: troque a senha inicial em Configurações.');
    }).catch(fail);
  }
  window.MG_FONTS = ['Poppins', 'Inter', 'Montserrat', 'Nunito', 'Roboto', 'Open Sans', 'Lato', 'Raleway', 'Rubik', 'DM Sans', 'Outfit', 'Plus Jakarta Sans', 'Work Sans', 'Manrope', 'Quicksand', 'Barlow', 'Playfair Display', 'Merriweather', 'Lora', 'Oswald', 'Bebas Neue', 'Fredoka', 'Baloo 2'];
  api('GET', '/api/auth/me').then(function (d) {
    if (d.admin) { state.admin = d.admin; start(); } else renderLogin();
  }).catch(function () { renderLogin('Não foi possível conectar ao servidor.'); });
})();
