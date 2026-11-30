/* PC: o mouse desenha um traço amarelo "pipocado" sobre o banner: ponta grande no mouse, rastro que afina e some rápido */
(() => {
  const area = document.querySelector('#banner .rb-in');
  if (!area || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const VIDA = 650;      // quanto tempo o rastro dura (ms)
  const RAIO = 23;       // grossura do rastro perto do mouse
  const PONTA = 44;      // tamanho da bola no mouse
  const PASSO = 4;       // distância entre os carimbos
  const CURVA = 14;      // distância mínima entre pontos do caminho
  const REDONDO = 14;    // quantos carimbos entram na suavização: maior = curva mais redonda
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.className = 'rb-risco'; c.setAttribute('aria-hidden', 'true'); area.append(c);

  // uma bolinha inflada, desenhada uma vez só e reaproveitada (leve no PC)
  const bola = document.createElement('canvas'), b = bola.getContext('2d');
  bola.width = bola.height = 128;
  const luz = b.createRadialGradient(48, 44, 4, 64, 64, 63);
  luz.addColorStop(0, '#fffbd0'); luz.addColorStop(.4, '#ffe22e'); luz.addColorStop(.85, '#fbca00'); luz.addColorStop(1, '#e0a300');
  b.fillStyle = luz; b.beginPath(); b.arc(64, 64, 63, 0, 7); b.fill();
  const carimba = (x, y, r) => { if (r > .6) g.drawImage(bola, x - r, y - r, r * 2, r * 2); };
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
      // miolo liso
      g.fillStyle = '#f9c900'; g.beginPath();
      for (const p of am) { g.moveTo(p.x + p.r * .85, p.y); g.arc(p.x, p.y, p.r * .85, 0, 6.2832); }
      g.fill();
      // caroços de pipoca por cima e nas bordas
      for (const {x, y, r, n} of am) {
        if (n % 3 === 0) {
          const ang = sorte(n) * 6.283, longe = r * (.35 + .55 * sorte(n + 1));
          carimba(x + Math.cos(ang) * longe, y + Math.sin(ang) * longe, r * (.46 + .34 * sorte(n + 2)));
        }
        if (n % 10 === 0) {                              // pipoquinhas soltas em volta
          const ang = sorte(n + 3) * 6.283, longe = r * (1.5 + .6 * sorte(n + 4));
          carimba(x + Math.cos(ang) * longe, y + Math.sin(ang) * longe, r * (.15 + .15 * sorte(n + 5)));
        }
      }
    }
    // ponta no mouse: bem maior que o rastro; encolhe quando o mouse para
    if (mouse) {
      const forca = Math.max(0, 1 - (agora - mouse.t) / VIDA), r = PONTA * Math.pow(forca, .8);
      for (let i = 0; i < 9; i++) {
        const ang = i / 9 * 6.283 + sorte(i + 20) * .4;
        carimba(mouse.x + Math.cos(ang) * r * .74, mouse.y + Math.sin(ang) * r * .74, r * (.36 + .16 * sorte(i + 40)));
      }
      carimba(mouse.x, mouse.y, r * .9);
      if (!forca) mouse = null;
    }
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
