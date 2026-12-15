'use client';
import { useState } from 'react';
import { sb } from '@/lib/supabase';
export default function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(''); const c = sb(); const o = location.origin;
    if (mode === 'in') { const { error } = await c.auth.signInWithPassword({ email, password: pw }); if (error) setMsg(error.message); else location.href = '/'; }
    else if (mode === 'up') { const { data, error } = await c.auth.signUp({ email, password: pw, options: { emailRedirectTo: o + '/auth/callback' } }); if (error) setMsg(error.message); else if (data.session) location.href = '/'; else setMsg('Check your email to verify your account.'); }
    else { const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: o + '/auth/callback?next=/reset' }); setMsg(error ? error.message : 'Reset link sent. Check your email.'); }
    setBusy(false);
  }
  return <main style={{ maxWidth: 420, paddingTop: '14vh' }}><form className="card" onSubmit={go} style={{ display: 'grid', gap: 12 }}>
    <h1>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Reset password'}</h1>
    <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
    {mode !== 'forgot' && <label>Password (min 8 characters)<input type="password" required minLength={8} value={pw} onChange={e => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>}
    <button className="p" disabled={busy}>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
    {msg && <div role="alert" className="mu">{msg}</div>}
    <div className="row mu"><a href="#" onClick={e => { e.preventDefault(); setMode(mode === 'in' ? 'up' : 'in'); }}>{mode === 'in' ? 'New here? Create an account' : 'Back to sign in'}</a>{mode === 'in' && <a href="#" onClick={e => { e.preventDefault(); setMode('forgot'); }}>Forgot password?</a>}</div>
  </form></main>;
}
