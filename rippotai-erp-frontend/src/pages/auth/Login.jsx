import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { signInDestination } from '@/lib/sign-in-destination';
import { API_URL } from '@/lib/config';
import { useAuth } from '@/context/AuthContext';

import { toast } from 'sonner';

import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';

const RETURN_KEY = 'inos.zoho.return';

export default function Login() {
  const { state, search } = useLocation();
  const status = new URLSearchParams(search).get('zoho');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, loginWithZoho } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const pending = status === 'success' && !failed;

  useEffect(() => {
    if (!pending || started.current) return;
    started.current = true;
    const saved = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    loginWithZoho()
      .then(() => {
        navigate(signInDestination(JSON.parse(saved)), { replace: true });
      })
      .catch(() => setFailed(true));
  }, [loginWithZoho, navigate, pending]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome, ${user.name?.split(' ')[0] || 'back'}`);
      navigate(signInDestination(state), { replace: true });
    } catch (err) {
      toast.error(
        err?.data?.message || err?.response?.data?.detail || err?.message || 'Sign in failed',
      );
    } finally {
      setLoading(false);
    }
  };

  const [visible, setVisible] = useState(false);
  const busy = pending || loading;
  const field =
    'h-12 w-full rounded-xl border border-[#d4ded9] bg-white px-11 text-base placeholder:text-slate-400 focus:border-[#245b49] focus:outline-none focus:ring-4 focus:ring-[#245b49]/10';
  const link = 'font-semibold text-[#24634f] hover:underline underline-offset-4';

  return (
    <main
      data-testid="login-page"
      className="grid min-h-screen bg-white text-[#183c33] lg:grid-cols-2"
    >
      <aside className="relative hidden overflow-hidden bg-[#143e34] lg:block">
        <img
          src="/landing/linedraw_building.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover mix-blend-screen opacity-70"
          style={{ filter: 'grayscale(1) invert(1)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c3028] via-transparent to-[#143e34]/50" />
        <div className="absolute bottom-14 left-14">
          <Link to="/" className="text-5xl font-bold tracking-tight text-white">
            INOS
          </Link>
          <div className="mt-3 text-xs uppercase tracking-[0.24em] text-[#c7dfce]">
            Rippotai Architecture
          </div>
        </div>
      </aside>
      <section className="flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-[400px]">
          <Link to="/" className="mb-8 inline-block text-2xl font-bold tracking-tight lg:hidden">
            INOS
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-600">Sign in to your INOS workspace.</p>
          <button
            type="button"
            data-testid="login-zoho"
            disabled={busy}
            onClick={() => {
              sessionStorage.setItem(RETURN_KEY, JSON.stringify({ from: state?.from }));
              window.location.assign(`${API_URL}/auth/zoho-email/start?intent=login`);
            }}
            className="mt-8 flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-[#cbd8d1] bg-white text-[15px] font-semibold shadow-sm transition hover:border-[#245b49] hover:bg-[#f6faf8] disabled:opacity-60"
          >
            {pending ? (
              'Signing in…'
            ) : (
              <>
                Sign in with <img src="/zoho.svg" alt="Zoho" width="68" height="24" />
              </>
            )}
          </button>
          {status && !pending && (
            <p role="alert" className="mt-3 text-sm text-red-700">
              {status === 'denied'
                ? "You don't have access. Sign in with the email registered to your active ERP account."
                : status === 'unavailable'
                ? 'Zoho is unavailable. Sign in with your email below.'
                : 'Zoho sign-in failed. Check your work account or use your email below.'}
            </p>
          )}
          <div className="my-6 flex items-center gap-4 text-xs text-slate-500">
            <hr className="flex-1 border-slate-200" />
            or sign in with email
            <hr className="flex-1 border-slate-200" />
          </div>
          <form onSubmit={submit} className="grid gap-5 text-sm">
            <div>
              <label htmlFor="login-email" className="font-semibold">
                Email address
              </label>
              <div className="relative mt-2">
                <Mail
                  aria-hidden="true"
                  size={18}
                  className="absolute left-4 top-[15px] text-slate-400"
                />
                <input
                  id="login-email"
                  data-testid="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={field}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="font-semibold">
                  Password
                </label>
                <Link to="/forgot-password" className={link}>
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-2">
                <LockKeyhole
                  aria-hidden="true"
                  size={18}
                  className="absolute left-4 top-[15px] text-slate-400"
                />
                <input
                  id="login-password"
                  data-testid="login-password"
                  type={visible ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={field}
                />
                <button
                  type="button"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => setVisible((v) => !v)}
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-xl text-slate-500 hover:text-[#183c33]"
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              data-testid="login-submit"
              type="submit"
              disabled={busy}
              className="mt-1 flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1f493c] font-semibold text-white transition hover:bg-[#14382d] disabled:opacity-60"
            >
              {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="mt-7 text-center text-sm text-slate-600">
            First time here?{' '}
            <Link to="/verify-email" className={link}>
              Verify your email
            </Link>
          </p>
          <nav aria-label="Public information" className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-600 underline">
            <a href="/about">About INOS</a>
            <a href="/privacy-policy">Privacy Policy</a>
            <a href="/terms-and-conditions">Terms and Conditions</a>
          </nav>
        </div>
      </section>
    </main>
  );
}
