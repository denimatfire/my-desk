// @ts-nocheck
// My Desk: daily reminders (Supabase Edge Function). Paste this whole file as the function code.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

// My Desk reminder rules. Pure functions: given your saved data and today's date,
// work out what to tell you. Mirrors the app's own due-date logic.
const pad = n => String(n).padStart(2, '0');
const toStr = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addDays = (s,n) => { const d = parse(s); d.setDate(d.getDate()+n); return toStr(d); };
const diff = (a,b) => Math.round((parse(a) - parse(b)) / 86400000);
const daysIn = (y,m) => new Date(y, m+1, 0).getDate();
const monthKey = s => s.slice(0,7);
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WDS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmt = s => { const d = parse(s); return `${WDS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const SCHED = { daily:[0,1,2,3,4,5,6], weekdays:[1,2,3,4,5], weekends:[0,6], mwf:[1,3,5], tts:[2,4,6] };

function moneyFn(cur){ return n => (cur||'') + Number(n||0).toLocaleString(cur === '₹' ? 'en-IN' : 'en-US', { maximumFractionDigits: 0 }); }
function billPaid(b){ if (!b) return 0; if (Array.isArray(b.payments) && b.payments.length) return b.payments.reduce((s,x)=>s+(Number(x.amt)||0),0); return b.paidOn ? (Number(b.amount)||0) : 0; }
function billPending(b){ if (!b || b.paidOn) return 0; return Math.max(0, (Number(b.amount)||0) - billPaid(b)); }
function cycleShadowed(c, key){
  const y = Number(key.slice(0,4)), m = Number(key.slice(5))-1; const pk = monthKey(toStr(new Date(y, m-1, 1)));
  const pb = (c.bills||{})[pk]; const b = (c.bills||{})[key];
  if (b && (Number(b.amount)>0 || (b.payments||[]).length)) return false;
  return !!(pb && pb.due && !pb.skipped && monthKey(pb.due) >= key);
}
function cardDue(c, today){
  const now = parse(today); const y = now.getFullYear(), m = now.getMonth();
  for (let i = -1; i < 3; i++){
    const dt = new Date(y, m+i, 1);
    const day = Math.min(Number(c.dueDay)||1, daysIn(dt.getFullYear(), dt.getMonth()));
    const key = monthKey(toStr(dt)); const bill = (c.bills||{})[key];
    if (bill && bill.skipped) continue;
    if (cycleShadowed(c, key)) continue;
    const due = (bill && bill.due) || toStr(new Date(dt.getFullYear(), dt.getMonth(), day));
    if (i === -1){ if (bill && bill.amount && !bill.paidOn) return {due,key,bill}; continue; }
    if (!bill || !bill.paidOn) return {due,key,bill:bill||null};
  }
  return null;
}
function premStatus(p, t){
  const g = Math.max(0, Number(p.graceDays)||0); const due = p.nextDue; const end = addDays(due, g);
  if (due >= t) return {state:'upcoming', due, end, g};
  if (g && end >= t) return {state:'grace', due, end, g, left: diff(end, t)};
  return {state:'lapsed', due, end, g};
}
const when = (d, t) => { const n = diff(d, t); return n < 0 ? `overdue ${-n} day${n===-1?'':'s'}` : n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : `due ${fmt(d)}`; };

/* Morning summary: what needs you today or soon. Returns null when there is nothing to say. */
function morningDigest(data, today){
  const st = data.settings || {}; const money = moneyFn(st.currency || '₹');
  const cardWin = Number(st.cardRemind) || 5, win = Number(st.remindDays) || 5;
  const lines = []; // [urgency, text]
  for (const c of data.cards || []){
    const d = cardDue(c, today); if (!d) continue; const n = diff(d.due, today); if (n > cardWin) continue;
    const has = d.bill && Number(d.bill.amount) > 0;
    if (has && d.bill.zero) continue;
    const amt = has ? money(billPending(d.bill)) : 'bill not added';
    lines.push([n, `💳 ${c.name}: ${amt}, ${when(d.due, today)}`]);
  }
  for (const p of data.premiums || []){
    if (!p.nextDue) continue; const s = premStatus(p, today); const n = diff(p.nextDue, today);
    if (s.state === 'upcoming' && n > win) continue;
    const txt = s.state === 'grace' ? `in grace, pay by ${fmt(s.end)}` : s.state === 'lapsed' ? (s.g ? 'grace period over' : when(p.nextDue, today)) : when(p.nextDue, today);
    lines.push([s.state === 'upcoming' ? n : -1, `🛡️ ${p.name} premium ${money(p.amount)}: ${txt}`]);
  }
  for (const t of data.tasks || []){
    if (t.done || !t.due || t.due > today) continue;
    lines.push([diff(t.due, today), `✅ ${t.title}${t.due < today ? ` (${when(t.due, today)})` : ''}${t.time ? ' at ' + t.time : ''}`]);
  }
  {
    for (const v of data.investments || []){
      if (v.status === 'closed' || !v.maturity) continue; const n = diff(v.maturity, today);
      if (n < 0 || n > 3) continue;
      lines.push([n + 0.5, `📈 ${v.type} ${v.inst||''} (${v.owner||''}) ${money(v.amount)} matures ${n===0?'today':n===1?'tomorrow':fmt(v.maturity)}`]);
    }
  }
  if (!lines.length) return null;
  lines.sort((a,b)=>a[0]-b[0]);
  const urgent = lines.filter(l=>l[0] <= 0).length;
  const title = urgent ? `${urgent} thing${urgent>1?'s':''} need${urgent>1?'':'s'} you today` : `Coming up: ${lines.length} reminder${lines.length>1?'s':''}`;
  const shown = lines.slice(0, 5).map(l=>l[1]); if (lines.length > 5) shown.push(`+${lines.length-5} more in My Desk`);
  return { title, body: shown.join('\n'), tag: 'mydesk-morning', url: './' };
}

/* Evening nudge: checklist items still open today. */
function eveningNudge(data, today){
  const c = data.checklist || {}; const items = c.items || []; const wd = parse(today).getDay();
  const sch = items.filter(i => (i.from||'0000') <= today && (!i.archivedOn || i.archivedOn > today) && (SCHED[i.sched] || SCHED.daily).includes(wd));
  const done = new Set((c.log||{})[today] || []); const left = sch.filter(i => !done.has(i.id));
  const tasksLeft = (data.tasks||[]).filter(t => !t.done && t.due === today);
  if (!left.length && !tasksLeft.length) return null;
  const parts = [];
  if (left.length) parts.push(left.map(i => `${i.emoji ? i.emoji + ' ' : ''}${i.title}`).join(', '));
  if (tasksLeft.length) parts.push(`${tasksLeft.length} task${tasksLeft.length>1?'s':''} still open today`);
  const title = left.length ? `Daily checklist: ${left.length} of ${sch.length} left` : 'Before you wrap up';
  return { title, body: parts.join('\n'), tag: 'mydesk-evening', url: './#check' };
}

/* Local date and minutes-of-day in a time zone. */
function localNow(tz, now = new Date()){
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}
const toMins = s => { const [h, m] = String(s||'').split(':').map(Number); return (h||0)*60 + (m||0); };
/* Send in the window from the chosen time up to 3 hours after it (in case a run is missed). */
const due = (nowMins, target) => nowMins >= target && nowMins < target + 180;

/* ------------------------------------------------------------------ */
/* Web handler. Called every 15 minutes by the schedule (schedule.sql), */
/* and by the app's "Send a test" button.                              */
/* Turn OFF "Verify JWT" for this function: it checks callers itself.  */
function adminKey() {
  const sr = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (sr) return sr;
  try { const o = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); const k = o.default || Object.values(o)[0]; if (k) return k; } catch (_) {}
  return Deno.env.get('SUPABASE_SECRET_KEY');
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const admin = createClient(Deno.env.get('SUPABASE_URL'), adminKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ error: 'VAPID keys are not set in Edge Function secrets' }, 500);
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:owner@example.com', pub, priv);
  let body = {}; try { body = await req.json(); } catch (_) {}

  const sendTo = async (subs, msg) => {
    let sent = 0;
    for (const s of subs) {
      try { await webpush.sendNotification(s.sub, JSON.stringify(msg), { TTL: 6 * 3600 }); sent++; }
      catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) await admin.from('push_subs').delete().eq('endpoint', s.endpoint); else console.error('push failed', e && e.statusCode, e && e.body); }
    }
    return sent;
  };

  // Test from the app: only the signed-in person's own devices.
  if (body.test) {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await admin.auth.getUser(token);
    if (!u || !u.user) return json({ error: 'Not signed in' }, 401);
    const { data: subs } = await admin.from('push_subs').select('*').eq('owner', u.user.id);
    const sent = await sendTo(subs || [], { title: 'My Desk', body: 'Test notification. Your reminders are working ✅', tag: 'mydesk-test' });
    return json({ sent });
  }

  // Scheduled run: must carry the secret from schedule.sql.
  if (!body.secret || body.secret !== Deno.env.get('CRON_SECRET')) return json({ error: 'Forbidden' }, 403);
  const { data: allSubs, error } = await admin.from('push_subs').select('*');
  if (error) return json({ error: error.message }, 500);
  const byOwner = {};
  for (const s of allSubs || []) (byOwner[s.owner] ||= []).push(s);
  const report = [];
  for (const owner of Object.keys(byOwner)) {
    const subs = byOwner[owner];
    const { data: rows } = await admin.from('docs').select('path,v').eq('owner', owner);
    const data = {}; for (const r of rows || []) data[r.path.split('/').pop()] = r.v;
    const st = data.settings || {};
    const { date, mins } = localNow(subs[0].tz || 'Asia/Kolkata');
    const slots = body.slot ? [body.slot] : [];
    if (!body.slot) {
      if (due(mins, toMins(st.morningTime || '08:00'))) slots.push('morning');
      if (due(mins, toMins(st.eodTime || '21:00'))) slots.push('evening');
    }
    for (const slot of slots) {
      if (!body.force) {   // once a day per kind
        const { error: dup } = await admin.from('push_log').insert({ owner, kind: slot, day: date });
        if (dup) { report.push({ owner, slot, skipped: 'already done today' }); continue; }
      }
      const msg = slot === 'morning' ? morningDigest(data, date) : eveningNudge(data, date);
      if (!msg) { report.push({ owner, slot, skipped: 'nothing due' }); continue; }
      report.push({ owner, slot, sent: await sendTo(subs, msg) });
    }
  }
  return json({ ok: true, report });
});
