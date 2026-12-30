/* Pagamento Resider (Pix, boleto e cartão no próprio site; sem chave pública o cartão usa o Checkout Pro) — cobrança e confirmação sempre no servidor. */
(() => {
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem("rc_pedido")); } catch {}
  let overlay = null;
  let pollTimer = null;
  let countdownTimer = null;
  let pixExpiresAt = null;
  let currentOrderId = null;
  let currentMethod = "pix";

  const PIX_KEY = "rc_pix";
  const savePix = (id, exp) => { try { localStorage.setItem(PIX_KEY, JSON.stringify({ id: Number(id), exp: exp ? new Date(exp).getTime() : Date.now() + 3600e3 })); } catch {} };
  const clearPix = () => { try { localStorage.removeItem(PIX_KEY); } catch {} };
  let wake = null;
  async function keepAwake() { try { if (!wake && "wakeLock" in navigator && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } } catch {} }
  function letSleep() { try { wake && wake.release(); } catch {} wake = null; }
  const closeModal = () => { overlay.classList.remove("on"); letSleep(); };
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  const makeClose = (onClick) => {
    const close = make("button", "rcpix-close"); close.type = "button"; close.setAttribute("aria-label", "Fechar");
    close.innerHTML = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    if (onClick) close.addEventListener("click", onClick);
    return close;
  };

  function ensurePixModal() {
    if (overlay) return;
    const style = make("style");
    style.textContent = `
      .rcpix{position:fixed;inset:0;z-index:99999;background:rgba(8,10,16,.64);display:none;align-items:center;justify-content:center;padding:18px;font-family:inherit}
      .rcpix.on{display:flex}.rcpix-card{width:min(100%,440px);max-height:92dvh;overflow:auto;background:#f7f7f8;color:#101014;border-radius:22px;padding:24px;box-shadow:0 24px 90px #0005}
      .rcpix-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.rcpix-head h2{font-size:20px;font-weight:650}
      .rcpix-close{display:grid;place-items:center;flex:0 0 auto;width:36px;height:36px;padding:0;margin:0;border-radius:50%;background:#e9e9ed;cursor:pointer;line-height:1}.rcpix-close svg{display:block;width:16px;height:16px}
      .rcpix-note{color:#60606a;font-size:13px;margin:8px 0 16px;line-height:1.5}
      .rcpix-status{padding:11px 13px;border-radius:12px;background:#ececf0;font-size:13px;margin:12px 0;text-align:center}
      .rcpix-countdown{display:none;text-align:center;font-size:14px;font-weight:700;letter-spacing:.04em;margin:8px 0;color:#17171b}
      .rcpix-countdown strong{font-variant-numeric:tabular-nums;font-size:22px;margin-left:6px}
      .rcpix-qr{display:block;width:min(100%,240px);height:auto;aspect-ratio:1;object-fit:contain;background:#fff;border-radius:12px;margin:16px auto;padding:8px}
      .rcpix-code{width:100%;min-height:88px;resize:vertical;border:1px solid #d7d7dc;border-radius:12px;background:#fff;padding:12px;font:12px/1.45 ui-monospace,monospace;color:#17171b}
      .rcpix-btn{width:100%;min-height:46px;border-radius:12px;padding:12px 16px;background:#111827;color:white;font-weight:600;margin-top:10px;cursor:pointer}
      .rcpix-btn.secondary{background:#e6e6eb;color:#15151a}.rcpix-btn:disabled{opacity:.55;cursor:wait}
      .rcpix-help{font-size:12px;color:#656570;text-align:center;margin-top:12px}
      .rcpix-card [hidden]{display:none!important}.rcpix-link{display:block;text-align:center;text-decoration:none}
      @media(prefers-reduced-motion:no-preference){.rcpix-card{animation:rcpix-in .18s ease-out}@keyframes rcpix-in{from{transform:translateY(8px);opacity:.7}to{transform:none;opacity:1}}}
    `;
    overlay = make("div", "rcpix");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "rcpixTitle");
    const card = make("section", "rcpix-card");
    const head = make("div", "rcpix-head");
    const title = make("h2", null, "Pague com Pix"); title.id = "rcpixTitle";
    const close = makeClose(closeModal);
    head.append(title, close);
    const note = make("p", "rcpix-note", "Abra o aplicativo do seu banco, escolha Pix e escaneie o QR Code ou copie o código abaixo.");
    const status = make("div", "rcpix-status", "Gerando seu Pix…"); status.id = "rcpixStatus";
    const countdown = make("div", "rcpix-countdown"); countdown.setAttribute("aria-live","off"); countdown.textContent = "Pix expira em ";
    const countdownValue = make("strong", "rcpix-countdown-value", "59:59"); countdown.append(countdownValue);
    const qr = make("img", "rcpix-qr"); qr.alt = "QR Code Pix"; qr.hidden = true;
    const code = make("textarea", "rcpix-code"); code.readOnly = true; code.placeholder = "O código Pix aparecerá aqui"; code.setAttribute("aria-label", "Pix copia e cola");
    const copy = make("button", "rcpix-btn", "Copiar código Pix"); copy.type = "button"; copy.disabled = true;
    copy.addEventListener("click", async () => {
      if (!code.value) return;
      try { await navigator.clipboard.writeText(code.value); copy.textContent = "Código copiado"; if (currentMethod === "pix") help.textContent = "Pode ir ao app do banco. Quando voltar, conferimos o pagamento na hora."; }
      catch { code.focus(); code.select(); try { document.execCommand("copy"); copy.textContent = "Código copiado"; } catch { copy.textContent = "Selecione e copie o código"; } }
      setTimeout(() => { copy.textContent = currentMethod === "boleto" ? "Copiar código do boleto" : "Copiar código Pix"; }, 2200);
    });
    const retry = make("button", "rcpix-btn secondary rcpix-retry", "Gerar outro Pix"); retry.type = "button"; retry.hidden = true;
    retry.addEventListener("click", () => { if (currentOrderId) startPayment(currentOrderId, currentMethod); });
    const help = make("p", "rcpix-help", "A confirmação é automática. Se sair do site, ligar, trocar de app ou a bateria acabar, seu Pix fica salvo: é só voltar.");
    const pdf = make("a", "rcpix-btn secondary rcpix-link", "Ver boleto (PDF)"); pdf.target = "_blank"; pdf.rel = "noopener"; pdf.hidden = true;
    card.append(head, note, status, countdown, qr, code, copy, pdf, retry, help);
    overlay.append(card);
    overlay.addEventListener("click", e => { if (e.target === overlay) closeModal(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && overlay.classList.contains("on")) closeModal(); });
    document.head.append(style);
    document.body.append(overlay);
  }

  function showModal() { ensurePixModal(); overlay.classList.add("on"); keepAwake(); }
  function setStatus(message) {
    ensurePixModal();
    document.getElementById("rcpixStatus").textContent = message;
  }
  function stopCountdown() { if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; } }

  function startCountdown(expiration) {
    stopCountdown();
    const box = overlay.querySelector(".rcpix-countdown");
    const value = overlay.querySelector(".rcpix-countdown-value");
    const end = new Date(expiration || "").getTime();
    if (!Number.isFinite(end)) { box.style.display = "none"; pixExpiresAt = null; return; }
    pixExpiresAt = end; box.style.display = "block";
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((pixExpiresAt - Date.now()) / 1000));
      value.textContent = String(Math.floor(remaining / 60)).padStart(2,"0") + ":" + String(remaining % 60).padStart(2,"0");
      if (remaining <= 0) {
        stopCountdown();
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        clearPix(); letSleep();
        const status = overlay.querySelector(".rcpix-status");
        if (status && !status.textContent.toLowerCase().includes("confirmado")) status.textContent = "Este Pix expirou. Gere um novo Pix para realizar o pagamento.";
        overlay.querySelector(".rcpix-qr").hidden = true;
        overlay.querySelector(".rcpix-code").hidden = true;
        overlay.querySelector(".rcpix-btn").hidden = true;
        overlay.querySelector(".rcpix-retry").hidden = false;
      }
    };
    tick(); countdownTimer = setInterval(tick, 1000);
  }

  function setMode(method) {
    currentMethod = method;
    ensurePixModal();
    const boleto = method === "boleto";
    overlay.querySelector("#rcpixTitle").textContent = boleto ? "Boleto" : "Pague com Pix";
    overlay.querySelector(".rcpix-note").textContent = boleto
      ? "Copie o código e pague no app do seu banco. A confirmação leva até 3 dias úteis."
      : "Abra o aplicativo do seu banco, escolha Pix e escaneie o QR Code ou copie o código abaixo.";
    overlay.querySelector(".rcpix-help").textContent = boleto
      ? "O boleto também fica disponível em “Meus pedidos”."
      : "A confirmação é automática. Se sair do site, ligar, trocar de app ou a bateria acabar, seu Pix fica salvo: é só voltar.";
    const code = overlay.querySelector(".rcpix-code");
    code.placeholder = boleto ? "O código do boleto aparecerá aqui" : "O código Pix aparecerá aqui";
    code.setAttribute("aria-label", boleto ? "Código do boleto" : "Pix copia e cola");
    overlay.querySelector(".rcpix-btn").textContent = boleto ? "Copiar código do boleto" : "Copiar código Pix";
    overlay.querySelector(".rcpix-retry").textContent = boleto ? "Gerar outro boleto" : "Gerar outro Pix";
    overlay.querySelector(".rcpix-link").hidden = true;
  }

  function finishOrder() {
    if (pending && String(pending.id) === String(currentOrderId)) {
      if (Array.isArray(bag)) bag = [];
      try { localStorage.removeItem("rc_bag"); } catch {}
      if (typeof renderBag === "function") renderBag();
      pending = null;
      try { sessionStorage.removeItem("rc_pedido"); } catch {}
    }
  }

  function showBoleto(data) {
    const code = overlay.querySelector(".rcpix-code");
    const copy = overlay.querySelector(".rcpix-btn");
    const pdf = overlay.querySelector(".rcpix-link");
    overlay.querySelector(".rcpix-qr").hidden = true;
    const line = data.digitable_line || data.barcode || "";
    code.value = line; code.hidden = !line; copy.hidden = !line; copy.disabled = !line;
    if (/^https:/.test(data.boleto_url || "")) { pdf.href = data.boleto_url; pdf.hidden = false; }
    const due = new Date(data.date_of_expiration || "");
    setStatus("Boleto gerado." + (isNaN(due) ? "" : " Vence em " + due.toLocaleDateString("pt-BR") + "."));
    finishOrder();
  }

  function showPayment(data) {
    ensurePixModal();
    if (data.method === "boleto" || currentMethod === "boleto") {
      setMode("boleto");
      const line = data.digitable_line || data.barcode || "";
      if (["pending", "in_process"].includes(String(data.status)) && (line || data.boleto_url)) { showBoleto(data); }
      else {
        overlay.querySelector(".rcpix-qr").hidden = true;
        overlay.querySelector(".rcpix-code").hidden = true;
        overlay.querySelector(".rcpix-btn").hidden = true;
        overlay.querySelector(".rcpix-link").hidden = true;
        overlay.querySelector(".rcpix-retry").hidden = false;
        setStatus("Este boleto não foi gerado. Toque em “Gerar outro boleto” ou pague com Pix ou cartão.");
      }
      return;
    }
    const qr = overlay.querySelector(".rcpix-qr");
    const code = overlay.querySelector(".rcpix-code");
    const copy = overlay.querySelector(".rcpix-btn");
    const retry = overlay.querySelector(".rcpix-retry");
    if (data.qr_code_base64) {
      qr.src = "data:image/png;base64," + data.qr_code_base64;
      qr.hidden = false;
    }
    if (data.qr_code) {
      code.value = data.qr_code;
      copy.disabled = false;
    }
    const status = String(data.status || "pending");
    if (status === "approved") {
      stopCountdown(); overlay.querySelector(".rcpix-countdown").style.display = "none";
      setStatus("Pagamento confirmado! Seu pedido foi aprovado.");
      qr.hidden = true; code.hidden = true; copy.hidden = true; retry.hidden = true;
      if (pending && String(pending.id) === String(currentOrderId)) {   // só esvazia a sacola do pedido recém-feito
        if (Array.isArray(bag)) bag = [];
        try { localStorage.removeItem("rc_bag"); } catch {}
        if (typeof renderBag === "function") renderBag();
        pending = null;
        try { sessionStorage.removeItem("rc_pedido"); } catch {}
      }
      clearPix(); letSleep();
      if (document.hidden) document.title = "✓ Pix confirmado · Resider Company";
      if (navigator.vibrate) try { navigator.vibrate(60); } catch {}
      dispatchEvent(new Event("rc-pago"));
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (typeof toast === "function") toast("Pix confirmado! Seu pedido está pago.");
    } else if (["rejected", "cancelled"].includes(status)) {
      stopCountdown(); overlay.querySelector(".rcpix-countdown").style.display = "none";
      clearPix(); letSleep();
      setStatus("Este Pix não foi aprovado. Você pode gerar uma nova cobrança para o mesmo pedido.");
      retry.hidden = false;
    } else {
      setStatus("Aguardando pagamento… Assim que o banco confirmar, seu pedido será atualizado automaticamente.");
      retry.hidden = true;
      savePix(currentOrderId, data.date_of_expiration);
      startCountdown(data.date_of_expiration);
    }
  }

  async function callPayment(orderId, action, extra) {
    const accessToken = await token();
    const response = await fetch(window.LOJA.supabaseUrl + "/functions/v1/create-payment", {
      method: "POST",
      headers: {
        apikey: window.LOJA.supabaseKey,
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ order_id: Number(orderId), ...(action ? { action } : {}), ...(extra || {}) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const messages = {
        payment_not_configured: "O Mercado Pago ainda não está configurado no servidor.",
        payer_document_missing: "Complete o CPF nos dados da sua conta para pagar.",
        payer_address_missing: "Complete o endereço de entrega para gerar o boleto.",
        payer_email_missing: "Adicione um e-mail à sua conta para pagar.",
        order_already_paid: "Este pedido já está pago.",
        order_not_payable: "Este pedido não pode receber um novo pagamento."
      };
      throw new Error(messages[data.error] || data.message || "Não foi possível processar o pagamento.");
    }
    return data;
  }

  async function pollStatus(orderId) {
    try {
      const data = await callPayment(orderId, "status");
      if (orderId !== currentOrderId) return;
      showPayment(data);
      if (data.status === "approved" || ["rejected", "cancelled"].includes(data.status)) {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      }
    } catch {
      setStatus("Ainda estamos aguardando a confirmação do Mercado Pago. Esta tela continuará verificando.");
    }
  }

  async function startPayment(orderId, method = "pix") {
    currentOrderId = orderId;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    setMode(method);
    showModal();
    const failed = method === "boleto" ? "Falha ao gerar o boleto." : "Falha ao gerar o Pix.";
    setStatus(method === "boleto" ? "Gerando seu boleto…" : "Gerando seu Pix…");
    const qr = overlay.querySelector(".rcpix-qr");
    const code = overlay.querySelector(".rcpix-code");
    const copy = overlay.querySelector(".rcpix-btn");
    const retry = overlay.querySelector(".rcpix-retry");
    stopCountdown(); overlay.querySelector(".rcpix-countdown").style.display = "none";
    qr.hidden = true; code.hidden = false; code.value = ""; copy.hidden = false; copy.disabled = true; retry.hidden = true;
    try {
      const data = await callPayment(orderId, null, { method });
      if (orderId !== currentOrderId) return;
      if (method === "boleto") clearPix();
      showPayment(data);
      if (pollTimer) clearInterval(pollTimer);
      if (data.method !== "boleto" && data.status !== "approved" && !["rejected", "cancelled"].includes(data.status)) {
        pollTimer = setInterval(() => pollStatus(orderId), 5000);
      }
    } catch (error) {
      setStatus(error.message || failed);
      if (typeof toast === "function") toast(error.message || failed);
      retry.hidden = false;
    }
  }

  /* Cartão de crédito dentro do site: os campos são do Mercado Pago (o número não passa pela loja) */
  let cardBox = null, brick = null, sdk = null, cardOrder = null;
  function loadSdk() {
    sdk = sdk || new Promise((ok, fail) => {
      const el = make("script"); el.src = "https://sdk.mercadopago.com/js/v2";
      el.onload = ok; el.onerror = () => { sdk = null; el.remove(); fail(new Error("sdk")); };
      document.head.append(el);
    });
    return sdk;
  }
  function closeCard() {
    cardBox.classList.remove("on");
    cardOrder = null;
    try { brick && brick.unmount(); } catch {}
    brick = null;
  }
  async function payCard(orderId) {
    ensurePixModal();
    if (!cardBox) {
      cardBox = make("div", "rcpix");
      cardBox.setAttribute("role", "dialog"); cardBox.setAttribute("aria-modal", "true"); cardBox.setAttribute("aria-label", "Cartão de crédito");
      const card = make("section", "rcpix-card");
      const head = make("div", "rcpix-head");
      const x = makeClose(closeCard);
      head.append(make("h2", null, "Cartão de crédito"), x);
      const status = make("div", "rcpix-status"); const form = make("div"); form.id = "rcCardForm";
      card.append(head, status, form); cardBox.append(card); document.body.append(cardBox);
      cardBox.addEventListener("keydown", e => { if (e.key !== "Tab") e.stopPropagation(); if (e.key === "Escape") closeCard(); });
    }
    if (cardOrder !== null) closeCard();
    cardOrder = orderId;
    const status = cardBox.querySelector(".rcpix-status");
    const say = (text) => { status.textContent = text; status.hidden = !text; };
    say("Carregando…"); cardBox.classList.add("on");
    try {
      const found = await rest("orders?select=total_cents&id=eq." + Number(orderId));
      await loadSdk();
      if (cardOrder !== orderId) return;
      const mp = new window.MercadoPago(window.LOJA.mpPublicKey, { locale: "pt-BR" });
      const created = await mp.bricks().create("cardPayment", "rcCardForm", {
        initialization: { amount: found[0].total_cents / 100 },
        customization: { paymentMethods: { types: { excluded: ["debit_card"] }, maxInstallments: 12 } },
        callbacks: {
          onReady: () => say(""),
          onError: (error) => { console.error(error); },
          onSubmit: async (form) => {
            say("Processando…");
            try {
              currentOrderId = orderId;
              const data = await callPayment(orderId, null, { method: "card", card: {
                token: form.token, payment_method_id: form.payment_method_id,
                issuer_id: form.issuer_id, installments: form.installments } });
              if (["rejected", "cancelled"].includes(data.status)) throw new Error("Cartão recusado. Confira os dados ou use outro cartão.");
              closeCard(); clearPix();
              if (data.status === "approved") {
                finishOrder(); dispatchEvent(new Event("rc-pago"));
                if (typeof toast === "function") toast("Pagamento aprovado! Seu pedido está pago.");
              } else {
                finishOrder();
                if (typeof toast === "function") toast("Pagamento em análise. Acompanhe em “Meus pedidos”.");
              }
            } catch (error) {
              say(error.message || "Não foi possível processar o cartão.");
              if (typeof toast === "function") toast(error.message || "Não foi possível processar o cartão.");
              throw error;
            }
          }
        }
      });
      if (cardOrder !== orderId) { created.unmount(); return; }
      brick = created;
    } catch {
      say("Não foi possível abrir o formulário do cartão. Tente de novo.");
    }
  }

  async function redirectCard(orderId, button) {
    button.disabled = true; button.textContent = "Abrindo o Mercado Pago…";
    try {
      const response = await fetch(window.LOJA.supabaseUrl + "/functions/v1/create-checkout", {
        method: "POST",
        headers: { apikey: window.LOJA.supabaseKey, Authorization: "Bearer " + await token(), "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: Number(orderId) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.url) throw new Error(data.error === "order_already_paid" ? "Este pedido já está pago." : "Não foi possível abrir o pagamento.");
      location.assign(data.url);
    } catch (error) {
      if (typeof toast === "function") toast(error.message);
      button.disabled = false; button.textContent = "Cartão de crédito";
    }
  }

  /* Escolha da forma de pagamento */
  let chooser = null;
  function choosePayment(orderId) {
    ensurePixModal();
    if (!chooser) {
      chooser = make("div", "rcpix");
      chooser.setAttribute("role", "dialog"); chooser.setAttribute("aria-modal", "true"); chooser.setAttribute("aria-label", "Forma de pagamento");
      const card = make("section", "rcpix-card");
      const head = make("div", "rcpix-head");
      const x = makeClose(null);
      head.append(make("h2", null, "Como quer pagar?"), x);
      const pix = make("button", "rcpix-btn", "Pix"); pix.type = "button";
      const cc = make("button", "rcpix-btn", "Cartão de crédito"); cc.type = "button";
      const bol = make("button", "rcpix-btn", "Boleto"); bol.type = "button";
      card.append(head, pix, cc, bol);
      chooser.append(card); document.body.append(chooser);
      const hide = () => chooser.classList.remove("on");
      x.addEventListener("click", hide);
      chooser.addEventListener("click", e => { if (e.target === chooser) hide(); });
      document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
      pix.addEventListener("click", () => { hide(); startPayment(chooser.orderId); });
      bol.addEventListener("click", () => { hide(); startPayment(chooser.orderId, "boleto"); });
      cc.addEventListener("click", () => {
        if (window.LOJA.mpPublicKey) { hide(); payCard(chooser.orderId); }
        else redirectCard(chooser.orderId, cc);
      });
      addEventListener("pageshow", () => { cc.disabled = false; cc.textContent = "Cartão de crédito"; });
    }
    chooser.orderId = orderId;
    chooser.classList.add("on");
  }

  window.rcPagar = choosePayment;
  window.rcBoleto = (id) => startPayment(id, "boleto");

  /* Voltou da página do Mercado Pago */
  const volta = new URLSearchParams(location.search).get("checkout");
  if (volta) {
    history.replaceState(null, "", location.pathname + location.hash);
    addEventListener("load", () => {
      if (volta !== "falhou") {
        try { localStorage.removeItem("rc_bag"); sessionStorage.removeItem("rc_pedido"); } catch {}
        if (typeof bag !== "undefined") bag = [];
        if (typeof renderBag === "function") renderBag();
      }
      setTimeout(() => { if (typeof toast === "function") toast(volta === "falhou" ? "Pagamento não concluído. Tente de novo em “Meus pedidos”." : "Pagamento enviado! Acompanhe em “Meus pedidos”."); }, 800);
    });
  }

  /* Voltou ao site (ligação, app do banco, Central de Controle, notificação, tela bloqueada, app fechado):
     confere o Pix na hora, sem esperar o próximo ciclo. */
  let lastCheck = 0;
  function checkNow() {
    if (document.hidden || !currentOrderId || !pollTimer || Date.now() - lastCheck < 1500) return;
    lastCheck = Date.now(); pollStatus(currentOrderId);
    if (overlay && overlay.classList.contains("on")) keepAwake();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { document.title = document.title.replace(/^✓ Pix confirmado · /, ""); checkNow(); } });
  addEventListener("pageshow", checkNow); addEventListener("focus", checkNow); addEventListener("online", checkNow);

  /* Recarregou a página ou voltou dias depois: retoma o Pix que ainda vale */
  async function resume() {
    let saved = null; try { saved = JSON.parse(localStorage.getItem(PIX_KEY)); } catch {}
    if (!saved || !saved.id) return;
    if (!(saved.exp > Date.now()) || typeof sess === "undefined" || !sess) { if (!(saved.exp > Date.now())) clearPix(); return; }
    try {
      const data = await callPayment(saved.id, "status");
      currentOrderId = saved.id;
      if (data.method && data.method !== "pix") { clearPix(); return; }
      const st = String(data.status || "pending");
      if (st === "approved") { clearPix(); if (typeof toast === "function") toast("Seu Pix foi confirmado! Pedido pago."); dispatchEvent(new Event("rc-pago")); return; }
      if (["rejected", "cancelled"].includes(st)) { clearPix(); return; }
      setMode("pix"); showModal(); showPayment(data);
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = setInterval(() => pollStatus(saved.id), 5000);
    } catch {}
  }
  if (document.readyState === "complete") setTimeout(resume, 1200); else addEventListener("load", () => setTimeout(resume, 1200));

  const runCheckout = async (event) => {
    const button = event.target.closest("#rvOk");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (!window.LOJA || !window.LOJA.vendasAtivas) {
      if (typeof toast === "function") toast("As vendas ainda não estão abertas.");
      return;
    }
    if (!Array.isArray(bag) || !bag.length || !sess) {
      if (typeof toast === "function") toast("Entre na sua conta e confira a sacola.");
      return;
    }

    button.disabled = true;
    try {
      const body = { items: bag.map((item) => ({
        product_id: item.p.id, color: item.c, size: item.s, quantity: item.q
      })), coupon: document.getElementById("cupom")?.value.trim() || null,
        quote: window.rcFrete?.quote || null };
      const signature = sess.id + JSON.stringify(body);
      const orderId = pending?.signature === signature ? pending.id
        : await rest("rpc/create_order", { method: "POST", body }).catch((e) => {
          const known = ["Estoque insuficiente", "Cupom invalido", "Produto indisponivel", "Complete os dados de entrega", "Muitos pedidos aguardando pagamento", "Calcule o frete novamente"]
            .find((m) => JSON.stringify([e.message, e.data, e.body]).includes(m));
          throw new Error(known ? known.replace("invalido", "inválido").replace("indisponivel", "indisponível") : "Não foi possível registrar o pedido agora.");
        });
      pending = { signature, id: orderId };
      try { sessionStorage.setItem("rc_pedido", JSON.stringify(pending)); } catch {}
      choosePayment(orderId);
    } catch (error) {
      if (typeof toast === "function") toast(error.message || "Falha ao iniciar pagamento.");
    } finally {
      button.disabled = false;
    }
  };

  document.addEventListener("click", (event) => {
    if (event.target.closest("#rvOk")) runCheckout(event);
  }, true);
})();
