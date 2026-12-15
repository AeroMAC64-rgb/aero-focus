import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
export async function GET(req: Request) {
  const u = new URL(req.url); const code = u.searchParams.get('code'); const next = u.searchParams.get('next') || '/';
  const jar = cookies();
  const s = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll: (c) => c.forEach(({ name, value, options }) => jar.set(name, value, options)) } });
  if (code) await s.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(new URL(next.startsWith('/') ? next : '/', u.origin));
}
