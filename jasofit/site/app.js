(function(){
  var C = window.JF, mode = "write", last = "", $ = function(id){ return document.getElementById(id); };
  var LBL = { write: "AI로 작성하기", revise: "AI 첨삭 받기", interview: "예상질문 뽑기" };
  // 입력값 기억
  ["company","role","question","limit","experiences","draft","posting"].forEach(function(k){
    var v = localStorage.getItem("jf_"+k); if (v) $(k).value = v;
    $(k).addEventListener("input", function(){ localStorage.setItem("jf_"+k, $(k).value); if (k==="draft") dc(); });
  });
  function dc(){ var c = jfCount($("draft").value); $("draftCount").textContent = c.all ? ("공백 포함 " + c.all + "자 · 공백 제외 " + c.ns + "자") : ""; }
  dc();
  document.querySelectorAll(".tab").forEach(function(t){
    t.onclick = function(){
      document.querySelectorAll(".tab").forEach(function(x){ x.classList.remove("on"); }); t.classList.add("on");
      mode = t.dataset.mode;
      document.querySelectorAll(".m-write,.m-revise,.m-interview").forEach(function(el){ el.classList.toggle("hide", !el.classList.contains("m-"+mode)); });
      $("go").textContent = LBL[mode];
    };
  });
  // 요금·결제
  document.querySelectorAll(".fl").forEach(function(e){ e.textContent = C.freeLimit; });
  document.querySelectorAll(".pl").forEach(function(e){ e.textContent = C.proLimit; });
  $("price").textContent = C.price;
  $("price7").textContent = C.price7 || "4,900원";
  if (C.checkoutUrl7) $("buy7").href = C.checkoutUrl7; else $("weekPlan").classList.add("hide");
  if ($("posting").value) $("postBox").open = true;
  if (C.checkoutUrl) $("buy").href = C.checkoutUrl; else { $("buy").textContent = "오픈 준비 중"; $("buy").removeAttribute("href"); $("buy").style.opacity = .6; }
  var lic = localStorage.getItem("jf_lic") || ""; $("lic").value = lic;
  $("licSave").onclick = function(){ lic = $("lic").value.trim(); localStorage.setItem("jf_lic", lic); status(true); };

  function api(body){
    var h = { "content-type": "application/json" }; if (lic) h["x-license-key"] = lic;
    return fetch(C.api, { method: "POST", headers: h, body: JSON.stringify(body) }).then(function(r){ return r.json().then(function(j){ j._s = r.status; return j; }); });
  }
  function showQuota(j){
    if (!j || j.used == null) return;
    $("quota").textContent = j.plan === "pro" ? ("프로 이용 중 · 이번 달 " + j.used + "/" + j.limit + "회 사용") : ("무료 · 오늘 " + j.used + "/" + j.limit + "회 사용");
  }
  function status(fromBtn){
    api({ mode: "status" }).then(function(j){
      showQuota(j);
      if (fromBtn) $("licMsg").textContent = j.plan === "pro" ? "✅ 프로 이용권이 적용되었습니다." : ("⚠️ " + (j.error || "이용권을 확인할 수 없습니다."));
    }).catch(function(){});
  }
  status(false);

  function esc(s){ return s.replace(/[&<>]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c]; }); }
  function render(text){
    var html = esc(text).replace(/\n?===\s*(.+?)\s*===\n?/g, "<h3>$1</h3>");
    $("out").innerHTML = html;
  }
  $("f").onsubmit = function(e){
    e.preventDefault();
    var body = { mode: mode, company: $("company").value, role: $("role").value, question: $("question").value,
      limit: +$("limit").value || 0, withSpaces: document.querySelector("input[name=sp]:checked").value === "1",
      experiences: $("experiences").value, draft: $("draft").value, posting: $("posting").value };
    $("err").classList.add("hide"); $("go").disabled = true;
    $("go").innerHTML = '<span class="spin"></span>AI가 작성 중입니다 (20~60초)';
    api(body).then(function(j){
      if (j.error){ $("err").innerHTML = esc(j.error) + (j.code === "quota" && C.checkoutUrl ? ' <a href="#pricing">프로 이용권 보기 →</a>' : ""); $("err").classList.remove("hide"); return; }
      last = j.text; render(j.text); $("result").classList.remove("hide");
      $("counts").innerHTML = j.chars ? ("<span>공백 포함 <b>" + j.chars.withSpaces + "</b>자</span><span>공백 제외 <b>" + j.chars.noSpaces + "</b>자</span>" + (body.limit ? "<span>제한 " + body.limit + "자 (" + (body.withSpaces ? "공백 포함" : "공백 제외") + ")</span>" : "")) : "";
      showQuota(j);
      $("result").scrollIntoView({ behavior: "smooth" });
      if (window.gtag) gtag("event", "generate", { mode: mode, plan: j.plan });
    }).catch(function(){ $("err").textContent = "네트워크 오류입니다. 잠시 후 다시 시도해 주세요."; $("err").classList.remove("hide"); })
    .finally(function(){ $("go").disabled = false; $("go").textContent = LBL[mode]; });
  };
  $("copy").onclick = function(){
    var t = last; if (t.indexOf("===수정본===") > -1) t = t.split("===수정본===").pop(); t = t.split("===공고 키워드 매칭===")[0].trim();
    navigator.clipboard.writeText(t).then(function(){ $("copy").textContent = "복사됨 ✓"; setTimeout(function(){ $("copy").textContent = "복사"; }, 1500); });
  };
})();
