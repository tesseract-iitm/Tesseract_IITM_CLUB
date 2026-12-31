import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { Brackets, TesseractHero } from '@/components/tesseract';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

const ERROR_MESSAGES: Record<string, string> = {
  google_auth_failed: 'Google sign-in failed. Please try again.',
  google_not_configured: 'Google Sign-In is not configured on this server.',
  invalid_domain: 'Only @ds.study.iitm.ac.in, @es.study.iitm.ac.in, @mg.study.iitm.ac.in and @ae.study.iitm.ac.in accounts are allowed.',
  invalid_oauth_callback: 'The sign-in response was not valid. Please try again.',
};

const NEXT_STORAGE_KEY = 'tesseract_post_signin_next';

function isSafeNext(value: string | null): value is string {
  return Boolean(value && value.startsWith('/') && !value.startsWith('//'));
}

export default function SignInPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const errorParam = searchParams.get('error');
  const errorMessage = errorParam ? ERROR_MESSAGES[errorParam] ?? `Sign-in failed (${errorParam}). Please try again.` : null;

  // Stash ?next= so AuthCallback can honor it after OAuth round-trip
  useEffect(() => {
    const next = searchParams.get('next');
    if (isSafeNext(next)) {
      sessionStorage.setItem(NEXT_STORAGE_KEY, next);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!user) return;
    const stashed = sessionStorage.getItem(NEXT_STORAGE_KEY);
    sessionStorage.removeItem(NEXT_STORAGE_KEY);
    navigate(isSafeNext(stashed) ? stashed : '/dashboard', { replace: true });
  }, [user, navigate]);

  const handleGoogleSignIn = () => {
    window.location.href = api.getGoogleOAuthUrl();
  };

  return (
    <Layout>
      <section className="lb-hero" style={{ paddingBottom: 60 }}>
        <div className="lb-hero-left">
          <h1 className="lb-headline">
            <span className="lb-h-line">SIGN IN TO</span>
            <span className="lb-h-line lb-h-accent">TESSERACT</span>
          </h1>
          <p className="lb-sub">
            Use your IIT Madras BS Google account to play games, join events and track your
            position on the leaderboard.
          </p>
        </div>

        <div className="lb-hero-right" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 24, minHeight: 'auto' }}>
          <div style={{ position: 'relative', width: '100%', display: 'flex', justifyContent: 'center', padding: '8px 0 16px' }}>
            <TesseractHero size={280} speed={0.7} glow={false} />
          </div>

          <Brackets className="w-full">
            <div className="font-display uppercase text-base mb-2" style={{ letterSpacing: '0.02em' }}>
              Student sign in
            </div>
            <p className="lb-sub" style={{ fontSize: 13, marginBottom: 16, marginTop: 0 }}>
              Only accounts on these domains can sign in: @ds, @es, @mg and @ae.study.iitm.ac.in.
            </p>

            {errorMessage && (
              <div
                className="lb-mono text-xs mb-4 px-3 py-2 flex items-start gap-2"
                style={{
                  color: 'var(--c-red)',
                  border: '1px solid var(--c-red)',
                  background: 'rgba(255,87,87,0.08)',
                }}
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              onClick={handleGoogleSignIn}
              className="lb-btn-primary lb-btn-lg w-full justify-center"
            >
              <svg width="16" height="16" viewBox="0 0 48 48" fill="none">
                <path d="M44.5 20H24v8.5h11.8C34.7 33.9 30.1 37 24 37c-7.2 0-13-5.8-13-13s5.8-13 13-13c3.1 0 5.9 1.1 8.1 2.9l6.4-6.4C34.6 4.1 29.6 2 24 2 11.8 2 2 11.8 2 24s9.8 22 22 22c11 0 21-8 21-22 0-1.3-.2-2.7-.5-4z" fill="currentColor" />
              </svg>
              CONTINUE WITH GOOGLE
            </button>
          </Brackets>

          <p className="lb-mono text-xs mt-2" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
            By signing in you agree to our{' '}
            <Link to="/privacy-policy" style={{ color: 'var(--c-yellow)', textDecoration: 'underline' }}>privacy policy</Link>.
          </p>
        </div>
      </section>
    </Layout>
  );
}
