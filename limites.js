/* Espera entre envios que disparam e-mail: "Esqueci a senha" e newsletter.
   O limite de verdade é do servidor (rate limit do Supabase Auth e trava no banco);
   aqui é só para toque repetido não disparar um e-mail atrás do outro. */
(() => {
  const ESPERA = 30000;
  const mailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  /* segura o botão desabilitado com contagem até a espera acabar */
  function segura(btn, rotulo, ate) {
    const t = setInterval(() => {
      const falta = ate - Date.now();
      if (falta <= 0) {
        clearInterval(t);
        btn.disabled = false;
        btn.textContent = rotulo;
        return;
      }
      btn.disabled = true;
      btn.textContent = rotulo + ' (' + Math.ceil(falta / 1000) + 's)';
    }, 200);
  }

  /* recuperar senha: 30s entre um pedido de link e outro */
  const forgot = document.getElementById('forgot');
  if (forgot) {
    let ate = 0;
    forgot.addEventListener('click', e => {
      if (Date.now() < ate) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      const em = (document.getElementById('lgE')?.value || '').trim().toLowerCase();
      if (!mailOk(em)) return;   // e-mail errado: o aviso normal aparece, sem espera
      ate = Date.now() + ESPERA;
      segura(forgot, 'Esqueci a senha', ate);
    }, true);
  }

  /* newsletter: 30s entre um cadastro e outro */
  const nf = document.getElementById('nf');
  if (nf) {
    let ate = 0;
    nf.addEventListener('submit', e => {
      if (Date.now() < ate) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      const em = (document.getElementById('em')?.value || '').trim();
      if (!em || !document.getElementById('nfOk')?.checked) return;   // falta aceite/e-mail: aviso normal, sem espera
      ate = Date.now() + ESPERA;
      segura(nf.querySelector('button[type=submit]'), 'Cadastrar', ate);
    }, true);
  }
})();
