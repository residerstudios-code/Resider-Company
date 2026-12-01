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
    const [pr, pedidos] = await Promise.all([carregaPerfil(), rest('orders?select=id,total_cents,status&order=created_at.desc&limit=3')]);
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
