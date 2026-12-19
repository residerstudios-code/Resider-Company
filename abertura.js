/* o título do banner de abertura aparece quando a pessoa desce */
(() => {
  const s = document.getElementById('abertura');
  if (!s || !('IntersectionObserver' in window)) return;
  /* só escurece o vidro quando o banner está de verdade atrás do botão do topo */
  const botao = document.getElementById('menuBtn');
  const conferir = () => {
    const r = botao.getBoundingClientRect();
    const y = r.top + r.height / 2, foto = s.querySelector('.abre-link').getBoundingClientRect();
    const atras = document.elementsFromPoint(r.left + r.width / 2, y).find(el => !el.closest('header'));
    document.documentElement.classList.toggle('sobre-abre', !!atras && s.contains(atras) && y >= foto.top && y <= foto.bottom);
  };
  addEventListener('scroll', conferir, {passive: true});
  addEventListener('resize', conferir);
  setInterval(conferir, 300);
  conferir();
  try { if (sessionStorage.getItem('rcAbriu')) return; sessionStorage.setItem('rcAbriu', '1'); } catch {}
  s.classList.add('espera');
  const t = new IntersectionObserver(([e]) => { if (e.isIntersecting) { s.classList.remove('espera'); t.disconnect(); } }, {threshold: .4});
  t.observe(s.querySelector('.abre-txt'));
})();
