/* Cenário por peça atrás do carrossel: a camada segue o nome mostrado no topo (#hLabel) */
(function(){
  var hero=document.getElementById('hero'),label=document.getElementById('hLabel');
  if(!hero||!label)return;
  var cenas={'Casbah':'casbah','Copista':'copista','1936':'oliva'};
  Object.keys(cenas).forEach(function(n){
    var d=document.createElement('div');d.className='cena cena-'+cenas[n];d.setAttribute('aria-hidden','true');
    hero.insertBefore(d,hero.firstChild);
  });
  function atualizar(){
    var c=cenas[label.textContent.trim()];
    if(c)hero.setAttribute('data-cena',c);else hero.removeAttribute('data-cena');
  }
  new MutationObserver(atualizar).observe(label,{childList:true,characterData:true,subtree:true});
  atualizar();
})();
