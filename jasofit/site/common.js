(function(){
  var C = window.JF || {}, B = window.JF_BASE || "./";
  var h = document.getElementById("hdr");
  if (h) h.innerHTML = '<header class="top"><div class="wrap"><a class="logo" href="' + B + '">자소서<b>핏</b></a><nav><a href="' + B + '">AI 작성·첨삭</a><a href="' + B + 'counter.html">글자수 세기</a><a href="' + B + 'check.html">문장 점검</a><a href="' + B + 'guide/">작성 가이드</a><a href="' + B + '#pricing">요금</a></nav></div></header>';
  var f = document.getElementById("ftr");
  if (f) f.innerHTML = '<footer><div class="wrap"><a href="' + B + 'terms.html">이용약관</a><a href="' + B + 'privacy.html">개인정보처리방침</a><a href="' + B + 'refund.html">환불정책</a>' +
    (C.contactEmail ? '<a href="mailto:' + C.contactEmail + '">문의</a>' : '') +
    '<p>© ' + new Date().getFullYear() + ' 자소서핏. AI가 생성한 문장은 반드시 본인이 검토·수정한 뒤 제출하세요.</p></div></footer>';
  if (C.gaId) {
    var s = document.createElement("script"); s.async = 1; s.src = "https://www.googletagmanager.com/gtag/js?id=" + C.gaId; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function(){ dataLayer.push(arguments); }; gtag("js", new Date()); gtag("config", C.gaId);
  }
})();
function jfCount(s){ s = (s||"").replace(/\r/g,""); var all=[...s].length, ns=[...s.replace(/\s/g,"")].length, bytes=0;
  for (var ch of s){ var c=ch.codePointAt(0); bytes += c===10?2:(c<128?1:2); } // 잡코리아·사람인식 (한글 2byte, 줄바꿈 2byte)
  var utf8 = new TextEncoder().encode(s).length;
  return {all:all, ns:ns, bytes:bytes, utf8:utf8}; }
