// 알림 메일 발송. Resend API를 쓴다 (무료 한도: 월 3,000통, 하루 100통).
// 하루 한도를 넘기지 않도록 자체 상한을 두고, 넘으면 다음 점검 때 다시 보내도록 실패로 돌려준다.
export function createResendNotifier({ apiKey, from, dailyCap = 90, fetchImpl = fetch, now = () => new Date() }) {
  let day = '';
  let sentToday = 0;
  return async function notify(to, { subject, text }) {
    const today = now().toISOString().slice(0, 10);
    if (today !== day) { day = today; sentToday = 0; }
    if (sentToday >= dailyCap) throw new Error('오늘 메일 발송 한도에 도달했습니다.');
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
    if (!res.ok) throw new Error(`메일 발송 실패 (${res.status})`);
    sentToday++;
  };
}
