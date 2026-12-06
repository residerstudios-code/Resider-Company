/* Animações no estilo Apple: janelas nascem de uma gota de vidro no botão tocado e voltam para ele.
   Só usa translate/scale/opacity em animações de uma vez, sem brigar com o transform do site nem rodar em loop. */
(() => {
  if (!Element.prototype.animate) return;   // roda mesmo com os efeitos de animação do aparelho desligados (pedido do dono da loja)

  // curva de mola (amortecimento z, frequência w) convertida para linear()
  const mola = (z, w) => {
    const wd = w * Math.sqrt(1 - z * z), p = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40; p.push(i === 40 ? 1 : +(1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t))).toFixed(4)); }
    const s = 'linear(' + p.join(',') + ')';
    return CSS.supports('animation-timing-function', s) ? s : 'cubic-bezier(.22,1.25,.36,1)';
  };
  const ABRE = mola(.74, 11), TOQUE = mola(.45, 16), SUAVE = 'cubic-bezier(.22,1,.36,1)';

  // de onde a janela vai nascer: o último botão tocado
  let origem = null;
  const marca = el => {
    const b = el && el.closest && el.closest('button,a,[role=button],.sres button,.pcard,.card');
    if (!b) return;
    const r = b.getBoundingClientRect();
    if (r.width) origem = {r, el: b, t: performance.now()};
  };
  addEventListener('pointerdown', e => marca(e.target), true);
  addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') marca(e.target); }, true);

  const abertas = new Map();   // janela -> {de, ate, anim}
  const centro = r => ({x: r.left + r.width / 2, y: r.top + r.height / 2});

  let ultimaAbertura = 0;
  function abre(card) {
    ultimaAbertura = performance.now();
    window.__pausaLente = performance.now() + 760;       // a lente do vidro descansa durante a animação
    card.classList.add('gota');                         // desliga a transição antiga antes de medir
    const ate = card.getBoundingClientRect();
    if (!ate.width) { card.classList.remove('gota'); return; }
    const fresca = origem && performance.now() - origem.t < 1500;
    const de = fresca ? origem.r : {left: ate.left + ate.width * .4, top: ate.top + ate.height * .45, width: ate.width * .2, height: ate.height * .1};
    const a = centro(de), b = centro(ate);
    const sx = Math.max(.08, Math.min(1, de.width / ate.width)), sy = Math.max(.05, Math.min(1, de.height / ate.height));
    const raio = getComputedStyle(card).borderTopLeftRadius;
    const anim = card.animate([
      {translate: `${a.x - b.x}px ${a.y - b.y}px`, scale: `${sx} ${sy}`, borderRadius: '50%', opacity: .35},
      {opacity: 1, offset: .22},
      {borderRadius: raio, offset: .55},
      {translate: '0px 0px', scale: '1 1', borderRadius: raio, opacity: 1}
    ], {duration: 620, easing: ABRE});
    // o conteúdo entra depois, saindo do desfoque, para não aparecer esmagado
    [...card.children].forEach((f, i) => f.animate([
      {opacity: 0, translate: '0 8px'}, {opacity: 1, translate: '0 0'}
    ], {duration: 380, delay: 130 + Math.min(i, 5) * 45, easing: SUAVE, fill: 'backwards'}));
    // ao fechar, a gota volta para um botão que continue na tela (a sacola volta para o ícone dela)
    const dentro = fresca && origem.el.closest('#drawer,#search,#modal,#auth,.mp');
    const volta = card.id === 'drawer' && (!fresca || dentro) ? q('#bagBtn').getBoundingClientRect() : fresca && !dentro ? de : null;
    abertas.set(card, {de: volta, ate, raio});
    anim.finished.catch(() => {});
  }

  function fecha(card) {
    const j = abertas.get(card);
    if (!j) return;
    abertas.delete(card);
    window.__pausaLente = performance.now() + 460;
    card.classList.remove('gota');
    // se outra janela abriu no mesmo instante (troca de janela), não desenha a volta
    const quando = performance.now();
    requestAnimationFrame(() => { if (ultimaAbertura < quando - 60) gota(j); });
  }
  function gota(j) {
    if (!j.de) return;
    // uma gota de vidro encolhe de volta até o botão
    const g = document.createElement('div'), {ate, de} = j;
    g.className = 'gota-volta'; g.setAttribute('aria-hidden', 'true');
    document.body.append(g);
    const px = r => ({left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'});
    g.animate([
      {...px(ate), borderRadius: j.raio, opacity: .9},
      {opacity: .75, offset: .6},
      {...px(de), borderRadius: Math.min(de.width, de.height) / 2 + 'px', opacity: 0}
    ], {duration: 380, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards'}).finished.finally(() => g.remove());
  }

  // observa o momento em que cada janela abre ou fecha
  const vistos = new WeakSet();
  function vigia(dono, card, estaAberta) {
    if (vistos.has(dono)) return;
    vistos.add(dono);
    let antes = false;
    const confere = () => {
      const agora = estaAberta();
      if (agora === antes) return;
      antes = agora;
      agora ? abre(card) : fecha(card);
    };
    new MutationObserver(confere).observe(dono, {attributes: true, attributeFilter: ['class', 'hidden']});
    confere();
  }
  const q = s => document.querySelector(s);
  for (const [dono, card] of [['#drawer', '#drawer'], ['#search', '#search'], ['#modal', '#mbox'], ['#auth', '#acard']]) {
    const d = q(dono), c = q(card);
    if (d && c) vigia(d, c, () => d.classList.contains('on'));
  }
  // "Meus pedidos" e Pix são criados só na primeira vez
  new MutationObserver(() => {
    const p = q('.mp'); if (p && p.querySelector('.mp-card')) vigia(p, p.querySelector('.mp-card'), () => !p.hidden);
    const s = q('.sair'); if (s) vigia(s, s.querySelector('.sair-card'), () => s.classList.contains('on'));
    const x = q('.rcpix'); if (x && x.querySelector('.rcpix-card')) vigia(x, x.querySelector('.rcpix-card'), () => x.classList.contains('on'));
  }).observe(document.body, {childList: true});

  // peças da sacola e resultados da busca entram em cascata
  const cascata = (el, i) => el.animate([{opacity: 0, translate: '0 16px', scale: '.96'}, {opacity: 1, translate: '0 0', scale: '1'}],
    {duration: 520, delay: 160 + Math.min(i, 8) * 55, easing: ABRE, fill: 'backwards'});
  for (const [dono, itens] of [['#drawer', '#lines .ln'], ['#search', '#sres button']]) {
    const d = q(dono); if (!d) continue;
    let antes = false;
    new MutationObserver(() => {
      const on = d.classList.contains('on');
      if (on && !antes) requestAnimationFrame(() => document.querySelectorAll(itens).forEach(cascata));
      antes = on;
    }).observe(d, {attributes: true, attributeFilter: ['class']});
  }

  // peça aberta no carrossel: informações surgem em sequência
  const hero = q('#hero');
  if (hero) {
    let antes = false;
    new MutationObserver(() => {
      const on = hero.classList.contains('detail');
      if (on && !antes) document.querySelectorAll('#dpanel>*,#hStory').forEach(cascata);
      antes = on;
    }).observe(hero, {attributes: true, attributeFilter: ['class']});
  }

  // aviso (toast) estica a partir de uma gota
  const t = q('#toast');
  if (t) {
    let antes = false;
    new MutationObserver(() => {
      const on = t.classList.contains('on');
      if (on && !antes) t.animate([{scale: '.35 .7'}, {scale: '1 1'}], {duration: 600, easing: ABRE});
      antes = on;
    }).observe(t, {attributes: true, attributeFilter: ['class']});
  }

  // número da sacola pula quando muda
  const bd = q('#badge');
  if (bd) new MutationObserver(() => bd.animate([{scale: '1.7'}, {scale: '1'}], {duration: 520, easing: TOQUE}))
    .observe(bd, {childList: true, characterData: true, subtree: true});

  // botões afundam ao apertar e voltam com mola (o topo já tem o próprio efeito de água)
  addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.btn,.abtn,.soc-b,.sz,.sw,.sd,.qty button,.mp-btn,.mp-aba');
    if (!b || b.disabled || b.closest('header')) return;
    const baixa = b.animate([{scale: '1'}, {scale: '.92'}], {duration: 110, easing: 'ease-out', fill: 'forwards'});
    const solta = () => {
      removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta);
      b.animate([{scale: '.92'}, {scale: '1'}], {duration: 560, easing: TOQUE});
      baixa.cancel();
    };
    addEventListener('pointerup', solta); addEventListener('pointercancel', solta);
  }, true);

  // scroll reveal: os blocos surgem ao rolar para baixo uma única vez, no primeiro acesso da aba
  if (!('IntersectionObserver' in window)) return;
  try { if (sessionStorage.getItem('rcSurgiu')) return; sessionStorage.setItem('rcSurgiu', '1'); } catch {}
  const io = new IntersectionObserver(es => {
    let n = 0;
    es.forEach(e => {
      const el = e.target;
      if (!e.isIntersecting) return;
      if (e.intersectionRatio < .12 || !el.classList.contains('surge')) return;
      el.classList.remove('surge'); io.unobserve(el);
      // no rodapé só o brilho: mover textos próximos um a um fazia as letras se embolarem
      if (el.closest('footer')) { el.animate([{opacity: 0}, {opacity: 1}], {duration: 700, easing: 'ease-out'}); return; }
      el.animate([{opacity: 0, translate: '0 48px', scale: '.96'}, {opacity: 1, translate: '0 0', scale: '1'}],
        {duration: 900, delay: Math.min(n++, 6) * 100, easing: SUAVE, fill: 'backwards'});
    });
  }, {threshold: [0, .12]});
  document.querySelectorAll('#banner .rb-in,#novidades .rowhead,#t1>*,footer .news,footer .marca-txt,footer .fbot,footer .lojaid,footer .copy').forEach(el => {
    if (el.getBoundingClientRect().top >= innerHeight) el.classList.add('surge');   // o que já está na tela fica como está
    io.observe(el);
  });
})();
