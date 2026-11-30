/* PC: o mouse desenha um traço amarelo "pipocado" sobre o banner: ponta grande no mouse, rastro que afina e some rápido */
(() => {
  const area = document.querySelector('#banner .rb-in');
  if (!area || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const VIDA = 650;      // quanto tempo o rastro dura (ms)
  const RAIO = 23;       // grossura do rastro perto do mouse
  const PONTA = 50;      // tamanho da bola no mouse
  const PASSO = 4;       // distância entre os carimbos
  const CURVA = 14;      // distância mínima entre pontos do caminho
  const REDONDO = 14;    // quantos carimbos entram na suavização: maior = curva mais redonda
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.className = 'rb-risco'; c.setAttribute('aria-hidden', 'true'); area.append(c);

  // forma chapada, como vetor: todos os círculos entram num caminho só e são pintados de um amarelo único
  const COR = '#ffd600';
  const carimba = (x, y, r) => { if (r > .6) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.2832); } };
  const sorte = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };  // fixo por posição: não treme

  let tracos = [], atual = null, mouse = null, raf = 0;
  function ajusta() {
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(d, 0, 0, d, 0, 0);
  }
  const meio = (p, q) => ({x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, t: (p.t + q.t) / 2});

  // caminho arredondado (curvas entre os pontos médios), cortado em carimbos igualmente espaçados
  function amostras(ps) {
    const saida = [];
    let andado = 0, falta = 0, antes = ps[0];
    const segue = p => {
      const dx = p.x - antes.x, dy = p.y - antes.y, dist = Math.hypot(dx, dy);
      while (falta <= dist) {
        const k = dist ? falta / dist : 0;
        saida.push({x: antes.x + dx * k, y: antes.y + dy * k, t: antes.t + (p.t - antes.t) * k, n: Math.round(andado + falta) / PASSO});
        falta += PASSO;
      }
      falta -= dist; andado += dist; antes = p;
    };
    let ini = ps[0];
    for (let i = 1; i < ps.length; i++) {
      const ctrl = ps[i], fim = i === ps.length - 1 ? ctrl : meio(ctrl, ps[i + 1]);
      for (let s = 1; s <= 12; s++) {
        const u = s / 12, v = 1 - u;
        segue({x: v * v * ini.x + 2 * v * u * ctrl.x + u * u * fim.x,
               y: v * v * ini.y + 2 * v * u * ctrl.y + u * u * fim.y,
               t: v * v * ini.t + 2 * v * u * ctrl.t + u * u * fim.t});
      }
      ini = fim;
    }
    return arredonda(arredonda(saida));
  }
  // média com os vizinhos: abre as curvas. Perto das pontas a janela encolhe, então a ponta continua no mouse
  function arredonda(am) {
    const sx = [0], sy = [0];
    for (const p of am) { sx.push(sx[sx.length - 1] + p.x); sy.push(sy[sy.length - 1] + p.y); }
    return am.map((p, i) => {
      const j = Math.min(REDONDO, i, am.length - 1 - i), q = 2 * j + 1;
      return {t: p.t, n: p.n, x: (sx[i + j + 1] - sx[i - j]) / q, y: (sy[i + j + 1] - sy[i - j]) / q};
    });
  }

  function pinta() {
    raf = 0; ajusta();
    const agora = performance.now();
    g.clearRect(0, 0, c.clientWidth, c.clientHeight);
    g.fillStyle = COR; g.beginPath();
    tracos = tracos.filter(tr => {
      while (tr.pontos.length && agora - tr.pontos[0].t >= VIDA) tr.pontos.shift();
      return tr.pontos.length || tr === atual;
    });
    for (const tr of tracos) {
      const ps = tr.pontos.slice();
      if (tr === atual && mouse && agora - mouse.t < VIDA) ps.push(mouse);
      if (ps.length < 2) continue;
      const am = amostras(ps).map(p => {
        const forca = Math.max(0, 1 - (agora - p.t) / VIDA);
        return {x: p.x, y: p.y, n: Math.round(p.n), r: RAIO * Math.pow(forca, 1.35)};   // vai afinando até sumir
      });
      // miolo
      for (const p of am) carimba(p.x, p.y, p.r * .85);
      // pipoca estourando: caroços gordos na borda e uma nuvem de pipoquinhas soltas
      for (const {x, y, r, n} of am) {
        const joga = (semente, de, ate, menor, maior) => {
          const ang = sorte(n + semente) * 6.283, longe = r * (de + (ate - de) * sorte(n + semente + .37));
          carimba(x + Math.cos(ang) * longe, y + Math.sin(ang) * longe, r * (menor + (maior - menor) * Math.pow(sorte(n + semente + .71), 1.6)));
        };
        joga(1, .75, 1.35, .35, 1.05);                   // caroços gordos
        joga(2, 1.2, 1.9, .18, .5);                      // caroços médios saltando
        joga(3, 1.8, 3.1, .08, .3);                      // soltas perto
        if (n % 2 === 0) joga(4, 2.6, 4.2, .05, .18);    // soltas longe
      }
    }
    // ponta no mouse: bem maior que o rastro; encolhe quando o mouse para
    if (mouse) {
      const forca = Math.max(0, 1 - (agora - mouse.t) / VIDA), r = PONTA * Math.pow(forca, .8);
      const roda = (qtd, longe, tam, varia, semente) => {
        for (let i = 0; i < qtd; i++) {
          const ang = i / qtd * 6.283 + sorte(i + semente) * .5, d = r * (longe + .22 * sorte(i + semente + 31));
          carimba(mouse.x + Math.cos(ang) * d, mouse.y + Math.sin(ang) * d, r * (tam + varia * sorte(i + semente + 67)));
        }
      };
      carimba(mouse.x, mouse.y, r * .9);
      roda(13, .82, .26, .34, 20);     // gomos gigantes
      roda(21, 1.18, .12, .24, 140);   // gomos médios na borda
      roda(27, 1.55, .06, .17, 260);   // pipocas saltando
      roda(23, 2.05, .03, .11, 400);   // pipoquinhas longe
      if (!forca) mouse = null;
    }
    g.fill();
    if (mouse || tracos.some(tr => tr.pontos.length)) raf = requestAnimationFrame(pinta);
  }

  const solta = () => { atual = null; mouse = null; };
  area.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) { solta(); return; }   // arrastando para girar: não risca
    const r = c.getBoundingClientRect();
    const p = {x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now()};
    if (!atual) tracos.push(atual = {pontos: [p]});
    const ult = atual.pontos[atual.pontos.length - 1];
    if (!ult || Math.hypot(p.x - ult.x, p.y - ult.y) >= CURVA) atual.pontos.push(p);
    mouse = p;
    if (!raf) raf = requestAnimationFrame(pinta);
  });
  area.addEventListener('pointerleave', solta);
})();
