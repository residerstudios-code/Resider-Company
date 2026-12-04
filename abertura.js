/* o título do banner de abertura aparece quando a pessoa desce */
(() => {
  const s = document.getElementById('abertura');
  if (!s || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([e]) => document.documentElement.classList.toggle('sobre-abre', e.isIntersecting), {rootMargin: '0px 0px -92% 0px'})
    .observe(s.querySelector('.abre-link'));
  try { if (sessionStorage.getItem('rcAbriu')) return; sessionStorage.setItem('rcAbriu', '1'); } catch {}
  s.classList.add('espera');
  const t = new IntersectionObserver(([e]) => { if (e.isIntersecting) { s.classList.remove('espera'); t.disconnect(); } }, {threshold: .4});
  t.observe(s.querySelector('.abre-txt'));
})();
