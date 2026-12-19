/* Resiliência a interrupções: o que a pessoa digitou não se perde (ligação, bateria, troca de app,
   alarme, app fechado em 2º plano), a sessão vencida avisa sem perder a sacola e nada anima escondido. */
(() => {
  const KEY = 'rc_rascunho', TTL = 3 * 864e5; // rascunho só nesta aba (dados pessoais não ficam no aparelho)
  const skip = i => !i.id || i.readOnly || i.disabled || /password|hidden|file|checkbox|radio|submit|button/.test(i.type) ||
    /^(lgP|suP|npP|busca|q|cupom)$/i.test(i.id) || i.closest('#rcpix,.rcpix') || i.autocomplete === 'one-time-code';
  let draft = {};
  try { const d = JSON.parse(sessionStorage.getItem(KEY)); if (d && d.t > Date.now() - TTL) draft = d.v || {}; else sessionStorage.removeItem(KEY); } catch {}
  let timer = 0;
  const save = () => { clearTimeout(timer); timer = 0; try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), v: draft })); } catch {} };
  document.addEventListener('input', e => {
    const i = e.target; if (!(i instanceof HTMLInputElement || i instanceof HTMLTextAreaElement || i instanceof HTMLSelectElement) || skip(i)) return;
    if (i.value) draft[i.id] = i.value.slice(0, 300); else delete draft[i.id];
    if (!timer) timer = setTimeout(save, 400);
  }, true);
  // salva na hora ao sair (bateria, troca de app, ligação, bloqueio de tela)
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);
  // devolve só em campos vazios, sem atropelar o que veio da conta
  const fill = () => Object.entries(draft).forEach(([id, v]) => {
    const i = document.getElementById(id);
    if (i && !skip(i) && !i.value && i !== document.activeElement) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  new MutationObserver(() => { clearTimeout(fill.t); fill.t = setTimeout(fill, 250); })
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  addEventListener('load', () => setTimeout(fill, 600));
  addEventListener('rc-pago', () => { draft = {}; try { sessionStorage.removeItem(KEY); } catch {} });

  // nada anima com a página escondida (economia de bateria / modo pouca energia)
  const root = document.documentElement, st = document.createElement('style');
  st.textContent = '.rc-oculto *,.rc-oculto *::before,.rc-oculto *::after{animation-play-state:paused!important}';
  document.head.append(st);
  document.addEventListener('visibilitychange', () => root.classList.toggle('rc-oculto', document.hidden));

  // voltou depois de horas/dias: renova a sessão; se venceu, avisa sem perder a sacola
  const T = (m) => typeof toast === 'function' && toast(m);
  async function back() {
    if (document.hidden || typeof sess === 'undefined' || !sess || typeof token !== 'function') return;
    try { await token(); } catch (e) { if (!sess) T('Sua sessão expirou. Entre de novo — sua sacola continua salva.'); }
  }
  document.addEventListener('visibilitychange', back); addEventListener('pageshow', e => { if (e.persisted) back(); });
  addEventListener('online', () => { T('Conexão de volta'); back(); });
})();
