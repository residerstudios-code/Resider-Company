/* Liquid Glass: alinha o raio de luz replicado dentro de cada card de lavagem
   com o raio fixo do fundo (body::before), pra lente entortar o raio no lugar certo. */
(function(){
  var cards=document.querySelectorAll('.cuidados li');
  if(!cards.length)return;
  var DIRX=0.9063,DIRY=0.4226; /* direcao do degradê de 115deg do fundo */
  var ticking=false;
  function update(){
    ticking=false;
    var vw=window.innerWidth,vh=window.innerHeight;
    /* comprimento da linha do degradê do body::before (180vw x 140vh) */
    var L=DIRX*1.8*vw+DIRY*1.4*vh;
    var peak=-0.0005*L; /* pico do raio: parada de 49.95% */
    var rayw=(0.009*L/36).toFixed(3); /* largura do raio igual a do fundo */
    for(var i=0;i<cards.length;i++){
      var r=cards[i].getBoundingClientRect();
      if(r.bottom<-80||r.top>vh+80)continue;
      var cx=r.left+r.width/2-vw/2,cy=r.top+r.height/2-vh/2;
      var s=cx*DIRX+cy*DIRY;
      cards[i].style.setProperty('--ray',(peak-s).toFixed(1)+'px');
      cards[i].style.setProperty('--rayw',rayw);
    }
  }
  function request(){
    if(!ticking){ticking=true;requestAnimationFrame(update);}
  }
  document.documentElement.classList.add('glass-on');
  window.addEventListener('scroll',request,{passive:true});
  window.addEventListener('resize',request);
  update();
})();
