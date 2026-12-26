// Stock Lab server function: prices, stock analysis and grading of saved calls.
// Deploy in Supabase under Edge Functions with the exact name: stocklab. Turn "Verify JWT" OFF (it checks your sign-in itself).
import { createClient } from "npm:@supabase/supabase-js@2";

/* ==== core (no network, no database) ==== */
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const r4 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 1e4) / 1e4);
const SUFFIX = { NSE: '.NS', BOM: '.BO', NASDAQ: '', NYSE: '' };
function yahooSymbol(symbol, exchange) {
  const s = String(symbol || '').trim().toUpperCase();
  if (!/^[A-Z0-9^&.\-=]{1,30}$/.test(s)) throw new Error('That symbol has characters that are not allowed.');
  return s.startsWith('^') || /\.(NS|BO)$/.test(s) ? s : s + (SUFFIX[exchange] ?? '.NS');
}
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Yahoo chart answer -> { bars:[{d,o,h,l,c,v}], live, today, splits, price, name, hi52, lo52 } */
function parseChart(j, nowMs = Date.now()) {
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || 'No price found');
  const m = res.meta || {}, off = Number(m.gmtoffset) || 0, day = (t) => new Date((t + off) * 1000).toISOString().slice(0, 10);
  const q = ((res.indicators || {}).quote || [])[0] || {}, by = new Map();
  (res.timestamp || []).forEach((t, i) => {
    const c = num(q.close && q.close[i]); if (c == null || c <= 0) return;
    const o = num(q.open && q.open[i]) || c;
    by.set(day(t), { d: day(t), o, h: Math.max(num(q.high && q.high[i]) ?? c, c, o), l: Math.min(num(q.low && q.low[i]) || c, c, o), c, v: num(q.volume && q.volume[i]) || 0 });
  });
  const bars = [...by.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!bars.length) throw new Error('No price found');
  const now = Math.floor(nowMs / 1000), today = day(now), reg = ((m.currentTradingPeriod || {}).regular || {}).end;
  const open = bars[bars.length - 1].d === today && (reg && day(reg) === today ? now < reg : new Date((now + off) * 1000).getUTCHours() < 16);
  const splits = Object.values((res.events || {}).splits || {}).map((s) => ({ d: day(s.date), f: (Number(s.numerator) || 1) / (Number(s.denominator) || 1) }));
  const yr = bars.slice(-252);
  return { bars, live: open, today, splits, price: bars[bars.length - 1].c, name: m.longName || m.shortName || '',
    hi52: Math.max(num(m.fiftyTwoWeekHigh) || 0, ...yr.map((b) => b.h)), lo52: Math.min(num(m.fiftyTwoWeekLow) || Infinity, ...yr.map((b) => b.l)) };
}
const sma = (a, k) => { const out = []; let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= k) s -= a[i - k]; out.push(i >= k - 1 ? s / k : null); } return out; };
function rsi(a, k = 14) {
  if (a.length <= k) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= k; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= k; l /= k;
  for (let i = k + 1; i < a.length; i++) { const d = a[i] - a[i - 1]; g = (g * (k - 1) + Math.max(d, 0)) / k; l = (l * (k - 1) + Math.max(-d, 0)) / k; }
  return l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
}
function group(bars, key) {
  const out = []; let k0 = null;
  for (const b of bars) { const k = key(b.d); if (k !== k0) { out.push({ ...b, k }); k0 = k; } else { const x = out[out.length - 1]; x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v; x.d = b.d; } }
  return out;
}
const weekKey = (d) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const TF = { D: { fast: 20, slow: 50, ma: [50, 200], piv: 5, look: 250 }, W: { fast: 10, slow: 30, ma: [10, 40], piv: 3, look: 156 }, M: { fast: 6, slow: 12, ma: [10, 20], piv: 2, look: 120 } };
function trendOf(c, f, s) {
  const a = sma(c, f).pop(), b = sma(c, s).pop(), p = c[c.length - 1];
  if (a == null || b == null) return '';
  return p > b && a > b ? 'Bullish' : p < b && a < b ? 'Bearish' : 'Sideways';
}
function levels(bars, price, w, look) {
  const x = bars.slice(-look); let sup = null, res = null;
  for (let i = w; i < x.length - w; i++) {
    const n = x.slice(i - w, i + w + 1);
    if (x[i].l === Math.min(...n.map((b) => b.l)) && x[i].l < price && (sup == null || x[i].l > sup)) sup = x[i].l;
    if (x[i].h === Math.max(...n.map((b) => b.h)) && x[i].h > price && (res == null || x[i].h < res)) res = x[i].h;
  }
  const lo = Math.min(...x.map((b) => b.l)), hi = Math.max(...x.map((b) => b.h));
  return { support: r2(sup ?? (lo < price ? lo : null)), resistance: r2(res ?? (hi > price ? hi : null)) };
}
function bollinger(c) {
  if (c.length < 25) return '';
  const at = (e) => { const x = c.slice(e - 20, e), m = x.reduce((a, b) => a + b, 0) / 20, sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / 20); return { m, sd, w: m ? (4 * sd) / m : 0, pos: sd ? (c[e - 1] - m) / (2 * sd) : 0 }; };
  const n = c.length, now = at(n), w = []; for (let e = Math.max(20, n - 119); e <= n; e++) w.push(at(e).w);
  const rank = w.filter((x) => x < now.w).length / w.length, before = at(n - 3);
  if (w.length >= 20 && rank <= 0.2) return 'Squeeze';
  if (now.w > before.w * 1.15 && Math.abs(now.pos) > 0.5) return now.pos > 0 ? 'Opening Up' : 'Opening Down';
  if (now.pos >= 0) return now.pos >= before.pos ? 'Average to Top' : 'Top to Average';
  return now.pos <= before.pos ? 'Average to Bottom' : 'Bottom to Average';
}
function maState(c, [f, s]) {
  const a = sma(c, f), b = sma(c, s), n = c.length - 1, p = c[n];
  if (a[n] == null || b[n] == null) return a[n] == null ? '' : p > a[n] ? 'Above key MAs' : 'Below key MAs';
  const back = Math.max(0, n - 15);
  if (a[back] != null && b[back] != null) { if (a[back] <= b[back] && a[n] > b[n]) return 'Golden cross'; if (a[back] >= b[back] && a[n] < b[n]) return 'Death cross'; }
  if (p > a[n] && p > b[n]) return 'Above key MAs'; if (p < a[n] && p < b[n]) return 'Below key MAs'; return 'MAs tangled';
}
function readTf(bars, t, partial) {
  const c = bars.map((b) => b.c), done = partial && bars.length > 1 ? bars.slice(0, -1) : bars, last = done[done.length - 1];   // candle and volume use the last finished bar
  const body = Math.abs(last.c - last.o), rng = last.h - last.l;
  const prev = done.slice(-21, -1).map((b) => b.v).filter((v) => v > 0), avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  const x = rsi(c);
  return { candle: !rng || body / rng < 0.3 ? 'Indecisive' : last.c > last.o ? 'Bullish' : 'Bearish', trend: trendOf(c, t.fast, t.slow), ...levels(bars, c[c.length - 1], t.piv, t.look),
    volume: !avg || !last.v ? '' : last.v >= avg * 1.5 ? 'High' : last.v <= avg * 0.7 ? 'Low' : 'Average', rsi: x == null ? '' : Math.round(x), bb: bollinger(c), ma: maState(c, t.ma) };
}
const chgOf = (b) => (b.length > 1 ? r4(b[b.length - 1].c / b[b.length - 2].c - 1) : null);
function quoteOf(p) {
  const c = p.bars.map((b) => b.c), s200 = sma(c, 200).pop(), x = rsi(c);
  return { price: r2(p.price), chg: chgOf(p.bars), hi52: r2(p.hi52), lo52: r2(p.lo52), name: p.name, trendD: trendOf(c, 20, 50), above200: s200 == null ? '' : p.price > s200 ? 'Above' : 'Below', rsi: x == null ? null : Math.round(x) };
}
function analysisOf(p, symbol, exchange, market) {
  const c = p.bars.map((b) => b.c), s50 = sma(c, 50), s200 = sma(c, 200), k = Math.max(0, c.length - 250), at = s200[c.length - 1];
  const wk = group(p.bars, weekKey), mo = group(p.bars, (d) => d.slice(0, 7)), dow = new Date(p.today + 'T00:00:00Z').getUTCDay();
  const inWeek = weekKey(p.today) === wk[wk.length - 1].k && dow >= 1 && dow <= 5 && (dow < 5 || p.live), inMonth = p.today.slice(0, 7) === mo[mo.length - 1].k;
  return { symbol, exchange, name: p.name, price: r2(p.price), chg: chgOf(p.bars), hi52: r2(p.hi52), lo52: r2(p.lo52), chart: p.bars.slice(k).map((b) => [b.d, r2(b.c)]), sma50: s50.slice(k).map(r2), sma200: s200.slice(k).map(r2), market,
    auto: { D: readTf(p.bars, TF.D, p.live), W: readTf(wk, TF.W, inWeek), M: readTf(mo, TF.M, inMonth), sma50: r2(s50[c.length - 1]), sma200: r2(at), above200: at == null ? '' : p.price > at ? 'Above' : 'Below' } };
}
function marketOf(p) { const c = p.bars.map((b) => b.c), a = sma(c, 50).pop(), b = sma(c, 200).pop(); return { bullish: a != null && p.price > a && (b == null || p.price > b) }; }

/** Replays daily prices from the day after the call was saved. Always starts from scratch, so grading again gives the same answer. */
function gradeIdea(i, p, s, tz = 'Asia/Kolkata') {
  const saved = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(i.saved_at));
  const f = p.splits.filter((x) => x.d > saved).reduce((a, x) => a * x.f, 1);            // Yahoo rewrites old prices after a split; keep the call's own prices
  const bars = p.bars.map((b) => ({ d: b.d, o: b.o * f, h: b.h * f, l: b.l * f, c: b.c * f })), after = bars.filter((b) => b.d > saved);
  const last = bars[bars.length - 1], at = num(i.price_at), entry = num(i.entry), sl = num(i.sl), tg = num(i.target);
  const out = { last_price: r2(last.c), last_graded: new Date().toISOString(), entry_date: null, entry_fill: null, exit_date: null, exit_price: null, r: null, pnl: null, days_held: null, mfe_r: null, mae_r: null };
  if (sl == null || tg == null) return { ...out, status: 'No plan' };
  const plan = entry ?? at, risk = plan - sl, market = entry == null || entry === at, cost = num(s.costPct) ?? 0, maxDays = num(s.maxHoldDays) || 60;
  const mx = i.manual_exit_date && num(i.manual_exit_price) != null ? { d: String(i.manual_exit_date).slice(0, 10), p: num(i.manual_exit_price) } : null;
  let fill = market ? at : null, day = market ? saved : null, exit = null, hi = fill, lo = fill;
  const finish = (status, price, d) => { exit = { status, price, d }; };
  for (const b of after) {
    let first = false;
    if (fill == null) {
      if (i.valid_until && b.d > String(i.valid_until).slice(0, 10)) return { ...out, status: 'Expired' };
      const up = entry > at;
      if (up ? b.h < entry : b.l > entry) continue;
      fill = up ? Math.max(b.o, entry) : Math.min(b.o, entry); day = b.d; hi = lo = fill; first = b.o !== fill;
      if (fill <= sl) { finish('SL hit', fill, b.d); break; }
      if (fill >= tg) { finish('Target hit', fill, b.d); break; }
      if (first) {                                                    // the order of prices inside the entry day is unknown, so count only what is certain
        if (mx && b.d >= mx.d) { finish('Manual exit', mx.p, mx.d < day ? day : mx.d); break; }
        if (up ? b.c <= sl : b.l <= sl) { finish('SL hit', sl, b.d); lo = sl; break; }
        if (up ? b.h >= tg : b.c >= tg) { finish('Target hit', tg, b.d); hi = tg; break; }
        hi = Math.max(hi, up ? b.h : b.c); lo = Math.min(lo, up ? b.c : b.l); continue;
      }
    }
    if (mx && b.d >= mx.d) { finish('Manual exit', mx.p, mx.d < day ? day : mx.d); break; }
    if (b.l <= sl) { finish('SL hit', Math.min(b.o, sl), b.d); lo = Math.min(lo, exit.price); break; }     // both touched on one day: assume the stop came first
    if (b.h >= tg) { finish('Target hit', Math.max(b.o, tg), b.d); hi = Math.max(hi, exit.price); break; }
    hi = Math.max(hi, b.h); lo = Math.min(lo, b.l);
    if (daysBetween(day, b.d) >= maxDays && !(p.live && b.d === p.today)) { finish('Time exit', b.c, b.d); break; }
  }
  if (fill == null) return { ...out, status: i.valid_until && p.today > String(i.valid_until).slice(0, 10) ? 'Expired' : 'Pending' };
  if (!exit && mx) finish('Manual exit', mx.p, mx.d < day ? day : mx.d);
  const end = exit ? exit.price : last.c, endDay = exit ? exit.d : last.d < day ? day : last.d, qty = num(i.qty) || 0;
  if (exit) { hi = Math.max(hi, end); lo = Math.min(lo, end); }
  return { ...out, status: exit ? exit.status : 'Open', entry_date: day, entry_fill: r2(fill), exit_date: exit ? exit.d : null, exit_price: exit ? r2(exit.price) : null,
    r: r2((end - fill) / risk), pnl: r2(qty * (end - fill) - qty * (end + fill) * cost), days_held: Math.max(0, daysBetween(day, endDay)), mfe_r: r2(Math.max(0, hi - fill) / risk), mae_r: r2(Math.min(0, lo - fill) / risk) };
}
/* ==== end of core ==== */

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
function adminKey() {
  const sr = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (sr) return sr;
  try { const o = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); const k = o.default || Object.values(o)[0]; if (k) return k; } catch (_) {}
  return Deno.env.get('SUPABASE_SECRET_KEY');
}
async function prices(ysym, range) {
  let why = 'The price service did not answer. Try again in a minute.';
  for (let k = 0; k < 3; k++) {
    if (k) await new Promise((r) => setTimeout(r, 500 * k));
    try {
      const r = await fetch(`https://query${(k % 2) + 1}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?range=${range}&interval=1d&events=split`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (r.status === 404) throw Object.assign(new Error('No price found for ' + ysym), { final: true });
      if (r.status === 429) { why = 'The price service is busy. Wait a minute and try again.'; await r.body?.cancel(); continue; }
      if (!r.ok) { why = 'The price service answered with code ' + r.status + '.'; await r.body?.cancel(); continue; }
      return parseChart(await r.json());
    } catch (e) { if (e.final) throw e; if (/No price|No data/i.test(e.message)) why = e.message; }
  }
  throw new Error(why);
}
async function pool(list, n, fn) { const q = list.slice(); await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); }
const tzOf = (ex) => (ex === 'NASDAQ' || ex === 'NYSE' ? 'America/New_York' : 'Asia/Kolkata');

async function gradeFor(admin, user, ids) {
  const { data: prof } = await admin.from('sl_profile').select('settings').eq('user_id', user).maybeSingle();
  let q = admin.from('sl_ideas').select('*').eq('user_id', user).order('saved_at', { ascending: false }).limit(1000);
  q = ids ? q.in('id', ids) : q.in('status', ['Pending', 'Open', 'No plan']);
  const { data: ideas, error } = await q; if (error) throw new Error(error.message);
  const by = new Map(), failed = [];
  for (const i of ideas) { const k = i.symbol + '|' + i.exchange; by.set(k, [...(by.get(k) || []), i]); }
  await pool([...by.values()], 5, async (list) => {
    try {
      const p = await prices(yahooSymbol(list[0].symbol, list[0].exchange), Date.now() - Date.parse(list[list.length - 1].saved_at) < 330 * 864e5 ? '1y' : '5y');
      for (const i of list) { const { error: e } = await admin.from('sl_ideas').update(gradeIdea(i, p, (prof || {}).settings || {}, tzOf(i.exchange))).eq('user_id', user).eq('id', i.id); if (e) throw new Error(e.message); }
    } catch (e) { console.error('grade', list[0].symbol, e.message); failed.push(list[0].symbol); }
  });
  return { failed };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get('SUPABASE_URL'), adminKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    if (body.action === 'daily') {                                   // the daily timer: must carry the secret
      const secret = Deno.env.get('CRON_SECRET');
      if (!secret || body.secret !== secret) return json({ error: 'Forbidden' }, 403);
      const { data, error } = await admin.from('sl_profile').select('user_id').eq('auto_grade', true); if (error) throw new Error(error.message);
      const failed = []; for (const u of data) failed.push(...(await gradeFor(admin, u.user_id)).failed);
      return json({ users: data.length, failed });
    }
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = token ? await admin.auth.getUser(token) : { data: null };
    if (!u || !u.user) return json({ error: 'Your sign-in has expired. Open My Desk and sign in again.' }, 401);
    if (body.action === 'quotes') {
      const out = {}, list = (Array.isArray(body.list) ? body.list : []).slice(0, 40);
      await pool(list, 6, async ([sym, ex]) => { try { out[sym + '|' + ex] = quoteOf(await prices(yahooSymbol(sym, ex), '1y')); } catch (e) { out[sym + '|' + ex] = { error: e.message }; } });
      return json(out);
    }
    if (body.action === 'analysis') {
      const sym = String(body.symbol || '').trim().toUpperCase(), { data: prof } = await admin.from('sl_profile').select('settings').eq('user_id', u.user.id).maybeSingle();
      const [p, m] = await Promise.all([prices(yahooSymbol(sym, body.exchange), '10y'), prices(yahooSymbol(((prof || {}).settings || {}).marketIndex || '^NSEI'), '1y').then(marketOf).catch(() => null)]);
      return json(analysisOf(p, sym, body.exchange, m));
    }
    if (body.action === 'grade') return json(await gradeFor(admin, u.user.id, Array.isArray(body.ids) && body.ids.length ? body.ids.map(String).slice(0, 200) : null));
    return json({ error: 'Unknown action' }, 400);
  } catch (e) { console.error(e); return json({ error: (e && e.message) || 'Something went wrong' }, 500); }
});
