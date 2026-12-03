/* menu ☰ do celular */
(() => {
  const m = document.getElementById('menu'), b = document.getElementById('menuBtn');
  if (!m || !b || !m.showModal) return;
  b.addEventListener('click', () => { m.showModal(); document.getElementById('menuX').focus({preventScroll: true}); });
  m.addEventListener('keydown', e => e.stopPropagation());
  m.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (e.target !== m && !a && !e.target.closest('#menuX')) return;
    const alvo = a && a.getAttribute('href');
    if (alvo && alvo[0] === '#') e.preventDefault();
    m.close();
    if (alvo && alvo[0] === '#') requestAnimationFrame(() => document.querySelector(alvo).scrollIntoView({behavior: 'smooth'}));
  });
})();
