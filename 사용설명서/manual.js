/* tools/build-manual.js が作る（説明書の目次の強調と、画像の拡大） */
(function(){
  if (window.__manualReady) return;
  window.__manualReady = true;
  var links=[].slice.call(document.querySelectorAll('nav a'));
  var heads=links.map(function(a){return document.getElementById(decodeURIComponent(a.hash.slice(1)));});
  function mark(){var y=window.scrollY+80,cur=0;heads.forEach(function(h,i){if(h&&h.offsetTop<=y)cur=i;});links.forEach(function(a,i){a.classList.toggle('active',i===cur);});}
  window.addEventListener('scroll',mark,{passive:true});mark();
  document.addEventListener('click',function(e){
    var img=e.target.closest('figure img');
    if(img){var z=document.createElement('div');z.className='zoom';var c=img.cloneNode();z.appendChild(c);z.onclick=function(){z.remove();};document.body.appendChild(z);return;}
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){var z=document.querySelector('.zoom');if(z)z.remove();}});
})();
