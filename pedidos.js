/* Aba "Meus pedidos": acompanhar, pagar pedido pendente, cancelar, trocar e ver reembolso. */
(() => {
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const botao = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.onclick = fn; return b; };
const money = c => brl(c / 100);
const dia = d => new Date(d).toLocaleDateString('pt-BR');
const NOME = {aguardando_pagamento:'Aguardando pagamento', pago:'Preparando', enviado:'Enviado', entregue:'Entregue', cancelado:'Cancelado'};
const KIND = {cancelamento:'Cancelamento ou reembolso', troca:'Troca', devolucao:'Devolução e reembolso'};
const REQ = {aberto:'em análise', aprovado:'aprovado', recusado:'recusado', concluido:'concluído'};
const FILTROS = [['todos','Todos'],['aguardando_pagamento','A pagar'],['andamento','Em andamento'],['entregue','Concluídos']];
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
      rest('orders?select=id,status,total_cents,shipping_cents,discount_cents,created_at,paid_at,tracking_code,carrier,received_at,boleto_ate,order_items(product_name,color,size,quantity,unit_price_cents)&order=created_at.desc&limit=50'),
      rest('order_requests?select=order_id,kind,status,reason,admin_reply,refund_cents,created_at&order=created_at.desc&limit=200')]);
    if (minha !== vez) return;
    pedidosReq = dados[1] || [];
    // cancelado sai do histórico (continua no banco); só fica enquanto houver reembolso a receber
    pedidos = (dados[0] || []).filter(o => o.status !== 'cancelado' || (o.paid_at && pedidosReq.some(r => r.order_id === o.id && r.kind === 'cancelamento' && r.status === 'aprovado' && r.refund_cents > 0)));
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
  const passos = ['Feito', 'Preparando', 'Enviado', 'Entregue'];
  const feito = {aguardando_pagamento: 0, pago: 1, enviado: 2, entregue: 3}[o.status];
  const ol = el('ol', 'mp-tempo');
  passos.forEach((n, i) => { const li = el('li', i <= feito ? 'ok' : '', n); if (i === feito) li.setAttribute('aria-current', 'step'); ol.append(li); });
  return ol;
}
const bloco = (...filhos) => { const s = el('div', 'mp-sec'); s.append(...filhos); return s; };
const linha = (nome, valor, cls = '') => { const l = el('div', 'mp-linha ' + cls); l.append(el('span', null, nome), el('span', null, valor)); return l; };

function item(i) {
  const d = el('div', 'mp-item'), meio = el('div');
  const p = P.find(x => x.n === i.product_name), cor = String(i.color || '').toLowerCase();
  let foto = el('div', 'mp-semfoto');
  if (p && p.colors[cor]) { foto = el('img'); foto.src = `img/${p.colors[cor]}.webp`; foto.alt = ''; }
  meio.append(el('b', null, i.product_name), el('small', null, `${i.color} · Tamanho ${i.size} · ${i.quantity} un.`));
  d.append(foto, meio, el('span', null, money(i.unit_price_cents * i.quantity)));
  return d;
}

/* reembolso automático: o servidor confere o pedido e chama o Mercado Pago */
async function reembolsa(id) {
  try {
    const r = await fetch(window.LOJA.supabaseUrl + '/functions/v1/refund-order', {method: 'POST', headers: {apikey: window.LOJA.supabaseKey, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json'}, body: JSON.stringify({order_id: id})});
    const d = await r.json().catch(() => ({}));
    return r.ok && d.status === 'refunded';
  } catch { return false; }
}

/* cancelamento direto: só antes do envio (o banco também recusa depois) */
async function cancela(o, b) {
  if (b.disabled) return; b.disabled = true; b.textContent = 'Cancelando…';
  try {
    const r = await rest('rpc/cancel_my_order', {method: 'POST', body: {p_order: o.id}});
    if (r !== 'reembolso') toast('Pedido cancelado');
    else { b.textContent = 'Fazendo o reembolso…'; toast(await reembolsa(o.id) ? 'Pedido cancelado e reembolso feito' : 'Pedido cancelado. O reembolso ficou pendente.'); }
  } catch { toast('Não foi possível cancelar. Confira o status do pedido.'); }
  carrega();
}

function cartao(o) {
  const c = el('article', 'mp-ped'), cab = el('div', 'mp-cab'), nome = el('div');
  nome.append(el('b', null, 'Pedido nº ' + o.id), el('span', 'mp-fraco', dia(o.created_at)));
  cab.append(nome, el('span', 'mp-selo s-' + o.status, NOME[o.status] || o.status));
  c.append(bloco(cab));
  if (o.status !== 'cancelado') c.append(bloco(linhaDoTempo(o)));
  c.append(bloco(...(o.order_items || []).map(item)));

  const valores = [];
  if (o.discount_cents) valores.push(linha('Desconto', '- ' + money(o.discount_cents)));
  if (o.shipping_cents) valores.push(linha('Frete', money(o.shipping_cents)));
  if (o.paid_at) valores.push(linha('Pago em', dia(o.paid_at)));
  valores.push(linha('Total', money(o.total_cents), 'total'));
  c.append(bloco(...valores));

  if (o.tracking_code) {
    const r = el('div', 'mp-rastreio');
    r.append(el('span', null, `Rastreio${o.carrier ? ' (' + o.carrier + ')' : ''}: ${o.tracking_code}`));
    r.append(botao('mp-link', 'Copiar', async e => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText(o.tracking_code); b.textContent = 'Copiado'; } catch { toast('Selecione o código para copiar'); }
    }));
    // abre o rastreamento já com o código do pedido preenchido, sem copiar e colar
    const ver = el('a', 'mp-link', 'Ver rastreamento');
    ver.href = 'https://www.melhorrastreio.com.br/rastreio/' + encodeURIComponent(o.tracking_code.trim());
    ver.target = '_blank'; ver.rel = 'noopener noreferrer';
    r.append(ver);
    c.append(bloco(r));
  }

  const enviados = pedidosReq.filter(r => r.order_id === o.id);
  if (enviados.length) c.append(bloco(...enviados.map(r => {
    const s = el('div', 'mp-sol');
    const reembolso = r.kind !== 'troca' && r.refund_cents != null && r.status !== 'recusado';
    const titulo = reembolso ? (r.status === 'concluido' ? 'Reembolso concluído' : 'Reembolso pendente') : `${KIND[r.kind]}: ${REQ[r.status] || r.status}`;
    s.append(el('b', null, titulo), el('p', 'mp-fraco', 'Registrado em ' + dia(r.created_at)));
    if (r.refund_cents != null && r.status !== 'recusado') s.append(el('p', null, 'Valor do reembolso: ' + money(r.refund_cents)));
    if (r.kind !== 'cancelamento' && r.reason) s.append(el('p', null, 'Motivo: ' + r.reason));
    if (r.admin_reply) s.append(el('p', null, 'Resposta da loja: ' + r.admin_reply));
    return s;
  })));

  const acoes = [];
  if (o.status === 'aguardando_pagamento') {
    if (!window.LOJA.vendasAtivas || !window.rcPagar) acoes.push(el('p', 'mp-fraco', 'O pagamento está indisponível agora.'));
    else if (o.boleto_ate && new Date(o.boleto_ate) > Date.now()) acoes.push(el('p', 'mp-fraco', 'Boleto gerado. Depois de pago, a confirmação pode levar até 3 dias úteis.'), botao('mp-btn', 'Ver boleto', () => window.rcBoleto(o.id)));
    else if (Date.now() - new Date(o.created_at) < PRAZO_PAGAR) acoes.push(botao('mp-btn', 'Pagar agora', () => window.rcPagar(o.id)));
    else acoes.push(el('p', 'mp-fraco', 'O prazo para pagar este pedido acabou. Faça um novo pedido.'));
  }
  if (['aguardando_pagamento', 'pago'].includes(o.status)) acoes.push(botao('mp-btn sec perigo', 'Cancelar pedido', e => cancela(o, e.currentTarget)));
  if (o.status === 'cancelado' && o.paid_at && enviados.some(r => r.kind === 'cancelamento' && r.status === 'aprovado' && r.refund_cents > 0)) {
    acoes.push(botao('mp-btn', 'Receber o reembolso agora', async e => {
      const b = e.currentTarget; if (b.disabled) return; b.disabled = true; b.textContent = 'Fazendo o reembolso…';
      toast(await reembolsa(o.id) ? 'Reembolso feito' : 'Ainda não foi possível. Fale com a loja.'); carrega();
    }));
  }
  if (o.status === 'enviado') acoes.push(el('p', 'mp-fraco', 'Pedido enviado: não é mais possível cancelar.'));
  if (o.status === 'enviado' || (o.status === 'entregue' && !o.received_at)) {
    acoes.push(botao('mp-btn', 'Confirmar que recebi', e => recebi(o, e.currentTarget)),
      el('p', 'mp-fraco', 'Ao confirmar, começa o prazo de 7 dias para pedir reembolso ou troca.'));
  } else if (o.status === 'entregue') {
    const limite = new Date(new Date(o.received_at).getTime() + PRAZO_DEVOLUCAO);
    acoes.push(el('p', 'mp-fraco', 'Recebimento confirmado em ' + dia(o.received_at) + '.'));
    if (!enviados.some(r => r.kind !== 'cancelamento' && r.status !== 'recusado')) {
      if (Date.now() <= limite) acoes.push(formulario(o, limite));
      else {
        const ajuda = el('a', 'mp-link', 'Produto com defeito? Veja como falar com a loja'); ajuda.href = '/trocas.html';
        acoes.push(el('p', 'mp-fraco', 'O prazo de 7 dias para pedir reembolso terminou em ' + hora(limite) + '.'), ajuda);
      }
    }
  }
  if (acoes.length) c.append(bloco(...acoes));
  return c;
}

const PRAZO_DEVOLUCAO = 7 * 864e5;   // contado da confirmação de recebimento (o banco confere de novo)
const MOTIVOS = ['Desisti da compra', 'Tamanho não serviu', 'Produto com defeito', 'Chegou danificado', 'Recebi item, cor ou tamanho errado', 'Diferente do anunciado', 'Outro motivo'];
const hora = d => new Date(d).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});

function formulario(o, limite) {
  const d = el('details'), f = el('form'), tipo = el('select'), motivo = el('select'), txt = el('textarea'), b = el('button', 'mp-btn', 'Enviar pedido');
  d.append(el('summary', null, 'Pedir reembolso ou troca'), el('p', 'mp-fraco', 'Disponível até ' + hora(limite) + '.'));
  tipo.add(new Option('Devolver e receber reembolso', 'devolucao'));
  tipo.add(new Option('Trocar a peça', 'troca'));
  tipo.setAttribute('aria-label', 'O que você quer fazer');
  const vazio = new Option('Escolha o motivo', ''); vazio.disabled = true; vazio.selected = true; motivo.add(vazio);
  MOTIVOS.forEach(m => motivo.add(new Option(m, m)));
  motivo.required = true; motivo.setAttribute('aria-label', 'Motivo');
  txt.maxLength = 900; txt.placeholder = 'Detalhes (opcional)'; txt.setAttribute('aria-label', 'Detalhes');
  motivo.onchange = () => { const outro = motivo.value === 'Outro motivo'; txt.required = outro; txt.minLength = outro ? 5 : 0; txt.placeholder = outro ? 'Explique o motivo' : 'Detalhes (opcional)'; };
  f.append(tipo, motivo, txt, b, el('p', 'mp-fraco', 'A loja envia as instruções de devolução. O reembolso é feito depois que a loja aprovar.'));
  f.onsubmit = async e => {
    e.preventDefault(); if (b.disabled) return; b.disabled = true;
    const detalhe = txt.value.trim();
    try { await rest('order_requests', {method:'POST', body:{order_id: o.id, kind: tipo.value, reason: motivo.value + (detalhe ? ' — ' + detalhe : '')}}); toast('Pedido enviado à loja'); carrega(); }
    catch { toast('Não foi possível enviar. Confira o prazo e o motivo.'); b.disabled = false; }
  };
  const regras = el('a', 'mp-link', 'Regras de troca e devolução'); regras.href = '/trocas.html';
  d.append(f, regras);
  return d;
}

/* depois de enviado: o cliente confirma que recebeu e o prazo de 7 dias começa */
async function recebi(o, b) {
  if (b.disabled || !confirm('Você já está com o pedido nº ' + o.id + ' em mãos?')) return;
  b.disabled = true;
  try { await rest('rpc/confirm_receipt', {method: 'POST', body: {p_order: o.id}}); toast('Recebimento confirmado'); }
  catch { toast('Não foi possível confirmar. Tente de novo.'); }
  carrega();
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
