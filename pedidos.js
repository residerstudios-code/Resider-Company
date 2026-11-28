/* Aba "Meus pedidos": acompanhar, pagar pedido pendente, cancelar, trocar e ver reembolso. */
(() => {
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const botao = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.onclick = fn; return b; };
const money = c => brl(c / 100);
const dia = d => new Date(d).toLocaleDateString('pt-BR');
const NOME = {aguardando_pagamento:'Aguardando pagamento', pago:'Pago', enviado:'Enviado', entregue:'Entregue', cancelado:'Cancelado'};
const KIND = {cancelamento:'Cancelamento ou reembolso', troca:'Troca', devolucao:'Devolução e reembolso'};
const REQ = {aberto:'em análise', aprovado:'aprovado', recusado:'recusado', concluido:'concluído'};
const FILTROS = [['todos','Todos'],['aguardando_pagamento','A pagar'],['andamento','Em andamento'],['entregue','Concluídos'],['cancelado','Cancelados']];
const PRAZO_PAGAR = 24 * 3600e3;   // depois disso a tela pede um pedido novo (preços podem ter mudado)

let tela, lista, abas, filtro = 'todos', pedidos = [], pedidosReq = [], vez = 0, volta = null;

function monta() {
  if (tela) return;
  tela = el('div', 'mp'); tela.hidden = true;
  tela.setAttribute('role', 'dialog'); tela.setAttribute('aria-modal', 'true'); tela.setAttribute('aria-labelledby', 'mpTit');
  const card = el('section', 'mp-card'), topo = el('div', 'mp-top'), tit = el('h2', null, 'Meus pedidos'); tit.id = 'mpTit';
  const x = botao('mp-x', '×', fecha); x.setAttribute('aria-label', 'Fechar');
  topo.append(tit, x);
  abas = el('div', 'mp-abas');
  FILTROS.forEach(([k, n]) => { const b = botao('mp-aba', n, () => { filtro = k; desenha(); }); b.dataset.k = k; abas.append(b); });
  lista = el('div', 'mp-lista'); lista.setAttribute('aria-live', 'polite');
  card.append(topo, abas, lista); tela.append(card); document.body.append(tela);
  tela.addEventListener('click', e => { if (e.target === tela) fecha(); });
  tela.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') fecha(); });
}
function fecha() { tela.hidden = true; lock(false); if (volta && volta.isConnected) volta.focus({preventScroll: true}); }

async function abre() {
  if (!authUser) { openAuth('li', null); return; }
  monta(); volta = document.activeElement; closeAll(); lock(true); tela.hidden = false;
  tela.querySelector('.mp-x').focus({preventScroll: true});
  await carrega();
}
async function carrega() {
  const minha = ++vez;
  lista.replaceChildren(el('p', 'mp-vazio', 'Carregando pedidos…'));
  try {
    const dados = await Promise.all([
      rest('orders?select=id,status,total_cents,shipping_cents,discount_cents,created_at,paid_at,tracking_code,carrier,order_items(product_name,color,size,quantity,unit_price_cents)&order=created_at.desc&limit=50'),
      rest('order_requests?select=order_id,kind,status,admin_reply,refund_cents,created_at&order=created_at.desc&limit=200')]);
    if (minha !== vez) return;
    pedidos = dados[0] || []; pedidosReq = dados[1] || [];
    desenha();
  } catch {
    if (minha !== vez) return;
    lista.replaceChildren(el('p', 'mp-vazio', 'Não foi possível carregar os pedidos.'), botao('mp-btn', 'Tentar de novo', carrega));
  }
}
const passa = o => filtro === 'todos' || (filtro === 'andamento' ? ['pago','enviado'].includes(o.status) : o.status === filtro);

function desenha() {
  abas.querySelectorAll('.mp-aba').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === filtro)));
  const vistos = pedidos.filter(passa);
  lista.replaceChildren(...vistos.map(cartao));
  if (!vistos.length) lista.append(el('p', 'mp-vazio', pedidos.length ? 'Nenhum pedido nesta aba.' : 'Você ainda não fez pedidos.'));
  lista.append(botao('mp-link', 'Atualizar', carrega));
}

function linhaDoTempo(o) {
  const passos = ['Pedido feito', 'Pago', 'Enviado', 'Entregue'];
  const feito = {aguardando_pagamento: 0, pago: 1, enviado: 2, entregue: 3}[o.status];
  const ol = el('ol', 'mp-tempo');
  passos.forEach((n, i) => { const li = el('li', i <= feito ? 'ok' : '', n); if (i === feito) li.setAttribute('aria-current', 'step'); ol.append(li); });
  return ol;
}

function cartao(o) {
  const c = el('article', 'mp-ped'), cab = el('div', 'mp-cab');
  cab.append(el('b', null, 'Pedido nº ' + o.id), el('span', 'mp-selo s-' + o.status, NOME[o.status] || o.status));
  c.append(cab, el('p', 'mp-fraco', dia(o.created_at) + ' · Total ' + money(o.total_cents)));
  if (o.status !== 'cancelado') c.append(linhaDoTempo(o));

  const det = el('details'); det.append(el('summary', null, 'Ver itens'));
  (o.order_items || []).forEach(i => det.append(el('p', null, `${i.quantity}× ${i.product_name} · ${i.color} · ${i.size} · ${money(i.unit_price_cents)} cada`)));
  if (o.discount_cents) det.append(el('p', null, 'Desconto: ' + money(o.discount_cents)));
  if (o.shipping_cents) det.append(el('p', null, 'Frete: ' + money(o.shipping_cents)));
  if (o.paid_at) det.append(el('p', null, 'Pago em ' + dia(o.paid_at)));
  c.append(det);

  if (o.tracking_code) {
    const r = el('div', 'mp-rastreio');
    r.append(el('span', null, `Rastreio${o.carrier ? ' (' + o.carrier + ')' : ''}: ${o.tracking_code}`));
    r.append(botao('mp-link', 'Copiar', async e => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(o.tracking_code); b.textContent = 'Copiado'; } catch { toast('Selecione o código para copiar'); }
    }));
    c.append(r);
  }

  if (o.status === 'aguardando_pagamento') {
    if (!window.LOJA.vendasAtivas || !window.rcPagar) c.append(el('p', 'mp-fraco', 'O pagamento está indisponível agora.'));
    else if (Date.now() - new Date(o.created_at) < PRAZO_PAGAR) c.append(botao('mp-btn', 'Pagar agora com Pix', () => window.rcPagar(o.id)));
    else c.append(el('p', 'mp-fraco', 'O prazo para pagar este pedido acabou. Faça um novo pedido.'));
  }

  const enviados = pedidosReq.filter(r => r.order_id === o.id);
  enviados.forEach(r => {
    const s = el('div', 'mp-sol');
    s.append(el('b', null, `${KIND[r.kind]}: ${REQ[r.status] || r.status}`), el('p', 'mp-fraco', 'Solicitado em ' + dia(r.created_at)));
    if (r.refund_cents != null && r.status !== 'recusado') s.append(el('p', null, 'Valor do reembolso: ' + money(r.refund_cents)));
    if (r.admin_reply) s.append(el('p', null, 'Resposta da loja: ' + r.admin_reply));
    c.append(s);
  });

  const tipos = ({aguardando_pagamento:['cancelamento'], pago:['cancelamento'], enviado:['troca','devolucao'], entregue:['troca','devolucao']}[o.status] || [])
    .filter(k => !enviados.some(r => r.kind === k && r.status === 'aberto'));
  if (tipos.length) c.append(formulario(o, tipos));
  return c;
}

function formulario(o, tipos) {
  const d = el('details'), f = el('form'), sel = el('select'), txt = el('textarea'), b = el('button', 'mp-btn sec', 'Enviar solicitação');
  d.append(el('summary', null, o.status === 'aguardando_pagamento' ? 'Cancelar pedido' : o.status === 'pago' ? 'Cancelar e pedir reembolso' : 'Trocar, devolver ou pedir reembolso'));
  tipos.forEach(k => sel.add(new Option(o.status === 'aguardando_pagamento' ? 'Cancelamento' : KIND[k], k)));
  sel.setAttribute('aria-label', 'Tipo de solicitação');
  txt.required = true; txt.minLength = 5; txt.maxLength = 1000; txt.placeholder = 'Conte o motivo'; txt.setAttribute('aria-label', 'Motivo');
  f.append(sel, txt, b, el('p', 'mp-fraco', 'A loja analisa e responde aqui. Enviar a solicitação não faz o estorno na hora.'));
  f.onsubmit = async e => {
    e.preventDefault(); if (b.disabled) return; b.disabled = true;
    try { await rest('order_requests', {method:'POST', body:{order_id: o.id, kind: sel.value, reason: txt.value.trim()}}); toast('Solicitação enviada'); carrega(); }
    catch { toast('Não foi possível enviar. Tente de novo.'); b.disabled = false; }
  };
  const regras = el('a', 'mp-link', 'Regras de troca e devolução'); regras.href = '/trocas.html';
  d.append(f, regras);
  return d;
}

addEventListener('rc-pago', () => { if (tela && !tela.hidden) carrega(); });

$('#ordBtn')?.addEventListener('click', abre);

/* acessos: topo, janela da conta, sacola, rodapé e endereço /#pedidos */
const naConta = botao('pill abtn mp-abrir', 'Meus pedidos', abre);
$('#acList').after(naConta);
const naSacola = botao('mp-link mp-abrir', 'Meus pedidos', abre);
$('#drawer .dfoot')?.append(naSacola);
const rodape = $('#ckOpen');
if (rodape) { const a = el('a', null, 'Meus pedidos'); a.href = '#pedidos'; a.onclick = e => { e.preventDefault(); e.stopPropagation(); abre(); }; rodape.before(a); }
if (location.hash === '#pedidos') setTimeout(abre, 600);
})();
