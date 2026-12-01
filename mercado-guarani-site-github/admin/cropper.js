/* Recorte de imagens no navegador (arrastar + zoom), com redimensionamento antes do envio. */
(function () {
  'use strict';

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Não foi possível abrir esta imagem. Use JPG, PNG ou WEBP.')); };
      img.src = url;
    });
  }

  // opts: { aspects: [[rotulo, proporcao(0 = original)]], maxWidth, keepPng, title }
  // Resolve com { blob, width, height, name } ou null se cancelado.
  function cropImage(file, opts) {
    opts = opts || {};
    var aspects = opts.aspects && opts.aspects.length ? opts.aspects : [['Quadrado', 1], ['Original', 0]];
    var maxW = opts.maxWidth || 1600;
    var isPng = /png|gif|webp/i.test(file.type) && opts.keepPng;
    return loadImage(file).then(function (res) {
      return new Promise(function (resolve) {
        var img = res.img, nw = img.naturalWidth, nh = img.naturalHeight;
        var aspect = aspects[0][1];
        var zoom = 1, x = 0, y = 0, W = 0, H = 0, scale = 1;
        var wrap = document.createElement('div');
        wrap.className = 'mdl open';
        wrap.innerHTML =
          '<div class="mdl-bg"></div><div class="mdl-box crop-box" role="dialog" aria-modal="true" aria-label="Ajustar imagem">' +
          '<div class="mdl-head"><h3>' + (opts.title || 'Ajustar imagem') + '</h3></div>' +
          '<div class="crop-tabs">' + aspects.map(function (a, i) { return '<button type="button" class="chip-btn' + (i ? '' : ' on') + '" data-i="' + i + '">' + a[0] + '</button>'; }).join('') + '</div>' +
          '<div class="crop-stage"><div class="crop-view"><img alt="" draggable="false"></div></div>' +
          '<div class="crop-zoom">' + window.mgIcon('zoom-out', 18) + '<input type="range" min="1" max="4" step="0.01" value="1" aria-label="Zoom">' + window.mgIcon('zoom-in', 18) + '</div>' +
          '<p class="crop-help">Arraste a imagem para posicionar e use o controle para aproximar.</p>' +
          '<div class="mdl-foot"><button type="button" class="btn" data-act="cancel">Cancelar</button><button type="button" class="btn btn-primary" data-act="ok">' + window.mgIcon('check', 18) + 'Usar imagem</button></div></div>';
        document.getElementById('modals').appendChild(wrap);
        var stage = wrap.querySelector('.crop-stage'), view = wrap.querySelector('.crop-view'), im = view.querySelector('img');
        var range = wrap.querySelector('input[type=range]'), zoomRow = wrap.querySelector('.crop-zoom'), help = wrap.querySelector('.crop-help');
        im.src = res.url;

        function layout() {
          var sw = stage.clientWidth, sh = Math.min(window.innerHeight * 0.52, 460);
          var a = aspect || nw / nh;
          W = sw; H = W / a;
          if (H > sh) { H = sh; W = H * a; }
          view.style.width = W + 'px'; view.style.height = H + 'px';
          var free = !aspect;
          zoomRow.style.visibility = free ? 'hidden' : 'visible';
          help.textContent = free ? 'A imagem será usada inteira, sem corte.' : 'Arraste a imagem para posicionar e use o controle para aproximar.';
          if (free) { zoom = 1; range.value = 1; }
          apply(true);
        }
        function apply(center) {
          var base = Math.max(W / nw, H / nh);
          scale = base * zoom;
          var dw = nw * scale, dh = nh * scale;
          if (center) { x = (W - dw) / 2; y = (H - dh) / 2; }
          x = Math.min(0, Math.max(W - dw, x));
          y = Math.min(0, Math.max(H - dh, y));
          im.style.width = dw + 'px'; im.style.height = dh + 'px';
          im.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        }
        range.addEventListener('input', function () {
          var cx = W / 2, cy = H / 2, old = scale;
          zoom = Number(range.value);
          var base = Math.max(W / nw, H / nh), ns = base * zoom;
          x = cx - (cx - x) * ns / old; y = cy - (cy - y) * ns / old;
          apply(false);
        });
        var drag = null;
        view.addEventListener('pointerdown', function (e) { if (!aspect) return; drag = { px: e.clientX, py: e.clientY, x: x, y: y }; view.setPointerCapture(e.pointerId); });
        view.addEventListener('pointermove', function (e) { if (!drag) return; x = drag.x + e.clientX - drag.px; y = drag.y + e.clientY - drag.py; apply(false); });
        view.addEventListener('pointerup', function () { drag = null; });
        view.addEventListener('wheel', function (e) {
          if (!aspect) return; e.preventDefault();
          range.value = Math.min(4, Math.max(1, zoom - e.deltaY * 0.002)); range.dispatchEvent(new Event('input'));
        }, { passive: false });
        wrap.querySelectorAll('.crop-tabs button').forEach(function (b) {
          b.addEventListener('click', function () {
            wrap.querySelectorAll('.crop-tabs button').forEach(function (o) { o.classList.remove('on'); });
            b.classList.add('on'); aspect = aspects[Number(b.getAttribute('data-i'))][1]; zoom = 1; range.value = 1; layout();
          });
        });
        function close(val) { URL.revokeObjectURL(res.url); wrap.remove(); window.removeEventListener('resize', layout); resolve(val); }
        window.addEventListener('resize', layout);
        wrap.querySelector('[data-act=cancel]').addEventListener('click', function () { close(null); });
        wrap.querySelector('.mdl-bg').addEventListener('click', function () { close(null); });
        wrap.querySelector('[data-act=ok]').addEventListener('click', function () {
          var sx, sy, sw, sh;
          if (aspect) { sx = -x / scale; sy = -y / scale; sw = W / scale; sh = H / scale; } else { sx = 0; sy = 0; sw = nw; sh = nh; }
          var outW = Math.round(Math.min(maxW, sw)), outH = Math.round(outW * sh / sw);
          var c = document.createElement('canvas'); c.width = outW; c.height = outH;
          var ctx = c.getContext('2d');
          if (!isPng) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH); }
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          var type = isPng ? 'image/png' : 'image/jpeg';
          c.toBlob(function (blob) {
            var base = (file.name || 'imagem').replace(/\.[^.]+$/, '');
            close({ blob: blob, width: outW, height: outH, name: base + (isPng ? '.png' : '.jpg') });
          }, type, 0.86);
        });
        requestAnimationFrame(layout);
      });
    });
  }

  // Redimensiona sem corte (usado no envio em lote da galeria)
  function resizeOnly(file, maxW) {
    return loadImage(file).then(function (res) {
      var img = res.img, nw = img.naturalWidth, nh = img.naturalHeight;
      var outW = Math.min(maxW || 1800, nw), outH = Math.round(outW * nh / nw);
      var png = /png|gif|webp/i.test(file.type);
      var c = document.createElement('canvas'); c.width = outW; c.height = outH;
      var ctx = c.getContext('2d');
      if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, outW, outH); }
      ctx.drawImage(img, 0, 0, outW, outH);
      URL.revokeObjectURL(res.url);
      return new Promise(function (r) {
        c.toBlob(function (blob) { r({ blob: blob, width: outW, height: outH, name: (file.name || 'imagem').replace(/\.[^.]+$/, '') + (png ? '.png' : '.jpg') }); }, png ? 'image/png' : 'image/jpeg', 0.86);
      });
    });
  }

  window.MGCrop = { cropImage: cropImage, resizeOnly: resizeOnly };
})();
