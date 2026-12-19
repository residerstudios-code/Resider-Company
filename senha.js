/* Barra senhas que já vazaram (Have I Been Pwned). Só os 5 primeiros caracteres do hash SHA-1 saem do navegador; a senha nunca é enviada.
   Se o serviço estiver fora do ar, o cadastro segue normal (não trava a loja). */
window.senhaVazada=async function(p){
  try{
    const b=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(p));
    const h=Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
    const r=await fetch('https://api.pwnedpasswords.com/range/'+h.slice(0,5),{headers:{'Add-Padding':'true'},referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)});
    if(!r.ok)return false;
    const t=await r.text(),suf=h.slice(5);
    return t.split('\n').some(l=>{const [s,n]=l.trim().split(':');return s===suf&&Number(n)>0});
  }catch(e){return false}
};
