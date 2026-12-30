/* Sacola salva no aparelho, estoque, cupom e pedidos na conta. Os preços cobrados vêm sempre do banco. */
(() => {
const L = window.LOJA, KEY = 'rc_bag', MAX = 10;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let stock = null;                      // só é consultado com as vendas abertas
const vkey = (id, c, s) => id + '|' + c + '|' + s;
const limit = (p, c, s) => {
  if (!stock) return MAX;
  const value = stock.get(vkey(p.id, c, s));
  return value === -1 ? MAX : Math.min(MAX, value || 0);
};
async function loadStock() {
  if (!L.vendasAtivas) return;
  try {
    const r = await fetch(L.supabaseUrl + '/rest/v1/product_variants?select=product_id,color,size,stock,available', {headers:{apikey: L.supabaseKey}});
    if (!r.ok) throw 0;
    stock = new Map((await r.json()).map(v => [vkey(v.product_id, v.color, v.size), v.available ? v.stock : 0]));
  } catch { stock = null; toast('Não foi possível conferir o estoque agora'); }
}

/* guarda só o código, cor, tamanho e quantidade: o preço nunca vem do aparelho */
function persist() { try { localStorage.setItem(KEY, JSON.stringify(bag.map(b => ({id: b.p.id, c: b.c, s: b.s, q: b.q})))); } catch {} }
function restore() {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  bag = (Array.isArray(saved) ? saved : []).slice(0, 40).flatMap(i => {
    const p = P.find(x => x.id === i?.id), q = Math.min(MAX, Math.floor(i?.q));
    return p && COLORS[i.c] && ['P','M','G','GG'].includes(i.s) && q > 0 ? [{p, c: i.c, s: i.s, q}] : [];
  });
}

/* frete sem login: calcula a cotação na sacola com o CEP digitado (só exibição; o frete da compra é recalculado no login) */
let guestCep = (() => { try { return localStorage.getItem('rc_cep') || ''; } catch { return ''; } })(), guestQuote = null, guestQuoteKey = '', guestBusy = false;
const guestSig = () => bag.map(b => b.p.id + '|' + b.c + '|' + b.s + '|' + b.q).sort().join(',');
async function calcGuestFrete() {
  const cep = guestCep.replace(/\D/g, '');
  if (cep.length !== 8) { toast('Digite um CEP válido com 8 dígitos'); return; }
  if (guestBusy) return; guestBusy = true;
  const g = $('#guestFrete'); if (g) g.replaceChildren(el('p', null, 'Calculando o frete…'));
  try {
    const r = await fetch(L.supabaseUrl + '/functions/v1/shipping-quote', {method: 'POST',
      headers: {apikey: L.supabaseKey, Authorization: 'Bearer ' + L.supabaseKey, 'Content-Type': 'application/json'},
      body: JSON.stringify({items: bag.map(b => ({product_id: b.p.id, quantity: b.q})), postal_code: cep})});
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.active) throw new Error(d.error || 'quote_failed');
    guestQuote = d.options || []; guestQuoteKey = guestSig();
  } catch { guestQuote = null; toast('Não foi possível calcular o frete agora'); }
  guestBusy = false;
  renderBag();
}

const draw = renderBag;
renderBag = function () {
  draw();                              // atualiza contador e total
  persist();
  const box = $('#lines');
  box.querySelectorAll('.ln').forEach((row, i) => {
    const b = bag[i];
    row.querySelector('small').textContent = `Tamanho ${b.s} · ${brl(b.p.price)} cada`;
    row.querySelector('.qty').before(el('small', 'sub', 'Subtotal: ' + brl(b.q * b.p.price)));
    row.querySelector('[data-a="-"]').setAttribute('aria-label', 'Diminuir quantidade');
    const plus = row.querySelector('[data-a="+"]');
    plus.setAttribute('aria-label', 'Aumentar quantidade');
    plus.disabled = b.q >= limit(b.p, b.c, b.s);
  });
  if (bag.length) box.append(el('p', 'frete', 'Frete não incluído no total.'));
  if (bag.length) box.append(el('p', 'frete', 'Pix, cartão ou boleto na finalização.'));
  if (bag.length && !authUser) {
    const sig = guestSig();
    if (sig !== guestQuoteKey) guestQuote = null;
    const g = el('div', 'frete-box'); g.id = 'guestFrete';
    const row = el('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center';
    const inp = el('input'); inp.placeholder = 'Seu CEP'; inp.inputMode = 'numeric'; inp.maxLength = 9; inp.value = guestCep;
    inp.style.cssText = 'flex:1;min-width:0;border:1px solid rgba(16,34,70,.18);border-radius:12px;padding:10px 12px;font:inherit';
    inp.addEventListener('input', () => { guestCep = inp.value.replace(/\D/g, '').slice(0, 8).replace(/(\d{5})(\d)/, '$1-$2'); inp.value = guestCep; if (guestCep.length === 9) try { localStorage.setItem('rc_cep', guestCep); } catch {} });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); calcGuestFrete(); } });
    const btn = el('button', 'alink', 'Calcular'); btn.type = 'button'; btn.onclick = () => calcGuestFrete();
    row.append(inp, btn); g.append(row);
    if (guestQuote && guestQuote.length) {
      const subtotal = bag.reduce((t, b) => t + b.q * b.p.price, 0);
      const list = el('div'); list.style.cssText = 'display:grid;gap:6px;margin-top:10px';
      guestQuote.forEach(o => list.append(el('p', null, o.carrier + ' ' + o.service + (o.days ? ' · até ' + o.days + ' dias úteis' : '') + ' — ' + brl(o.price_cents / 100))));
      g.append(list);
      const cheap = guestQuote[0];
      g.append(el('p', 'frete-total', 'Frete a partir de ' + brl(cheap.price_cents / 100) + ' · Total com frete: ' + brl(subtotal + cheap.price_cents / 100)));
    } else if (guestQuote && !guestQuote.length) {
      g.append(el('p', null, 'Não encontramos envio para este CEP.'));
    }
    g.append(el('p', 'frete', 'Frete estimado sem login; na finalização, o valor é recalculado com seus dados.'));
    box.append(g);
  }
};
/* confirma antes de tirar a peça (no X ou ao diminuir de 1) */
$('#lines').addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); if (!a) return;
  const row = a.closest('.ln'), i = [...$('#lines').querySelectorAll('.ln')].indexOf(row), b = bag[i];
  if (b && (a.dataset.a === 'x' || (a.dataset.a === '-' && b.q === 1)) && !confirm('Remover esta peça da sacola?')) e.stopPropagation();
}, true);

const add = addToBag;
addToBag = function (p, c, s, from) {
  const have = bag.find(b => b.p === p && b.c === c && b.s === s)?.q || 0;
  if (have >= limit(p, c, s)) { toast(stock && !limit(p, c, s) ? 'Tamanho esgotado' : 'Limite de unidades dessa peça'); return false; }
  add(p, c, s, from);
};
/* esgotados aparecem riscados */
function markSizes() {
  if (!stock || !curP) return;
  $$('#sizes .sz').forEach(b => {
    const out = !limit(curP, curP.color, b.textContent);
    b.disabled = out; b.classList.toggle('esgotado', out);
    b.setAttribute('aria-label', b.textContent + (out ? ' (esgotado)' : ''));
    if (out && selSize === b.textContent) { selSize = null; b.classList.remove('sel'); }
  });
}
$('#swatches').addEventListener('click', () => setTimeout(markSizes));
const openP = openProduct;
openProduct = function (p) { openP(p); markSizes(); loadStock().then(markSizes); };

/* um toque por vez no botão de adicionar */
let adding = false;
$('#addBtn').addEventListener('click', e => {
  if (adding) { e.stopImmediatePropagation(); return; }
  if (selSize) { adding = true; setTimeout(() => adding = false, 1500); }
}, true);

/* cupom: aparece só com as vendas abertas; a prévia confere no banco sem
   consumir o uso — quem consome é só o create_order, com trava. */
if (L.vendasAtivas) {
  const wrap = el('div', 'cupom'), label = el('label', null, 'Cupom de desconto');
  label.htmlFor = 'cupom';
  const row = el('div'), input = el('input'), btn = el('button', 'alink', 'Aplicar');
  row.style.cssText = 'display:flex;gap:8px;align-items:center';
  input.id = 'cupom'; input.maxLength = 30; input.autocomplete = 'off';
  input.style.cssText = 'flex:1;min-width:0';
  btn.type = 'button';
  const msg = el('p'); msg.setAttribute('aria-live', 'polite');
  msg.style.cssText = 'margin:0;font-size:12px';
  row.append(input, btn); wrap.append(label, row, msg); $('.dfoot').prepend(wrap);
  let appliedSig = '', busy = false;
  const sig = () => input.value.trim().toUpperCase() + '|' + guestSig();
  const show = (text, ok) => { msg.textContent = text; msg.style.color = ok ? '#137333' : '#b3261e'; };
  input.addEventListener('input', () => { if (sig() !== appliedSig) msg.textContent = ''; });
  const drawBag = renderBag;
  renderBag = function () {
    drawBag();
    if (appliedSig && sig() !== appliedSig) { appliedSig = ''; show('A sacola mudou: toque em Aplicar para recalcular o cupom.', false); }
  };
  async function aplicar() {
    const code = input.value.trim();
    if (!code) { show('Digite o código do cupom.', false); return; }
    if (!bag.length) { show('Adicione uma peça primeiro.', false); return; }
    if (typeof sess === 'undefined' || !sess) { show('Entre na sua conta para aplicar o cupom.', false); return; }
    if (busy) return; busy = true; btn.disabled = true;
    try {
      const r = await rest('rpc/preview_coupon', {method: 'POST', body: {
        coupon: code,
        items: bag.map(b => ({product_id: b.p.id, color: b.c, size: b.s, quantity: b.q}))
      }});
      appliedSig = sig();
      const pct = r.percent ? '−' + r.percent + '% nos produtos ' : '';
      show('Cupom aplicado: ' + pct + '(−' + brl(r.discount_cents / 100) +
           '). Total estimado sem frete: ' + brl(r.total_cents / 100) + '.', true);
    } catch (e) {
      appliedSig = '';
      const t = JSON.stringify([e && e.message, e && e.data, e && e.body]);
      show(t.includes('Muitas tentativas') ? 'Muitas tentativas. Aguarde um pouco e tente de novo.'
           : t.includes('Cupom invalido') ? 'Cupom inválido ou já usado.'
           : 'Não foi possível conferir o cupom agora. Tente de novo.', false);
    } finally { busy = false; btn.disabled = false; }
  }
  btn.onclick = aplicar;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aplicar(); } });
}

/* volta do Mercado Pago: a confirmação de verdade vem do servidor, não deste endereço */
const back = new URLSearchParams(location.search).get('payment');
restore();
if (back === 'success' || back === 'pending') { bag = []; setTimeout(() => toast('Acompanhe a confirmação do pagamento em Minha conta'), 3000); }
if (back) history.replaceState(null, '', location.pathname);
renderBag();
addEventListener('storage', e => { if (e.key === KEY) { restore(); renderBag(); } });
addEventListener('offline', () => toast('Você está sem internet'));
loadStock().then(renderBag);
})();
