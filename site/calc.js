// 순수 계산 함수 (브라우저와 테스트에서 공용)
(function(root){
  var C={};
  C.earnedDeduction=function(g){var d;if(g<=5e6)d=g*0.7;else if(g<=15e6)d=3.5e6+(g-5e6)*0.4;else if(g<=45e6)d=7.5e6+(g-15e6)*0.15;else if(g<=1e8)d=12e6+(g-45e6)*0.05;else d=14.75e6+(g-1e8)*0.02;return Math.min(d,2e7)};
  C.incomeTax=function(b){if(b<=0)return 0;var t=[[14e6,.06,0],[5e7,.15,1.26e6],[8.8e7,.24,5.76e6],[1.5e8,.35,15.44e6],[3e8,.38,19.94e6],[5e8,.40,25.94e6],[1e9,.42,35.94e6],[Infinity,.45,65.94e6]];for(var i=0;i<t.length;i++)if(b<=t[i][0])return b*t[i][1]-t[i][2]};
  C.earnedCredit=function(tax,g){var c=tax<=1.3e6?tax*0.55:715000+(tax-1.3e6)*0.3;var lim;if(g<=33e6)lim=740000;else if(g<=7e7)lim=Math.max(740000-(g-33e6)*0.008,660000);else if(g<=1.2e8)lim=Math.max(660000-(g-7e7)*0.5,500000);else lim=Math.max(500000-(g-1.2e8)*0.5,200000);return Math.min(c,lim)};
  C.childCredit=function(n){if(n<=0)return 0;if(n==1)return 250000;return 550000+(n-2)*400000};
  // 연봉 실수령액
  C.salary=function(o,R){
    var annual=o.annual, nonTaxM=o.nonTaxMonthly||0, people=Math.max(1,o.dependents||1), kids=o.children||0;
    var monthly=annual/12, base=Math.max(0,monthly-nonTaxM), gross=base*12;
    var pb=Math.min(Math.max(base,R.pensionFloor),R.pensionCap);
    var pension=Math.floor(pb*R.pension/10)*10;
    var health=Math.floor(base*R.health/10)*10;
    var ltc=Math.floor(health*R.ltcOfHealth/10)*10;
    var emp=Math.floor(base*R.employment/10)*10;
    var ins=(pension+health+ltc+emp)*12;
    var earned=gross-C.earnedDeduction(gross);
    var taxBase=Math.max(0,earned-people*1.5e6-ins);
    var calc=C.incomeTax(taxBase);
    var tax=Math.max(0,calc-C.earnedCredit(calc,gross)-130000-C.childCredit(kids));
    var itax=Math.floor(tax/12/10)*10, ltax=Math.floor(itax*0.1/10)*10;
    var ded=pension+health+ltc+emp+itax+ltax;
    return {monthly:monthly,pension:pension,health:health,ltc:ltc,emp:emp,incomeTax:itax,localTax:ltax,deductions:ded,net:monthly-ded,netAnnual:(monthly-ded)*12};
  };
  // 대출 상환 스케줄
  C.loan=function(P,ratePct,months,method){
    var r=ratePct/100/12,rows=[],bal=P,total=0;
    for(var k=1;k<=months;k++){
      var interest=bal*r,principal,pay;
      if(method==="equal"){pay=r?P*r*Math.pow(1+r,months)/(Math.pow(1+r,months)-1):P/months;principal=pay-interest}
      else if(method==="principal"){principal=P/months;pay=principal+interest}
      else {principal=k===months?bal:0;pay=principal+interest}
      bal=Math.max(0,bal-principal);total+=interest;rows.push({n:k,pay:pay,principal:principal,interest:interest,balance:bal});
    }
    return {rows:rows,totalInterest:total,totalPay:P+total,firstPay:rows[0]?rows[0].pay:0};
  };
  // 퇴직금
  C.severance=function(o){
    var s=new Date(o.start),e=new Date(o.end);var days=Math.round((e-s)/864e5)+1;
    var p=new Date(e);p.setMonth(p.getMonth()-3);var d3=Math.round((e-p)/864e5);
    var wage3=o.monthly*3+(o.bonus||0)*3/12+(o.leavePay||0)*3/12;
    var avg=wage3/d3;
    return {days:days,eligible:days>=365,avgDaily:avg,amount:days>=365?avg*30*days/365:0};
  };
  // 적금/예금
  C.savings=function(o,R){
    var r=o.ratePct/100,n=o.months,principal,interest;
    if(o.type==="deposit"){principal=o.amount;interest=o.compound?o.amount*(Math.pow(1+r/12,n)-1):o.amount*r*n/12}
    else{principal=o.amount*n;interest=o.compound?(function(){var s=0;for(var k=1;k<=n;k++)s+=o.amount*(Math.pow(1+r/12,n-k+1)-1);return s})():o.amount*r/12*n*(n+1)/2}
    var tax=o.taxFree?0:Math.floor(interest*R.interestTax/10)*10;
    return {principal:principal,interest:interest,tax:tax,total:principal+interest-tax};
  };
  // 시급·주휴수당
  C.hourly=function(o){var h=Math.min(o.weeklyHours,40);var holiday=o.weeklyHours>=15?h/40*8*o.wage:0;var weekly=o.wage*o.weeklyHours+holiday;var holH=o.weeklyHours>=15?h/40*8:0;var mh=Math.round((o.weeklyHours+holH)*365/7/12);return {holidayPay:holiday,weekly:weekly,monthlyHours:mh,monthly:mh*o.wage,annual:mh*o.wage*12};};
  // 전월세 전환
  C.rent=function(o){var r=o.ratePct/100;return {toMonthly:Math.max(0,o.jeonse-o.deposit)*r/12,toJeonse:o.deposit+o.monthlyRent*12/r};};
  // 복리 투자
  C.invest=function(o){var r=o.ratePct/100/12,n=o.years*12,bal=o.initial,rows=[];for(var k=1;k<=n;k++){bal=bal*(1+r)+o.monthly;if(k%12===0)rows.push({year:k/12,paid:o.initial+o.monthly*k,balance:bal})}var paid=o.initial+o.monthly*n;return {balance:bal,paid:paid,gain:bal-paid,rows:rows};};
  if(typeof module!=="undefined")module.exports=C;else root.CALC=C;
})(this);
