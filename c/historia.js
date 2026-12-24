const io=new IntersectionObserver(es=>{for(const e of es){if(e.isIntersecting){e.target.classList.add('visivel');io.unobserve(e.target)}}},{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
