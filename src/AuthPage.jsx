import { useState } from 'react';
import { createAccount, signInWithEmail, signInWithGoogle } from './firebaseAuth';
import './auth.css';

export default function AuthPage({ firebaseConfigured }) {
  const [mode, setMode] = useState('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const creatingAccount = mode === 'create';

  async function submit(event) {
    event.preventDefault();
    setError('');

    if (creatingAccount && password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (creatingAccount) {
        await createAccount({ displayName, email, password });
      } else {
        await signInWithEmail({ email, password });
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Google sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setError('');
    setMode(nextMode);
  }

  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="auth-heading">
      <a className="auth-brand" href="#home" aria-label="Goal XI home">
        <span className="auth-brand-mark">XI</span>
        <span>GOAL<span>XI</span><small>FANTASY FOOTBALL</small></span>
      </a>

      <div className="auth-intro">
        <span className="auth-eyebrow">YOUR CLUB STARTS HERE</span>
        <h1 id="auth-heading">{creatingAccount ? 'Create your account.' : 'Welcome back.'}</h1>
        <p>{creatingAccount ? 'Join the squad and build your legacy.' : 'Sign in to get back to your starting XI.'}</p>
      </div>

      {!firebaseConfigured && <div className="auth-config-warning" role="alert">
        Account sign-in is not configured yet. Add the Firebase values from <code>.env.example</code> to <code>.env.local</code>.
      </div>}

      <button className="google-sign-in" type="button" onClick={continueWithGoogle} disabled={!firebaseConfigured || busy}>
        <span className="google-mark" aria-hidden="true">G</span>
        Continue with Google
      </button>
      <div className="auth-divider"><span>OR WITH EMAIL</span></div>

      <form className="auth-form" onSubmit={submit}>
        {creatingAccount && <label>
          <span>Full name</span>
          <input
            autoComplete="name"
            name="displayName"
            onChange={event => setDisplayName(event.target.value)}
            placeholder="Your name"
            required
            value={displayName}
          />
        </label>}
        <label>
          <span>Email address</span>
          <input
            autoComplete="email"
            name="email"
            onChange={event => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
        </label>
        <label>
          <span>Password</span>
          <input
            autoComplete={creatingAccount ? 'new-password' : 'current-password'}
            minLength={8}
            name="password"
            onChange={event => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            required
            type="password"
            value={password}
          />
        </label>
        {creatingAccount && <label>
          <span>Confirm password</span>
          <input
            autoComplete="new-password"
            name="confirmPassword"
            onChange={event => setConfirmPassword(event.target.value)}
            placeholder="Enter your password again"
            required
            type="password"
            value={confirmPassword}
          />
        </label>}

        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={!firebaseConfigured || busy}>
          {busy ? 'Please wait…' : creatingAccount ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <p className="auth-switch">
        {creatingAccount ? 'Already have an account?' : 'New to Goal XI?'}
        {' '}
        <button type="button" onClick={() => changeMode(creatingAccount ? 'signin' : 'create')}>
          {creatingAccount ? 'Sign in' : 'Create an account'}
        </button>
      </p>
      <p className="auth-privacy">Your team and lineup are saved separately for each account on this device.</p>
    </section>
  </main>;
}
