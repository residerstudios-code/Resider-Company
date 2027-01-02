// Resider: pre-lancamento publico, site normal so com senha (Cloudflare Workers).
// A senha NAO esta aqui: so o hash PBKDF2 dela e o hash do cookie.
const SALT_B64 = "gqZMVKCCff1BPQYkLuB57w==";
const HASH_B64 = "O5zW/D5Zkxc8A4t+wt83zzGIiygmlFhdPsh9T1QdHPs=";
const ITERATIONS = 100000;
const COOKIE_HASH = "2d9c5d0a85e6720943237de0b51f390428b8d6d4de4fe55a4c8c0112eb279185";
const COOKIE_SALT_B64 = "rXLAvYFZ+r2+KbiS4wobVw==";
const COOKIE = "resider_acesso";
// html_handling auto-trailing-slash redireciona /privacidade.html -> /privacidade/
// (e /pre-lancamento.html -> /pre-lancamento/); liberar tambem as formas limpas.
const PUBLICO = /^\/(pre-lancamento(\.html|\/)?|privacidade(\.html|\/)?|paginas\.css|loja\.js|robots\.txt|sitemap\.xml|img\/(pre-20261227-[^/]+|icone-resider-marinho-v4-[^/]+|favicon-v4\.ico))$/;

function b64bytes(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
function igual(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;}
async function sha256hex(s){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function derivar(senha,saltB64){
  const chave=await crypto.subtle.importKey("raw",new TextEncoder().encode(senha),"PBKDF2",false,["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:b64bytes(saltB64),iterations:ITERATIONS},chave,256));
}
async function senhaOk(senha){
  return igual(await derivar(senha,SALT_B64),b64bytes(HASH_B64));
}
function paginaLogin(erro){
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>RESIDER COMPANY</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07182e;color:#f7f5ef;font-family:Georgia,serif}main{width:min(88vw,380px);box-sizing:border-box;padding:36px 28px;border:1px solid #f7f5ef26;background:#0b2140;border-radius:24px;text-align:left}h1{font-size:13px;letter-spacing:.3em;margin:0}p{opacity:.7;font-size:14px}input,button{width:100%;box-sizing:border-box;padding:16px;border-radius:999px;font-size:16px;margin-top:12px}input{border:1px solid #ffffff55;background:transparent;color:#fff}button{border:0;background:#f7f5ef;color:#07182e;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;cursor:pointer}.erro{color:#ffb3b3;opacity:1}</style></head><body><main><h1>RESIDER COMPANY</h1><p>Drop 01 em breve.</p>${erro?'<p class="erro">Senha incorreta.</p>':''}<form method="post" action="/entrar"><input type="password" name="senha" autocomplete="current-password" placeholder="Senha" required autofocus><button type="submit">Entrar</button></form></main></body></html>`;
  return new Response(html,{status:erro?401:200,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}
async function handle(request,env){
  const next=()=>env.ASSETS.fetch(request);
  const url=new URL(request.url);
  const path=url.pathname;
  if(path==="/entrar"){
    if(request.method==="GET")return paginaLogin(false);
    if(request.method==="POST"){
      // forca bruta: 5 tentativas por minuto por IP
      if(env.LIMITE_SENHA){
        const {success}=await env.LIMITE_SENHA.limit({key:request.headers.get("cf-connecting-ip")||"sem-ip"});
        if(!success)return new Response("Muitas tentativas. Aguarde 1 minuto.",{status:429,headers:{"retry-after":"60","cache-control":"no-store","content-type":"text/plain; charset=utf-8"}});
      }
      const form=await request.formData().catch(()=>null);
      const senha=form?String(form.get("senha")||""):"";
      if(senha&&await senhaOk(senha)){
        const bits=await derivar(senha,COOKIE_SALT_B64);
        const valor=btoa(String.fromCharCode(...bits)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
        return new Response(null,{status:303,headers:{location:"/","set-cookie":`${COOKIE}=${valor}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,"cache-control":"no-store"}});
      }
      return paginaLogin(true);
    }
  }
  if(path==="/sair"){
    return new Response(null,{status:303,headers:{location:"/","set-cookie":`${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,"cache-control":"no-store"}});
  }
  const cookies=request.headers.get("cookie")||"";
  const m=cookies.match(new RegExp("(?:^|;\\s*)"+COOKIE+"=([^;]+)"));
  const logado=m&&(await sha256hex(decodeURIComponent(m[1])))===COOKIE_HASH;
  if(logado){
    const r=await next();
    const h=new Headers(r.headers);h.set("cache-control","private, no-store");h.append("vary","Cookie");
    return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
  }
  if(path==="/"||path==="/index.html"){
    const alvo=new URL(url);alvo.pathname="/pre-lancamento.html";alvo.search="";
    const r=await env.ASSETS.fetch(new Request(alvo,{method:"GET",headers:request.headers}));
    const h=new Headers(r.headers);h.set("cache-control","public, max-age=0, must-revalidate");h.append("vary","Cookie");
    return new Response(r.body,{status:200,headers:h});
  }
  if(PUBLICO.test(path))return next();
  if(request.method==="GET"&&(request.headers.get("accept")||"").includes("text/html")){
    return Response.redirect(new URL("/",url),302);
  }
  return new Response("Em breve.",{status:401,headers:{"cache-control":"no-store","x-robots-tag":"noindex, nofollow"}});
}

export default { fetch(request,env){ return handle(request,env); } };
