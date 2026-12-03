/* menu lateral */
(() => {
  const m = document.getElementById('menu'), b = document.getElementById('menuBtn');
  if (!m || !b || !m.showModal) return;
  m.querySelectorAll('.menu-nav>*,.menu-zap').forEach((el, i) => el.style.setProperty('--i', i));
  let saindo = false;
  const fecha = depois => {
    if (saindo) return;
    saindo = true; m.classList.add('saindo');
    setTimeout(() => { m.close(); m.classList.remove('saindo'); saindo = false; if (depois) depois(); }, 280);
  };
  b.addEventListener('click', e => { e.stopPropagation(); m.showModal(); document.getElementById('menuX').focus({preventScroll: true}); });
  m.addEventListener('keydown', e => e.stopPropagation());
  m.addEventListener('cancel', e => { e.preventDefault(); fecha(); });
  m.addEventListener('click', e => {
    e.stopPropagation();
    const a = e.target.closest('a'), ac = e.target.closest('[data-ac]');
    if (e.target !== m && !a && !ac && !e.target.closest('#menuX')) return;
    const alvo = a && a.getAttribute('href');
    const interno = alvo && alvo[0] === '#';
    if (interno) e.preventDefault();
    if (a && !interno) return void fecha();
    fecha(() => {
      if (ac) document.getElementById(ac.dataset.ac).click();
      else if (alvo === '#top') document.querySelector('header .brand').click();
      else if (interno) document.querySelector(alvo).scrollIntoView({behavior: 'smooth'});
    });
  });
})();
