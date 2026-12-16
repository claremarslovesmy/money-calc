(function(){
  var S=window.SITE;
  var nav=[["salary.html","연봉 실수령액"],["loan.html","대출 이자"],["severance.html","퇴직금"],["savings.html","적금 이자"]];
  document.write('<header><div class="in"><a class="logo" href="index.html">💰 '+S.name+'</a><nav>'+nav.map(function(n){return '<a href="'+n[0]+'">'+n[1]+'</a>'}).join("")+'</nav></div></header>');
  if(S.adsenseClient){var s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";s.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+S.adsenseClient;document.head.appendChild(s);}
  if(S.gaId){var g=document.createElement("script");g.async=true;g.src="https://www.googletagmanager.com/gtag/js?id="+S.gaId;document.head.appendChild(g);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag("js",new Date());gtag("config",S.gaId);}
  window.addEventListener("DOMContentLoaded",function(){
    document.querySelectorAll(".ad").forEach(function(el){
      if(!S.adsenseClient){el.style.display="none";return;}
      el.innerHTML='<ins class="adsbygoogle" style="display:block" data-ad-client="'+S.adsenseClient+'" data-ad-format="auto" data-full-width-responsive="true"></ins>';
      (window.adsbygoogle=window.adsbygoogle||[]).push({});
    });
    var f=document.createElement("footer");
    f.innerHTML='© '+new Date().getFullYear()+' '+S.name+' · <a href="about.html">소개</a> · <a href="privacy.html">개인정보처리방침</a><br>계산 결과는 참고용 추정치이며 실제 금액과 다를 수 있습니다.';
    document.body.appendChild(f);
    // 숫자 입력칸에 천 단위 쉼표
    document.querySelectorAll("input[data-money]").forEach(function(i){i.addEventListener("input",function(){var v=i.value.replace(/[^0-9]/g,"");i.value=v?Number(v).toLocaleString("ko-KR"):""})});
  });
  window.num=function(id){return Number(String(document.getElementById(id).value).replace(/[^0-9.]/g,""))||0};
  window.won=function(n){return Math.round(n).toLocaleString("ko-KR")+"원"};
})();
