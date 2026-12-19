/* "Solicitar versão para computador" no celular: o navegador se apresenta como computador,
   mas a tela continua estreita. Nesse caso, desenha o site com 1280px de largura (layout do PC). */
(function(){try{
  var ua=navigator.userAgent||'',tp=navigator.maxTouchPoints||0,sw=Math.min(screen.width,screen.height);
  var pedeuPC=tp>0&&sw<600&&!/Mobile|Android|iPhone|iPod/.test(ua);
  if(!pedeuPC)return;
  var m=document.querySelector('meta[name=viewport]');
  if(m)m.setAttribute('content','width=1280');
  document.documentElement.classList.add('modo-pc');
}catch(e){}})();
