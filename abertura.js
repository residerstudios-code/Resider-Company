/* o título do banner de abertura aparece quando a pessoa desce */
(() => {
  const s = document.getElementById('abertura');
  if (!s || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([e]) => document.documentElement.classList.toggle('sobre-abre', e.isIntersecting), {rootMargin: '0px 0px -92% 0px'})
    .observe(s.querySelector('.abre-link'));
  s.classList.add('espera');
  new IntersectionObserver(([e]) => s.classList.toggle('espera', !e.isIntersecting), {threshold: .4})
    .observe(s.querySelector('.abre-txt'));
})();
