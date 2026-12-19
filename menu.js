/* menu lateral */
(() => {
  const m = document.getElementById('menu'), b = document.getElementById('menuBtn');
  if (!m || !b || !m.showModal) return;
  const nav = m.querySelector('.menu-nav'), zap = m.querySelector('.menu-zap');
  const corpo = document.createElement('div'), esq = document.createElement('div');
  corpo.className = 'menu-corpo'; esq.className = 'menu-esq'; esq.setAttribute('aria-hidden', 'true');
  [42, 55, 63, 70, 34, 50, 60, 36].forEach(w => { const i = document.createElement('i'); i.style.setProperty('--w', w + '%'); esq.append(i); });
  esq.append(document.createElement('b'));
  nav.before(corpo); corpo.append(nav, zap, esq);
  let saindo = false, espera = 0;
  const fecha = depois => {
    if (saindo) return;
    saindo = true; m.classList.add('saindo');
    setTimeout(() => { m.close(); m.classList.remove('saindo'); saindo = false; if (depois) depois(); }, 280);
  };
  b.addEventListener('click', e => { e.stopPropagation(); m.classList.add('carregando'); m.showModal(); clearTimeout(espera); espera = setTimeout(() => m.classList.remove('carregando'), 650); document.getElementById('menuX').focus({preventScroll: true}); });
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
