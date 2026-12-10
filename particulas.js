/* Banner #banner em partículas (efeito nº 1 do reel: "essa foto é feita de
   mais de 90 mil pontos"). A foto do banner é decomposta em pontinhos de 2px
   com a cor de cada pixel; em repouso os pontos ficam parados formando a
   foto. Quando o cursor (mouse ou toque) passa por cima, os pontos próximos
   são empurrados radialmente para longe dele, abrindo um buraco preto e
   arredondado que acompanha o cursor. Quando o cursor sai, os pontos voltam
   devagar e a foto se recompõe (no vídeo não se vê a volta; aqui ela existe
   para o banner não ficar furado para sempre).
   O <img> original continua no HTML por baixo do canvas: se este script
   falhar, se a foto não carregar ou se o usuário preferir movimento reduzido,
   o canvas fica escondido e a foto aparece normal. */
(() => {
  var card = document.getElementById('rbCard');
  var cv = document.getElementById('rbParticulas');
  if (!card || !cv) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // foto estática
  var face = card.querySelector('.rb-face.front');
  var img = face ? face.querySelector('img') : null;
  if (!face || !img) return;
  var ctx = cv.getContext('2d');
  if (!ctx) return;

  var MAX_PONTOS = 90000; // teto: ~90 mil pontos, como no vídeo
  var TAM = 2;            // pontinho de 2px (1-2px no vídeo)
  var RAIO = 120;         // raio de empurrão do cursor, em px da tela
  var FORCA = 0.55;       // quanto do raio o ponto é empurrado, no máximo
  var MOLA = 0.045;       // força com que o ponto volta para o lugar
  var AMORTECE = 0.88;    // freio da mola (sem ele os pontos balançam demais)

  var grupos = [];        // pontos agrupados por cor (1 fillStyle por cor)
  var raf = 0, pointer = null, visivel = false, pronto = false;

  /* retângulo da foto como ela aparece na tela (mesma conta do object-fit do <img>) */
  function fotoRect() {
    var r = cv.getBoundingClientRect();
    var iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih || r.width < 10 || r.height < 10) return null;
    var fit = 'contain';
    try { fit = getComputedStyle(img).objectFit || 'contain'; } catch (e) {}
    var s = fit === 'cover'
      ? Math.max(r.width / iw, r.height / ih)
      : Math.min(r.width / iw, r.height / ih);
    var dw = iw * s, dh = ih * s;
    return { x: (r.width - dw) / 2, y: (r.height - dh) / 2, w: dw, h: dh, cw: r.width, ch: r.height };
  }

  function build() {
    if (!img.complete || !img.naturalWidth) return false;
    var f = fotoRect();
    if (!f) return false;
    /* passo de amostragem: cobre a área da foto com no máximo MAX_PONTOS */
    var passo = Math.max(2, Math.ceil(Math.sqrt(f.w * f.h / MAX_PONTOS)));
    var gw = Math.max(1, Math.floor(f.w / passo)), gh = Math.max(1, Math.floor(f.h / passo));
    var off = document.createElement('canvas');
    off.width = gw; off.height = gh;
    var og = off.getContext('2d', { willReadFrequently: true });
    if (!og) return false;
    og.drawImage(img, 0, 0, gw, gh);
    var data;
    try { data = og.getImageData(0, 0, gw, gh).data; } catch (e) { return false; } // foto de outra origem: sem partículas
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(f.cw * dpr);
    cv.height = Math.round(f.ch * dpr);
    var mapa = new Map();
    for (var gy = 0; gy < gh; gy++) {
      for (var gx = 0; gx < gw; gx++) {
        var i = (gy * gw + gx) * 4, a = data[i + 3];
        if (a < 40) continue; // pixel transparente: sem ponto
        var cor = 'rgb(' + data[i] + ',' + data[i + 1] + ',' + data[i + 2] + ')';
        var g = mapa.get(cor);
        if (!g) { g = { c: cor, ps: [] }; mapa.set(cor, g); }
        var hx = f.x + (gx + 0.5) * passo, hy = f.y + (gy + 0.5) * passo;
        g.ps.push({ hx: hx, hy: hy, x: hx, y: hy, vx: 0, vy: 0 });
      }
    }
    grupos = Array.from(mapa.values());
    if (!grupos.length) return false;
    cv.hidden = false;
    pronto = true;
    desenha(false);
    return true;
  }

  function desenha(animar) {
    var w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h); // fundo preto: é ele que aparece no buraco
    var mexendo = false;
    var px = pointer ? pointer.x : null, py = pointer ? pointer.y : null;
    for (var gi = 0; gi < grupos.length; gi++) {
      var g = grupos[gi];
      ctx.fillStyle = g.c;
      for (var pi = 0; pi < g.ps.length; pi++) {
        var p = g.ps[pi];
        if (px !== null) {
          var dx = p.x - px, dy = p.y - py, d2 = dx * dx + dy * dy;
          if (d2 < RAIO * RAIO && d2 > 0.01) { // empurra para longe do cursor
            var d = Math.sqrt(d2);
            var f = (1 - d / RAIO) * FORCA * RAIO / d * 0.12;
            p.vx += dx * f; p.vy += dy * f;
          }
        }
        p.vx += (p.hx - p.x) * MOLA; // mola: volta para o lugar
        p.vy += (p.hy - p.y) * MOLA;
        p.vx *= AMORTECE; p.vy *= AMORTECE;
        p.x += p.vx; p.y += p.vy;
        if (Math.abs(p.vx) > 0.05 || Math.abs(p.vy) > 0.05 ||
            Math.abs(p.x - p.hx) > 0.3 || Math.abs(p.y - p.hy) > 0.3) mexendo = true;
        ctx.fillRect(p.x - TAM / 2, p.y - TAM / 2, TAM, TAM);
      }
    }
    if (animar && (mexendo || pointer)) {
      raf = requestAnimationFrame(function () { desenha(true); });
    } else {
      raf = 0;
    }
  }

  function chuta() {
    if (!pronto || raf) return;
    raf = requestAnimationFrame(function () { desenha(true); });
  }

  function pos(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  face.addEventListener('pointermove', function (e) {
    if (!pronto) return;
    pointer = pos(e);
    chuta();
  });
  face.addEventListener('pointerleave', function () { pointer = null; chuta(); });
  face.addEventListener('pointercancel', function () { pointer = null; chuta(); });

  /* só monta as partículas quando o banner aparece na tela */
  new IntersectionObserver(function (es) {
    visivel = es[0].isIntersecting;
    if (visivel && !pronto) build();
  }, { threshold: 0 }).observe(card);

  /* troca de foto (PC <-> celular) ou de tamanho: reamostra */
  var rt = 0;
  addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (visivel && pronto) build(); }, 250);
  });

  if (img.complete) { /* foto já carregada: tenta montar quando visível */ }
  else img.addEventListener('load', function () { if (visivel) build(); }, { once: true });
  img.addEventListener('error', function () { cv.hidden = true; }, { once: true });
})();
