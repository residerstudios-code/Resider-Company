/* Entrar com Google ou Apple (Supabase Auth, fluxo PKCE).
   Cada botão só aparece quando o provedor está ligado no Supabase.
   O retorno só vale no mesmo navegador que começou o login (o verificador fica guardado nele). */
(() => {
  if (typeof CONTAS === 'undefined' || !CONTAS || !window.crypto || !crypto.subtle) return;
  const K = 'rc_oauth', NOMES = {google: 'Google', apple: 'Apple'};
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const le = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
  const apaga = () => { try { localStorage.removeItem(K); } catch {} };

  async function entra(provider, erro) {
    try {
      const v = b64(crypto.getRandomValues(new Uint8Array(48)));
      const desafio = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
      localStorage.setItem(K, JSON.stringify({v, quando: Date.now(), intent: authIntent}));
      location.assign(SBU + '/auth/v1/authorize?' + new URLSearchParams({provider, redirect_to: SITE, code_challenge: desafio, code_challenge_method: 's256'}));
    } catch { showErr(erro, 'Não foi possível abrir o login. Use e-mail e senha.'); }
  }

  function botoes(ligados) {
    for (const [form, erro] of [['#fLogin', '#eLogin'], ['#fSign', '#eSign']]) {
      const f = document.querySelector(form);
      if (!f || f.querySelector('.soc')) continue;
      const box = document.createElement('div');
      box.className = 'soc';
      const ou = document.createElement('span'); ou.className = 'soc-ou'; ou.textContent = 'ou use seu e-mail';
      for (const p of ligados) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'soc-b soc-' + p; b.textContent = 'Continuar com ' + NOMES[p];
        if (p === 'google') {   // símbolo oficial, do código de botão do Google
          const g = new Image(20, 20); g.src = '/img/google-g.svg'; g.alt = ''; b.prepend(g);
        }
        b.addEventListener('click', () => entra(p, erro));
        box.append(b);
      }
      box.append(ou);                                 // o divisor fica embaixo dos botões
      f.querySelector('h2').after(box);
      f.classList.add('com-soc');
    }
  }

  fetch(SBU + '/auth/v1/settings', {headers: {apikey: window.LOJA.supabaseKey}})
    .then(r => r.ok ? r.json() : null)
    .then(s => { const l = Object.keys(NOMES).filter(p => s?.external?.[p] === true); if (l.length) botoes(l); })
    .catch(() => {});

  /* volta do Google/Apple */
  const pend = le();
  if (!pend) return;
  const query = new URLSearchParams(location.search), code = query.get('code');
  const falhou = query.has('error') || /[#&]error(_code)?=/.test(location.hash);
  if (!code && !falhou) { if (Date.now() - pend.quando > 600000) apaga(); return; }
  apaga();
  ['code', 'error', 'error_code', 'error_description'].forEach(n => query.delete(n));
  history.replaceState(null, '', location.pathname + (query.size ? '?' + query : ''));
  document.getElementById('intro')?.remove();
  const aviso = m => { openAuth('li', null); showErr('#eLogin', m); };
  setTimeout(async () => {
    document.body.style.overflow = '';
    if (falhou || Date.now() - pend.quando > 600000) return aviso('O login não foi concluído. Tente de novo.');
    try {
      const d = await api('/auth/v1/token?grant_type=pkce', {method: 'POST', body: {auth_code: code, code_verifier: pend.v}});
      if (!d?.access_token) throw new Error('sem sessão');
      setSess(d);
      try { await carregaPerfil(); } catch {}
      authIntent = pend.intent || null;
      afterLogin();
    } catch (x) { aviso(msgErro(x)); }
  }, 700);   // depois do aviso padrão da página, para a mensagem certa ficar na tela
})();
