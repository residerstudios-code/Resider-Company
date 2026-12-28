/* Preço e "Ver peça" embaixo da camiseta que está na frente do carrossel */
addEventListener('DOMContentLoaded',()=>{
  const hero=document.getElementById('hero'),label=document.getElementById('hLabel');
  if(!hero||!label||typeof P==='undefined')return;
  const box=document.createElement('div');box.className='vit';
  const info=document.createElement('p'),preco=document.createElement('span'),ver=document.createElement('button');
  ver.type='button';ver.textContent='Ver peça';
  box.append(info,ver);hero.append(box);
  const atualiza=()=>{
    const nome=label.textContent.trim(),p=P.find(x=>x.n===nome||x.g===nome);
    info.textContent=nome;
    if(p){preco.textContent=p.price.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});info.append(preco)}
  };
  new MutationObserver(atualiza).observe(label,{childList:true,characterData:true,subtree:true});
  atualiza();
  ver.addEventListener('click',()=>{const front=document.querySelector('#stage .front')||document.querySelector('#stage > *');if(front)front.click()});
});
