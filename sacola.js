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
  if (bag.length) box.append(el('p', 'frete', 'Pagamento via Pix na finalização.'));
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

/* cupom: aparece só com as vendas abertas; o desconto é calculado e conferido no banco */
if (L.vendasAtivas) {
  const wrap = el('label', 'cupom', 'Cupom de desconto (aplicado no pagamento)'), input = el('input');
  input.id = 'cupom'; input.maxLength = 30; input.autocomplete = 'off';
  wrap.append(input); $('.dfoot').prepend(wrap);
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
