import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, BriefcaseBusiness, CheckCircle2, LockKeyhole, Mail } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (!supabase) throw new Error('Supabase frontend settings are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({ email, password });
        if (authError) throw authError;
        if (!data.session) setMessage('Account created. Check your email to verify the address, then sign in.');
        else setMessage('Account created. Preparing your workspace…');
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    if (!supabase) return;
    setBusy(true);
    setError('');
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    if (authError) { setError(authError.message); setBusy(false); }
  }

  return <main className="auth-screen">
    <div className="auth-orbit auth-orbit-one"/><div className="auth-orbit auth-orbit-two"/>
    <section className="auth-card">
      <div className="auth-brand"><div className="brand-mark">J</div><div><b>JobMate</b><small>INDIA</small></div></div>
      <div className="auth-eyebrow">YOUR NEXT CAREER MOVE STARTS HERE</div>
      <h1>{mode === 'signup' ? 'Make your job search feel manageable.' : 'Welcome back.'}</h1>
      <p className="auth-intro">Build your resume, organise applications and keep every follow-up in one private workspace.</p>
      <form onSubmit={submit} className="auth-form">
        <label>Email address<div className="auth-input"><Mail size={16}/><input type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)}/></div></label>
        <label>Password<div className="auth-input"><LockKeyhole size={16}/><input type="password" required minLength={8} autoComplete={mode==='signup'?'new-password':'current-password'} placeholder="At least 8 characters" value={password} onChange={e=>setPassword(e.target.value)}/></div></label>
        {error&&<div className="auth-error">{error}</div>}
        {message&&<div className="auth-success"><CheckCircle2 size={15}/>{message}</div>}
        <button className="primary auth-submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create free account':'Sign in'} <ArrowRight size={16}/></button>
      </form>
      <div className="auth-switch">{mode==='signup'?'Already have an account?':'New to JobMate?'} <button onClick={()=>{setMode(mode==='signup'?'signin':'signup');setError('');setMessage('')}}>{mode==='signup'?'Sign in':'Create account'}</button></div>
      <div className="auth-divider"><span>OR</span></div>
      <button className="secondary auth-google" onClick={googleSignIn} disabled={busy}>Continue with Google</button>
      <div className="auth-trust"><BriefcaseBusiness size={14}/> Your job-search data belongs to your account.</div>
    </section>
    <p className="auth-foot">JOBMATE INDIA · CAREER ORGANISATION, MADE SIMPLE</p>
  </main>;
}
