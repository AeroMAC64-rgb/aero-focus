'use client';
export const dynamic = 'force-dynamic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { sb } from '@/lib/supabase';
import { ymd, hm, shift, streak } from '@/lib/util';

type P = any; type T = { mode: 'study' | 'break'; status: 'idle' | 'running' | 'paused'; ends_at: string | null; remaining_ms: number | null };
const mmss = (ms: number) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export default function Home() {
  const c = useMemo(() => sb(), []);
  const [p, setP] = useState<P>(null); const [t, setT] = useState<T | null>(null); const [rows, setRows] = useState<any[]>([]);

  const [now, setNow] = useState(Date.now()); const [focus, setFocus] = useState(false); const [toast, setToast] = useState(''); const [man, setMan] = useState(30);
  const uid = useRef(''); const done = useRef(false); const lock = useRef<any>(null);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3500); };

  async function loadRows(tz: string) {
    const from = shift(ymd(Date.now(), tz), -62);
    const { data, error } = await c.from('study_sessions').select('*').gte('local_date', from).order('started_at', { ascending: false });
    if (error) say('Could not load history: ' + error.message); else setRows(data || []);
  }
  useEffect(() => { (async () => {
    const { data: { user } } = await c.auth.getUser(); if (!user) return; uid.current = user.id;
    let { data: pr } = await c.from('profiles').select('*').single();
    const btz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (pr && pr.timezone === 'UTC' && btz !== 'UTC') { await c.from('profiles').update({ timezone: btz }).eq('id', user.id); pr = { ...pr, timezone: btz }; }
    setP(pr); document.documentElement.dataset.theme = pr.theme;
    const { data: ts } = await c.from('timer_state').select('*').single(); setT(ts); loadRows(pr.timezone);
  })(); const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  // re-sync instantly when tab/phone wakes
  useEffect(() => { const f = () => { setNow(Date.now()); if (!document.hidden && p) { c.from('timer_state').select('*').single().then(({ data }) => data && setT(data)); loadRows(p.timezone); } }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [p]);

  const total = p && t ? (t.mode === 'study' ? p.study_min : p.break_min) * 60000 : 0;
  const rem = !t ? 0 : t.status === 'running' ? Math.max(0, new Date(t.ends_at!).getTime() - now) : t.status === 'paused' ? t.remaining_ms! : total;

  async function save(n: Partial<T>) { const next = { ...t!, ...n }; setT(next); const { error } = await c.from('timer_state').upsert({ user_id: uid.current, ...next }); if (error) say('Sync failed: ' + error.message); }
  async function addSession(kind: string, start: number, end: number) {
    const seconds = Math.floor((end - start) / 1000); if (seconds < 1) return;
    const { error } = await c.from('study_sessions').insert({ user_id: uid.current, kind, started_at: new Date(start).toISOString(), ended_at: new Date(end).toISOString(), seconds, local_date: ymd(end, p.timezone) });
    if (error && error.code !== '23505') say('Could not save session: ' + error.message); await loadRows(p.timezone);
  }
  useEffect(() => { // session end (works after sleep because it compares timestamps)
    if (!t || t.status !== 'running' || rem > 0) { done.current = false; return; }
    if (done.current) return; done.current = true;
    const end = new Date(t.ends_at!).getTime();
    (async () => {
      if (t.mode === 'study') await addSession('pomodoro', end - total, end);
      const nm = t.mode === 'study' ? 'break' : 'study';
      await save({ mode: nm, status: 'idle', ends_at: null, remaining_ms: null });
      say(nm === 'break' ? 'Focus session complete. Start your break when ready.' : 'Break over. Ready for the next session?');
      if (p.sound) try { const a = new AudioContext(), o = a.createOscillator(); o.connect(a.destination); o.frequency.value = 880; o.start(); o.stop(a.currentTime + .4); } catch {}
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Study Tracker', { body: nm === 'break' ? 'Time for a break' : 'Break over' });
    })();
  });

  const start = () => { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); save({ status: 'running', ends_at: new Date(Date.now() + rem).toISOString(), remaining_ms: null }); };
  const pause = () => save({ status: 'paused', remaining_ms: rem, ends_at: null });
  async function reset() {
    if (t!.mode === 'study' && t!.status !== 'idle') { const el = total - rem; if (el >= 60000 && confirm('Reset? The ' + Math.floor(el / 60000) + ' min already studied will be saved as a partial session.')) await addSession('partial', Date.now() - el, Date.now()); else if (el >= 60000) return; }
    save({ mode: 'study', status: 'idle', ends_at: null, remaining_ms: null });
  }
  async function openFocus() {
    setFocus(true);
    try { await document.documentElement.requestFullscreen?.(); } catch {} // iOS Safari: unsupported on iPhone, CSS overlay is used instead
    try { lock.current = await (navigator as any).wakeLock?.request('screen'); } catch {}
  }
  function closeFocus() { setFocus(false); if (document.fullscreenElement) document.exitFullscreen(); lock.current?.release?.(); }
  useEffect(() => { const f = () => { if (!document.fullscreenElement) { setFocus(false); lock.current?.release?.(); } }; document.addEventListener('fullscreenchange', f); const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.code === 'Space') { e.preventDefault(); t?.status === 'running' ? pause() : start(); } if (e.key === 'f') openFocus(); }; window.addEventListener('keydown', k); return () => { document.removeEventListener('fullscreenchange', f); window.removeEventListener('keydown', k); }; });

  const S = useMemo(() => {
    if (!p) return null; const by: Record<string, number> = {}; let pomos = 0; const td = ymd(now, p.timezone);
    rows.forEach(r => { by[r.local_date] = (by[r.local_date] || 0) + r.seconds; if (r.kind === 'pomodoro' && r.local_date === td) pomos++; });
    const today = by[td] || 0, y = by[shift(td, -1)] || 0, tgt = p.daily_target * 3600;
    const week = Array.from({ length: 7 }, (_, i) => { const d = shift(td, i - 6); return { d: d.slice(5), h: +((by[d] || 0) / 3600).toFixed(2) }; });
    const prev = Array.from({ length: 7 }, (_, i) => by[shift(td, i - 13)] || 0).reduce((a, b) => a + b, 0), wk = week.reduce((a, b) => a + b.h, 0) * 3600;
    const month = Object.entries(by).filter(([d]) => d.slice(0, 7) === td.slice(0, 7)), mt = month.reduce((a, [, v]) => a + v, 0);
    const best = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return { today, y, tgt, pct: Math.min(100, Math.round(today / tgt * 100)), week, wk, prev, mt, avg: month.length ? mt / month.length : 0, best, st: streak(by, td), pomos, days: Object.keys(by).length };
  }, [rows, p, now]);

  async function pref(patch: any) { const { error } = await c.from('profiles').update(patch).eq('id', uid.current); if (error) return say(error.message); const n = { ...p, ...patch }; setP(n); if (patch.theme) document.documentElement.dataset.theme = patch.theme; if (patch.study_min || patch.break_min) { if (t!.status === 'idle') {} } say('Saved'); }
  async function manual() { if (man < 1 || man > 1440) return say('Enter 1–1440 minutes'); await addSession('manual', Date.now() - man * 60000, Date.now()); say('Manual time added'); }
  async function del(id: string) { if (!confirm('Delete this record?')) return; const { error } = await c.from('study_sessions').delete().eq('id', id); if (error) say(error.message); else { await loadRows(p.timezone); say('Deleted'); } }

  if (!p || !t || !S) return <main><div className="card mu" role="status">Loading your workspace…</div></main>;
  const cmp = S.y > 0 ? Math.round((S.today - S.y) / S.y * 100) : null;
  const Controls = <div className="row">{t.status === 'running' ? <button className="p" onClick={pause}>Pause</button> : <button className="p" onClick={start}>{t.status === 'paused' ? 'Resume' : t.mode === 'study' ? 'Start' : 'Start break'}</button>}<button onClick={reset}>Reset</button></div>;
  const Time = <div className={'big ' + (t.mode === 'break' ? 'break' : '')} role="timer" aria-live="off">{mmss(rem)}</div>;
  const Prog = <><div className="bar" role="progressbar" aria-valuenow={S.pct}><i style={{ width: S.pct + '%' }} /></div><div className="mu">{hm(S.today)} of {p.daily_target}h · {S.pct}%</div></>;

  return <main>
    <div className="row between" style={{ margin: '8px 0 16px' }}><h1>Study Tracker</h1><div className="row"><button onClick={() => pref({ theme: p.theme === 'dark' ? 'light' : 'dark' })}>{p.theme === 'dark' ? 'Light' : 'Dark'} theme</button><button onClick={async () => { await c.auth.signOut(); location.href = '/login'; }}>Sign out</button></div></div>
    {focus && <div className="focus" role="dialog" aria-label="Focus mode"><div className="mu">{t.mode === 'study' ? `Focus session ${S.pomos + 1}` : 'Break'}</div>{Time}{Controls}{Prog}<button onClick={closeFocus}>Exit focus mode</button></div>}
    <div className="grid">
      <section className="card"><h2>{t.mode === 'study' ? 'Focus' : 'Break'} · {t.status}</h2>{Time}{Controls}<div className="row" style={{ marginTop: 12 }}><button onClick={openFocus}>Full-screen focus mode (F)</button></div></section>
      <section className="card"><h2>Today</h2><div style={{ fontSize: 36 }}>{hm(S.today)}</div>{Prog}<p className="mu">Remaining: {hm(Math.max(0, S.tgt - S.today))} · Sessions: {S.pomos} · Streak: {S.st} day{S.st === 1 ? '' : 's'}</p></section>
      <section className="card"><h2>Performance</h2>{S.days < 2 ? <p className="mu">Not enough data yet. Study on at least 2 days to see trends.</p> : <>
        <p>{cmp === null ? 'No study recorded yesterday to compare.' : `Today so far is ${Math.abs(cmp)}% ${cmp >= 0 ? 'higher' : 'lower'} than yesterday (${hm(S.y)}).`}</p>
        <p className="mu">Last 7 days: {hm(S.wk)}{S.prev > 0 ? ` (${S.wk >= S.prev ? '+' : '−'}${Math.abs(Math.round((S.wk - S.prev) / S.prev * 100))}% vs prior 7)` : ''}<br />Month: {hm(S.mt)} · Avg/active day: {hm(S.avg)}<br />Best day: {S.best ? `${S.best[0]} (${hm(S.best[1])})` : '—'}</p></>}</section>
    </div>
    <section className="card" style={{ marginTop: 14 }}><h2>Last 7 days (hours)</h2><div style={{ height: 200 }}><ResponsiveContainer><BarChart data={S.week}><XAxis dataKey="d" stroke="var(--mu)" fontSize={12} /><YAxis stroke="var(--mu)" fontSize={12} width={28} /><Tooltip /><Bar dataKey="h" fill="var(--ac)" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
    <div className="grid" style={{ marginTop: 14 }}>
      <section className="card"><h2>Settings</h2><div style={{ display: 'grid', gap: 10 }}>
        <label>Daily target (1–24 h)<input type="number" min={1} max={24} step={0.5} defaultValue={p.daily_target} onBlur={e => { const v = +e.target.value; v >= 1 && v <= 24 ? pref({ daily_target: v }) : say('Target must be 1–24 hours'); }} /></label>
        <label>Study minutes<input type="number" min={1} max={240} defaultValue={p.study_min} onBlur={e => pref({ study_min: +e.target.value })} /></label>
        <label>Break minutes<input type="number" min={1} max={60} defaultValue={p.break_min} onBlur={e => pref({ break_min: +e.target.value })} /></label>
        <label>Time zone (for reports)<input defaultValue={p.timezone} onBlur={e => { try { ymd(0, e.target.value); pref({ timezone: e.target.value }); } catch { say('Invalid time zone, e.g. Asia/Kolkata'); } }} /></label>
        <label className="row" style={{ justifyContent: 'flex-start' }}><input type="checkbox" checked={p.sound} onChange={e => pref({ sound: e.target.checked })} style={{ minHeight: 0 }} />Sound when a session ends</label>
        <label className="row" style={{ justifyContent: 'flex-start' }}><input type="checkbox" checked={p.reports_enabled} onChange={e => pref({ reports_enabled: e.target.checked })} style={{ minHeight: 0 }} />Daily email report</label></div></section>
      <section className="card"><h2>Add time manually</h2><div className="row"><input type="number" value={man} min={1} max={1440} onChange={e => setMan(+e.target.value)} style={{ width: 90 }} aria-label="Minutes" /><span className="mu">minutes</span><button onClick={manual}>Add</button></div><p className="mu">Manual entries are labeled in your history.</p></section>
    </div>
    <section className="card" style={{ marginTop: 14 }}><h2>Recent activity</h2>{rows.length === 0 ? <p className="mu">No sessions yet. Start the timer to log your first one.</p> : <table><tbody>{rows.slice(0, 15).map(r => <tr key={r.id}><td>{new Date(r.started_at).toLocaleString([], { timeZone: p.timezone, dateStyle: 'medium', timeStyle: 'short' })}</td><td>{hm(r.seconds)}</td><td className="mu">{r.kind === 'manual' ? 'manual' : r.kind === 'partial' ? 'partial' : 'pomodoro'}</td><td><button onClick={() => del(r.id)} aria-label="Delete record">Delete</button></td></tr>)}</tbody></table>}</section>
    {toast && <div className="toast" role="status">{toast}</div>}
  </main>;
}
