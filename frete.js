/* Escolha do frete na tela "Confira seus dados". O valor cobrado vem sempre da cotação gravada no servidor. */
(() => {
const L = window.LOJA, revisar = window.showReview;
if (!revisar) return;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const estado = window.rcFrete = {quote: null};
let caixa, vez = 0;

async function calcula() {
  const minha = ++vez, ok = document.getElementById('rvOk');
  estado.quote = null;
  if (!L.vendasAtivas) return;
  if (!caixa) { caixa = el('div', 'frete-box'); caixa.setAttribute('aria-live', 'polite'); document.getElementById('rvList').after(caixa); }
  ok.disabled = true;
  caixa.hidden = false; caixa.replaceChildren(el('p', null, 'Calculando o frete…'));
  const subtotal = bag.reduce((t, b) => t + b.q * b.p.price, 0);
  try {
    const r = await fetch(L.supabaseUrl + '/functions/v1/shipping-quote', {method: 'POST',
      headers: {apikey: L.supabaseKey, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json'},
      body: JSON.stringify({items: bag.map(b => ({product_id: b.p.id, quantity: b.q}))})});
    const d = await r.json().catch(() => ({}));
    if (minha !== vez) return;
    if (!r.ok) throw new Error(d.error);
    if (!d.active) { caixa.hidden = true; ok.disabled = false; return; }   // frete desligado no painel
    if (!d.options.length) { caixa.replaceChildren(el('p', null, 'Não encontramos envio para este CEP. Confira o CEP ou fale com a loja.')); return; }
    const total = el('p', 'frete-total');
    const escolhe = o => { estado.quote = o.id; total.textContent = `Frete: ${brl(o.price_cents / 100)} · Total com frete: ${brl(subtotal + o.price_cents / 100)}`; ok.disabled = false; };
    const lista = el('fieldset'); lista.append(el('legend', null, 'Escolha o envio'));
    d.options.forEach((o, i) => {
      const linha = el('label'), radio = el('input'); radio.type = 'radio'; radio.name = 'rcfrete'; radio.checked = i === 0;
      radio.onchange = () => escolhe(o);
      linha.append(radio, el('span', null, `${o.carrier} ${o.service}` + (o.days ? ` · até ${o.days} dias úteis` : '')), el('b', null, brl(o.price_cents / 100)));
      lista.append(linha);
    });
    caixa.replaceChildren(lista, total);
    if (document.getElementById('cupom')?.value.trim()) caixa.append(el('p', null, 'O desconto do cupom é aplicado no total do pedido.'));
    escolhe(d.options[0]);
  } catch {
    if (minha !== vez) return;
    const de_novo = el('button', 'alink', 'Tentar de novo'); de_novo.type = 'button'; de_novo.onclick = calcula;
    caixa.replaceChildren(el('p', null, 'Não foi possível calcular o frete agora.'), de_novo);
  }
}
window.showReview = function (pr) { revisar(pr); calcula(); };
})();
