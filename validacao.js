/* Conferência dos dados da conta ao clicar em Salvar / Confirmar pedido.
   Confere tudo de uma vez, marca em vermelho cada campo errado e diz o que está errado.
   Só deixa o formulário seguir quando estiver tudo certo. */
(function () {
  const form = document.getElementById('fShip');
  if (!form) return;

  const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
  const val = id => document.getElementById(id).value.trim();
  const dig = s => String(s || '').replace(/\D/g, '');
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const mascara = c => c.slice(0, 5) + '-' + c.slice(5);
  const cache = new Map();   // CEP já conferido nesta visita

  function cpfOk(c) {
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    for (let t = 9; t < 11; t++) { let s = 0; for (let i = 0; i < t; i++) s += c[i] * (t + 1 - i); if ((s * 10) % 11 % 10 !== +c[t]) return false; }
    return true;
  }

  // conferência que não precisa de internet; devolve [[idDoCampo, mensagem], ...]
  function confere() {
    const e = [];
    const nome = val('sName').replace(/\s+/g, ' ');
    if (nome.length < 3) e.push(['sName', 'Nome: digite seu nome completo.']);
    else if (!/^\p{L}[\p{L}'.\- ]*$/u.test(nome) || nome.split(' ').filter(p => p.length > 1).length < 2) e.push(['sName', 'Nome: digite nome e sobrenome, só com letras.']);

    const cpf = dig(val('sCpf'));
    if (!cpf) e.push(['sCpf', 'CPF: preencha o CPF.']);
    else if (!cpfOk(cpf)) e.push(['sCpf', 'CPF: número inválido. Confira os dígitos.']);

    const tel = dig(val('sTel'));
    if (!tel) e.push(['sTel', 'Telefone: preencha com DDD.']);
    else if (![10, 11].includes(tel.length)) e.push(['sTel', 'Telefone: use DDD + número (10 ou 11 dígitos).']);
    else if (!DDDS.has(tel.slice(0, 2))) e.push(['sTel', 'Telefone: o DDD ' + tel.slice(0, 2) + ' não existe.']);
    else if (tel.length === 11 && tel[2] !== '9') e.push(['sTel', 'Telefone: celular com 11 dígitos começa com 9 depois do DDD.']);
    else if (/^(\d)\1+$/.test(tel.slice(2))) e.push(['sTel', 'Telefone: número inválido.']);

    const cep = dig(val('sCep'));
    if (!cep) e.push(['sCep', 'CEP: preencha o CEP.']);
    else if (cep.length !== 8 || /^0+$/.test(cep)) e.push(['sCep', 'CEP: precisa ter 8 números válidos.']);

    if (val('sRua').length < 3) e.push(['sRua', 'Rua: digite a rua ou avenida.']);
    const num = val('sNum');
    if (!num) e.push(['sNum', 'Número: digite o número (ou S/N).']);
    else if (num.length > 12 || !/^(s\/?n|.*\d.*)$/i.test(num)) e.push(['sNum', 'Número: digite o número da casa (ou S/N).']);
    if (val('sBai').length < 2) e.push(['sBai', 'Bairro: digite o bairro.']);
    if (val('sCid').length < 2) e.push(['sCid', 'Cidade: digite a cidade.']);
    if (!val('sUf')) e.push(['sUf', 'Estado: escolha o estado.']);
    return e;
  }

  // confere com o servidor se o CEP existe e bate com a cidade e o estado
  async function conferePeloCep(cep) {
    let r = cache.get(cep);
    if (!r) {
      try { r = await api('/functions/v1/check-cep', { method: 'POST', body: { cep }, token: await token() }); }
      catch (x) { if (x && x.status === 401) throw x; return []; }   // serviço fora do ar: não trava a compra
      if (r && r.found !== null) cache.set(cep, r);
    }
    if (!r || r.found === null || r.found === undefined) return [];
    if (r.found === false) return [['sCep', 'CEP: ' + mascara(cep) + ' não foi encontrado. Confira os números.']];
    const e = [];
    if (r.uf && val('sUf') && r.uf !== val('sUf')) e.push(['sUf', 'Estado: o CEP ' + mascara(cep) + ' é de ' + r.city + '/' + r.uf + ', mas você escolheu ' + val('sUf') + '.']);
    else if (r.city && sem(r.city) !== sem(val('sCid'))) e.push(['sCid', 'Cidade: o CEP ' + mascara(cep) + ' é de ' + r.city + '/' + r.uf + ', não de ' + val('sCid') + '.']);
    return e;
  }

  function mostra(erros) {
    form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    erros.forEach(([id]) => { const w = document.getElementById(id).closest('.ff'); if (w) w.setAttribute('aria-invalid', 'true'); });
    const out = document.getElementById('eShip');
    out.style.whiteSpace = 'pre-line';
    out.textContent = (erros.length > 1 ? 'Corrija estes itens:\n' : '') + erros.map(x => (erros.length > 1 ? '• ' : '') + x[1]).join('\n');
    try { document.getElementById(erros[0][0]).focus({ preventScroll: false }); } catch (_) {}
  }

  let rodando = false;
  form.addEventListener('submit', async function (ev) {
    if (form.dataset.conferido === '1') { delete form.dataset.conferido; return; }   // já conferido: segue para salvar
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (rodando) return;
    rodando = true;
    const btn = document.getElementById('shBtn'), txt = btn.textContent;
    let segue = false;
    btn.disabled = true; btn.textContent = 'Conferindo seus dados…';
    try {
      let erros = confere();
      if (!erros.some(x => x[0] === 'sCep')) erros = erros.concat(await conferePeloCep(dig(val('sCep'))));
      if (erros.length) mostra(erros);
      else {
        form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
        document.getElementById('eShip').textContent = '';
        segue = true;
      }
    } catch (x) {
      if (x && x.status === 401) segue = true;   // sessão vencida: o fluxo normal leva ao login
      else document.getElementById('eShip').textContent = 'Não foi possível conferir agora. Tente de novo.';
    }
    rodando = false; btn.textContent = txt;
    if (segue) { form.dataset.conferido = '1'; btn.disabled = false; form.requestSubmit(); }   // o salvar normal assume o botão
    else btn.disabled = false;
  }, true);
})();
