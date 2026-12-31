/* Minha conta abre na hora; os dados do banco entram assim que chegam. */
let contaVez = 0;
openAccount = async function () {
  if (!CONTAS || !authUser) { openAuth('li', null); return; }
  const minha = ++contaVez;
  const desenha = (pr, pedidos, espera) => {
    const cp = digits(pr.cpf || ''), ou = (v, vazio) => v || (espera ? 'Carregando…' : vazio);
    $('#acWelcome').textContent = (firstName() ? 'Bem-vindo, ' + firstName() : 'Bem-vindo à Resider') + '!';
    fillList($('#acList'), [['Nome', pr.name || sess.name || '—'], ['E-mail', authUser],
      ['CPF', ou(cp.length === 11 ? '•••.•••.•••-' + cp.slice(9) : '', 'Não informado')],
      ['Telefone', ou(pr.tel, 'Não informado')],
      ['Entrega', ou(pr.rua ? addrLine(pr) : '', 'Não informado')],
      ['Pedidos', pedidos ? (pedidos.length ? pedidos.map(o => 'Nº ' + o.id + ' · ' + brl(o.total_cents / 100) + ' · ' + (STATUS[o.status] || o.status)).join('\n') : 'Nenhum pedido ainda') : 'Carregando…']]);
  };
  desenha(profile || {}, null, !profile);
  clearErrs(); closeAll(); setMode('m-acct'); AU.classList.add('on'); lock(true);
  try {
    const [pr, pedidos] = await Promise.all([carregaPerfil(), rest('orders?select=id,total_cents,status&status=neq.cancelado&order=created_at.desc&limit=3')]);
    if (minha === contaVez && sess) desenha(pr, pedidos || [], false);
  } catch (x) {
    if (!sess || x.status === 401) { setSess(null); openAuth('li', null); return; }
    if (minha !== contaVez) return;
    toast(msgErro(x));
    desenha(profile || {}, null, !profile);
    $$('#acList dd').forEach(d => { if (d.textContent === 'Carregando…') d.textContent = 'Não foi possível carregar'; });
  }
};

/* Depois de conectar (Google ou e-mail): mostra as boas-vindas e, se faltarem dados, segue sozinho para o cadastro deles. */
let vezLogin = 0;
afterLogin = function () {
  $('#accBtn').setAttribute('aria-label', 'Minha conta (' + firstName() + ')');
  const compra = authIntent === 'checkout' && bag.length > 0;
  // sem o perfil carregado não dá para saber o que falta
  const falta = !!profile && ['cpf', 'tel', 'cep', 'rua', 'num', 'bai', 'cid', 'uf'].some(k => !profile[k]);
  openAccount();
  if (!compra && !falta) return;   // dados completos: fica na área de boas-vindas
  const minha = ++vezLogin, quem = sess && sess.id;
  let parou = false;
  const para = () => { parou = true; };   // se a pessoa tocar na janela, não troca a tela por conta própria
  AU.addEventListener('pointerdown', para, {once: true});
  AU.addEventListener('keydown', para, {once: true});
  setTimeout(() => {
    AU.removeEventListener('pointerdown', para);
    AU.removeEventListener('keydown', para);
    if (parou || minha !== vezLogin || !sess || sess.id !== quem) return;
    if (!AU.classList.contains('on') || !AC.classList.contains('m-acct')) return;
    openForm(compra ? 'order' : 'profile');
    if (!$('#sName').value) $('#sName').value = sess.name || '';   // nome que veio do Google ou do cadastro
  }, 2200);
};

/* Sair da conta: pergunta antes. */
(() => {
  const d = document.createElement('dialog');
  d.className = 'sair';
  d.setAttribute('aria-labelledby', 'sairTit');
  d.innerHTML = '<div class="sair-card"><h2 id="sairTit">Sair da conta?</h2><p>Tem certeza que quer sair?</p><div class="sair-bts"><button type="button" class="nao" autofocus>Não</button><button type="button" class="sim">Sim</button></div></div>';
  document.body.append(d);
  const fecha = () => { d.classList.remove('on'); if (d.open) d.close(); };
  $('#logout').onclick = $('#acOut').onclick = () => { d.showModal(); d.classList.add('on'); };
  d.querySelector('.nao').onclick = fecha;
  d.querySelector('.sim').onclick = () => { fecha(); doLogout(); };
  d.addEventListener('close', () => d.classList.remove('on'));
  d.addEventListener('click', e => { if (e.target === d) fecha(); });   // tocar fora = não
  d.addEventListener('keydown', e => e.stopPropagation());              // Esc fecha só a pergunta
})();

/* Excluir a conta de verdade: confirmação forte (digitar EXCLUIR) e chamada
   à Edge Function delete-account, que identifica o usuário só pelo JWT,
   bloqueia o admin, anonimiza pedidos retidos por lei e apaga o resto.
   O e-mail continua como canal alternativo (LGPD). */
(() => {
  const btn = document.getElementById('acDel');
  if (!btn) return;
  const d = document.createElement('dialog');
  d.className = 'sair';
  d.setAttribute('aria-labelledby', 'delTit');
  d.innerHTML = '<div class="sair-card"><h2 id="delTit">Excluir minha conta?</h2>'
    + '<p>Seu cadastro e seus dados da conta serão apagados. Pedidos já feitos seguem guardados de forma anonimizada, só pelo tempo exigido por lei. Esta ação não pode ser desfeita.</p>'
    + '<p>Para confirmar, digite <b>EXCLUIR</b> abaixo:</p>'
    + '<input id="delConf" type="text" autocomplete="off" autocapitalize="characters" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid rgba(16,34,70,.25);border-radius:12px;font:inherit;margin:6px 0 12px">'
    + '<p class="aerr" id="delErr" role="alert"></p>'
    + '<div class="sair-bts"><button type="button" class="nao" autofocus>Voltar</button><button type="button" class="sim" disabled>Excluir minha conta</button></div>'
    + '<p style="font-size:12px;margin-top:12px">Prefere pedir por e-mail? <a href="mailto:resider.studios@gmail.com?subject=Excluir%20minha%20conta%20%E2%80%94%20LGPD">resider.studios@gmail.com</a></p></div>';
  document.body.append(d);
  const fecha = () => { d.classList.remove('on'); if (d.open) d.close(); };
  const inp = d.querySelector('#delConf'), sim = d.querySelector('.sim'), err = d.querySelector('#delErr');
  btn.onclick = () => { inp.value = ''; sim.disabled = true; err.textContent = ''; d.showModal(); d.classList.add('on'); };
  inp.oninput = () => { sim.disabled = inp.value.trim() !== 'EXCLUIR'; };
  d.querySelector('.nao').onclick = fecha;
  sim.onclick = async () => {
    sim.disabled = true; err.textContent = 'Excluindo…';
    try {
      await api('/functions/v1/delete-account', { method: 'POST', body: { confirmacao: 'EXCLUIR' }, token: await token() });
      fecha(); setSess(null); closeAuth();
      toast('Conta excluída. Obrigado por ter feito parte da Resider.');
    } catch (x) {
      sim.disabled = false;
      err.textContent = x.status === 409
        ? 'Você tem um pedido em andamento. Finalize ou cancele o pedido antes de excluir a conta, ou peça pelo e-mail.'
        : x.status === 403
          ? 'Esta conta não pode ser excluída por aqui. Fale com a loja pelo e-mail.'
          : 'Não foi possível excluir agora. Tente de novo ou peça pelo e-mail.';
    }
  };
  d.addEventListener('close', () => d.classList.remove('on'));
  d.addEventListener('click', e => { if (e.target === d) fecha(); });
  d.addEventListener('keydown', e => e.stopPropagation());
})();
