(function(){
  var S=window.SITE;
  var nav=[["salary.html","연봉 실수령액"],["loan.html","대출 이자"],["severance.html","퇴직금"],["savings.html","적금 이자"],["hourly.html","시급·주휴"],["rent.html","전월세"],["invest.html","복리 투자"]];
  document.write('<header><div class="in"><a class="logo" href="index.html">💰 '+S.name+'</a><nav>'+nav.map(function(n){return '<a href="'+n[0]+'">'+n[1]+'</a>'}).join("")+'</nav></div></header>');
  if(S.adsenseClient){var s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";s.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+S.adsenseClient;document.head.appendChild(s);}
  if(S.gaId){var g=document.createElement("script");g.async=true;g.src="https://www.googletagmanager.com/gtag/js?id="+S.gaId;document.head.appendChild(g);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag("js",new Date());gtag("config",S.gaId);}
  window.addEventListener("DOMContentLoaded",function(){
    document.querySelectorAll(".ad").forEach(function(el){
      if(!S.adsenseClient){el.style.display="none";return;}
      el.innerHTML='<ins class="adsbygoogle" style="display:block" data-ad-client="'+S.adsenseClient+'" data-ad-format="auto" data-full-width-responsive="true"></ins>';
      (window.adsbygoogle=window.adsbygoogle||[]).push({});
    });
    // 제휴 링크 박스
    document.querySelectorAll("[data-aff]").forEach(function(el){
      var list=((S.affiliates||{})[el.getAttribute("data-aff")]||[]).filter(function(a){return a.url});
      if(!list.length){el.style.display="none";return;}
      el.className="card aff";el.innerHTML='<b>추천</b>'+list.map(function(a){return '<a rel="sponsored nofollow noopener" target="_blank" href="'+a.url+'">'+a.title+' →</a>'}).join("")+'<div class="note">이 링크를 통해 구매하시면 사이트 운영에 도움이 되는 소정의 수수료를 받을 수 있습니다.</div>';
    });
    // 상품 홍보 박스
    document.querySelectorAll("[data-promo]").forEach(function(el){
      if(!S.productUrl){el.style.display="none";return;}
      el.className="card promo";el.innerHTML='<b>📊 2027 재테크 엑셀 템플릿</b><p>가계부, 대출 상환표, 연봉 실수령액, 적금 목표를 한 파일로 관리하세요. 숫자만 넣으면 자동 계산됩니다.</p><a class="btn" target="_blank" rel="noopener" href="'+S.productUrl+'">자세히 보기</a>';
    });
    // 토스 미니앱 안내 (검색 유입 유도)
    var ta=(S.tossApps||[]).filter(function(a){return a.live});
    if(ta.length){
      var box=document.createElement("div");box.className="card toss-apps";
      box.innerHTML='<b>📱 토스 미니앱으로도 만나 보세요</b>'+ta.map(function(a){return '<p><strong>'+a.name+'</strong> · '+a.desc+'<br><span class="note">\'토스\'에서 \''+a.name+'\''+((a.name.charCodeAt(a.name.length-1)-44032)%28?'을':'를')+' 검색해보세요.</span></p>'}).join("");
      (document.querySelector("main")||document.body).appendChild(box);
    }
    var f=document.createElement("footer");
    f.innerHTML='© '+new Date().getFullYear()+' '+S.name+' · <a href="about.html">소개</a> · <a href="privacy.html">개인정보처리방침</a><br>계산 결과는 참고용 추정치이며 실제 금액과 다를 수 있습니다.';
    document.body.appendChild(f);
    // 숫자 입력칸에 천 단위 쉼표
    document.querySelectorAll("input[data-money]").forEach(function(i){i.addEventListener("input",function(){var v=i.value.replace(/[^0-9]/g,"");i.value=v?Number(v).toLocaleString("ko-KR"):""})});
  });
  window.num=function(id){return Number(String(document.getElementById(id).value).replace(/[^0-9.]/g,""))||0};
  window.won=function(n){return Math.round(n).toLocaleString("ko-KR")+"원"};
})();
