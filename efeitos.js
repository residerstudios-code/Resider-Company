/* PC: o mouse desenha na hora um traço amarelo sobre o banner; o traço some sozinho */
(() => {
  const area = document.querySelector('#banner .rb-in');
  if (!area || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  const VIDA = 1400, COR = '255,214,0';
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.className = 'rb-risco'; c.setAttribute('aria-hidden', 'true'); area.append(c);
  let pontos = [], raf = 0, novo = true;
  function ajusta() {
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    g.setTransform(d, 0, 0, d, 0, 0);
  }
  function pinta() {
    raf = 0; ajusta();
    const agora = performance.now();
    pontos = pontos.filter(p => agora - p.t < VIDA);
    g.clearRect(0, 0, c.clientWidth, c.clientHeight);
    g.lineCap = g.lineJoin = 'round';
    for (let i = 1; i < pontos.length; i++) {
      const a = pontos[i - 1], b = pontos[i];
      if (b.novo) continue;
      const forca = 1 - (agora - b.t) / VIDA;
      g.strokeStyle = `rgba(${COR},${Math.min(1, forca * 1.8)})`;
      g.lineWidth = 2 + 5 * forca;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    if (pontos.length) raf = requestAnimationFrame(pinta);
  }
  area.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) { novo = true; return; }   // arrastando para girar: não risca
    const r = c.getBoundingClientRect();
    pontos.push({x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now(), novo});
    novo = false;
    if (!raf) raf = requestAnimationFrame(pinta);
  });
  area.addEventListener('pointerleave', () => { novo = true; });
})();
