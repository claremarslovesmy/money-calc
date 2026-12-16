(function(){
  var S=window.SHOP, P=S.products;
  function won(n){return n.toLocaleString("ko-KR")+"원"}
  window.addEventListener("DOMContentLoaded",function(){
    var anyLive=false;
    document.querySelectorAll("[data-price]").forEach(function(el){
      var p=P[el.dataset.price]; var h=won(p.price);
      if(p.was) h+='<s>'+won(p.was)+'</s><em>'+Math.round((1-p.price/p.was)*100)+'% 할인</em>';
      el.innerHTML=h;
    });
    document.querySelectorAll("[data-buy]").forEach(function(a){
      var p=P[a.dataset.buy];
      if(p.buyUrl){anyLive=true;a.href=p.buyUrl;a.classList.add("gumroad-button");a.textContent=a.dataset.label||"구매하기";}
      else{a.classList.add("off");a.removeAttribute("href");a.textContent="곧 판매 시작";a.title="판매 준비 중입니다. 무료 샘플을 먼저 받아 보세요.";}
    });
    if(anyLive){var s=document.createElement("script");s.src="https://gumroad.com/js/gumroad.js";s.async=true;document.body.appendChild(s);}
    var y=document.getElementById("yr"); if(y) y.textContent=new Date().getFullYear();
  });
})();
