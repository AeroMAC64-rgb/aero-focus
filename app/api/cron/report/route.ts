import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { ymd, hm, shift, streak } from '@/lib/util';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse('Unauthorized', { status: 401 });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data: users } = await db.from('profiles').select('*').eq('reports_enabled', true);
  let sent = 0, failed = 0;
  for (const u of users || []) {
    const today = ymd(Date.now(), u.timezone), day = shift(today, -1);
    if (ymd(u.created_at, u.timezone) > day) continue; // joined today
    // claim the day first -> prevents duplicates even with overlapping runs
    const { error: claim } = await db.from('report_log').insert({ user_id: u.id, report_date: day });
    if (claim) continue;
    const { data: rows } = await db.from('study_sessions').select('seconds,kind,local_date').eq('user_id', u.id).gte('local_date', shift(day, -60)).lte('local_date', day);
    const by: Record<string, number> = {}; let pomos = 0;
    (rows || []).forEach(r => { by[r.local_date] = (by[r.local_date] || 0) + r.seconds; if (r.local_date === day && r.kind === 'pomodoro') pomos++; });
    const done = by[day] || 0, prev = by[shift(day, -1)] || 0, tgt = u.daily_target * 3600;
    const wk = Array.from({ length: 7 }, (_, i) => by[shift(day, -i)] || 0).reduce((a, b) => a + b, 0);
    const cmp = prev > 0 ? Math.round((done - prev) / prev * 100) : null;
    const trend = cmp === null ? 'There is no study recorded the day before, so no comparison is available.' : `Your study time ${cmp >= 0 ? 'increased' : 'decreased'} by ${Math.abs(cmp)}% compared with the previous day.`;
    const text = `Hello ${u.display_name},\n\nHere is your study performance report for ${day}.\n\nDaily Target: ${u.daily_target} hours\nCompleted: ${hm(done)}\nTarget Achievement: ${Math.round(done / tgt * 100)}%\nPomodoro Sessions: ${pomos}\nStudy Streak: ${streak(by, day)} day(s)\nLast 7 days: ${hm(wk)}\n\nPerformance Analysis:\n${trend}\n${done >= tgt ? 'You reached your target. Great work!' : 'Keep building your consistency!'}\n`;
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.REPORT_FROM, to: u.email, subject: 'Your Daily Study Performance Report', text }) });
    if (r.ok) sent++; else { failed++; await db.from('report_log').delete().eq('user_id', u.id).eq('report_date', day); } // allow retry next run
  }
  return NextResponse.json({ sent, failed });
}
