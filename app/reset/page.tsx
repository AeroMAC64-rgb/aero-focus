'use client';
import { useState } from 'react';
import { sb } from '@/lib/supabase';
export default function Reset() {
  const [pw, setPw] = useState(''); const [msg, setMsg] = useState('');
  async function go(e: React.FormEvent) { e.preventDefault(); const { error } = await sb().auth.updateUser({ password: pw }); if (error) setMsg(error.message); else location.href = '/'; }
  return <main style={{ maxWidth: 420, paddingTop: '14vh' }}><form className="card" onSubmit={go} style={{ display: 'grid', gap: 12 }}><h1>Choose a new password</h1>
    <label>New password<input type="password" minLength={8} required value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" /></label>
    <button className="p">Save password</button>{msg && <div role="alert" className="mu">{msg}</div>}</form></main>;
}
