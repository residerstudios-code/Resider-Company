/* Conferência dos dados da conta ao clicar em Salvar / Confirmar pedido.
   Confere tudo de uma vez, marca em vermelho cada campo errado e escreve o motivo logo abaixo dele.
   Só deixa o formulário seguir quando estiver tudo certo. */
(function () {
  const form = document.getElementById('fShip');
  if (!form) return;

  const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
  const $id = id => document.getElementById(id);
  const val = id => $id(id).value.trim();
  const dig = s => String(s || '').replace(/\D/g, '');
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const mascara = c => c.slice(0, 5) + '-' + c.slice(5);
  const cache = new Map();   // CEP já conferido nesta visita
  const CAMPOS = ['sName', 'sCpf', 'sTel', 'sCep', 'sRua', 'sNum', 'sComp', 'sBai', 'sCid', 'sUf'];

  /* texto vermelho embaixo do campo */
  function ferr(id, msg) {
    const w = $id(id).closest('.ff'); if (!w) return;
    let s = w.querySelector('.ferr');
    if (!msg) { if (s) s.remove(); w.removeAttribute('aria-invalid'); return; }
    if (!s) { s = document.createElement('small'); s.className = 'ferr'; s.setAttribute('role', 'alert'); w.append(s); }
    s.textContent = msg; w.setAttribute('aria-invalid', 'true');
  }
  const limpaTudo = () => CAMPOS.forEach(id => ferr(id, ''));

  function cpfOk(c) {
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    for (let t = 9; t < 11; t++) { let s = 0; for (let i = 0; i < t; i++) s += c[i] * (t + 1 - i); if ((s * 10) % 11 % 10 !== +c[t]) return false; }
    return true;
  }
  function msgTel(tel) {
    if (!tel) return 'Digite o telefone com DDD';
    if (![10, 11].includes(tel.length)) return 'Use DDD + número (10 ou 11 dígitos)';
    if (!DDDS.has(tel.slice(0, 2))) return 'O DDD ' + tel.slice(0, 2) + ' não existe';
    if (tel.length === 11 && tel[2] !== '9') return 'Celular começa com 9 depois do DDD';
    if (/^(\d)\1+$/.test(tel.slice(2))) return 'Número inválido';
    return '';
  }

  // conferência que não precisa de internet; devolve [[idDoCampo, mensagem], ...]
  function confere() {
    const e = [];
    const nome = val('sName').replace(/\s+/g, ' ');
    if (nome.length < 3) e.push(['sName', 'Digite seu nome completo']);
    else if (!/^\p{L}[\p{L}'.\- ]*$/u.test(nome)) e.push(['sName', 'Use só letras no nome']);
    else if (nome.split(' ').filter(p => p.length > 1).length < 2) e.push(['sName', 'Digite nome e sobrenome']);

    const cpf = dig(val('sCpf'));
    if (!cpf) e.push(['sCpf', 'Digite o CPF']);
    else if (!cpfOk(cpf)) e.push(['sCpf', 'CPF inválido. Confira os números']);

    const mt = msgTel(dig(val('sTel')));
    if (mt) e.push(['sTel', mt]);

    const cep = dig(val('sCep'));
    if (!cep) e.push(['sCep', 'Digite o CEP']);
    else if (cep.length !== 8 || /^0+$/.test(cep)) e.push(['sCep', 'CEP inválido (8 números)']);

    if (val('sRua').length < 3) e.push(['sRua', 'Digite a rua ou avenida']);
    const num = val('sNum');
    if (!num) e.push(['sNum', 'Digite o número (ou S/N)']);
    else if (num.length > 12 || !/^(s\/?n|.*\d.*)$/i.test(num)) e.push(['sNum', 'Digite o número da casa (ou S/N)']);
    if (val('sBai').length < 2) e.push(['sBai', 'Digite o bairro']);
    if (val('sCid').length < 2) e.push(['sCid', 'Digite a cidade']);
    if (!val('sUf')) e.push(['sUf', 'Escolha']);
    return e;
  }

  // pergunta ao servidor se o CEP existe (guarda a resposta); null = não deu para saber
  async function consultaCep(cep) {
    let r = cache.get(cep);
    if (!r) {
      try { r = await api('/functions/v1/check-cep', { method: 'POST', body: { cep }, token: await token() }); }
      catch (x) { if (x && x.status === 401) throw x; return null; }   // serviço fora do ar: não trava a compra
      if (r && r.found !== null && r.found !== undefined) cache.set(cep, r);
    }
    return r && (r.found === true || r.found === false) ? r : null;
  }
  // confere se o CEP existe e bate com a cidade e o estado
  async function conferePeloCep(cep) {
    const r = await consultaCep(cep);
    if (!r) return [];
    if (r.found === false) return [['sCep', 'CEP ' + mascara(cep) + ' não encontrado']];
    const e = [];
    if (r.uf && val('sUf') && r.uf !== val('sUf')) e.push(['sUf', 'CEP é de ' + r.uf]);
    if (r.city && val('sCid') && sem(r.city) !== sem(val('sCid'))) e.push(['sCid', 'O CEP é de ' + r.city + '/' + r.uf]);
    return e;
  }

  function mostra(erros) {
    limpaTudo();
    const vistos = new Set();
    erros.forEach(([id, msg]) => { if (!vistos.has(id)) { vistos.add(id); ferr(id, msg); } });
    $id('eShip').textContent = '';
    const primeiro = $id(erros[0][0]);
    try { primeiro.closest('.ff').scrollIntoView({ block: 'center', behavior: 'smooth' }); primeiro.focus({ preventScroll: true }); } catch (_) {}
  }

  /* ao mexer num campo, o aviso dele some; CPF, telefone e CEP conferem enquanto digita */
  const AO_VIVO = {
    sCpf: d => d.length >= 11 && !cpfOk(d) ? 'CPF inválido. Confira os números' : '',
    sTel: d => d.length >= 10 ? msgTel(d) : '',
    sCep: d => d.length === 8 && /^0+$/.test(d) ? 'CEP inválido' : '',
  };
  CAMPOS.forEach(id => {
    const el = $id(id), tira = () => {
      const f = AO_VIVO[id];
      ferr(id, f ? f(dig(el.value)) : '');
      if (f) $id('eShip').textContent = '';   // o aviso antigo do CPF fica só embaixo do campo
    };
    el.addEventListener('input', tira); el.addEventListener('change', tira);
  });
  /* CEP: o ✓ verde só aparece depois que o CEP foi encontrado de verdade; se não existir, avisa na hora */
  let vezCep = 0;
  $id('sCep').addEventListener('input', async () => {
    const d = dig(val('sCep')), w = $id('sCep').closest('.ff'), minha = ++vezCep;
    w.removeAttribute('data-ok');
    if (d.length !== 8 || /^0+$/.test(d)) return;
    let r = null;
    try { r = await consultaCep(d); } catch (_) {}
    if (minha !== vezCep) return;   // a pessoa já mudou o CEP
    if (r && r.found === false) ferr('sCep', 'CEP ' + mascara(d) + ' não encontrado');
    else if (r && r.found === true) w.dataset.ok = 'true';
  });
  // ao abrir o formulário de novo, começa sem avisos
  new MutationObserver(limpaTudo).observe($id('acard'), { attributes: true, attributeFilter: ['class'] });

  let rodando = false;
  form.addEventListener('submit', async function (ev) {
    if (form.dataset.conferido === '1') { delete form.dataset.conferido; return; }   // já conferido: segue para salvar
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (rodando) return;
    rodando = true;
    const btn = $id('shBtn'), txt = btn.textContent;
    let segue = false;
    btn.disabled = true; btn.textContent = 'Conferindo seus dados…';
    try {
      let erros = confere();
      if (!erros.some(x => x[0] === 'sCep')) erros = erros.concat(await conferePeloCep(dig(val('sCep'))));
      if (erros.length) mostra(erros);
      else { limpaTudo(); $id('eShip').textContent = ''; segue = true; }
    } catch (x) {
      if (x && x.status === 401) segue = true;   // sessão vencida: o fluxo normal leva ao login
      else $id('eShip').textContent = 'Não foi possível conferir agora. Tente de novo.';
    }
    rodando = false; btn.textContent = txt;
    if (segue) { form.dataset.conferido = '1'; btn.disabled = false; form.requestSubmit(); }   // o salvar normal assume o botão
    else btn.disabled = false;
  }, true);
})();
