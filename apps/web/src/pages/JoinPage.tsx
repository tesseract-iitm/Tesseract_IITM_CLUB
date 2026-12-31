import { ExternalLink } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { Brackets } from '@/components/tesseract';
import { useSettings } from '@/context/SettingsContext';

// Join is handled by the embedded Google Form (Google sign-in + email capture), so it needs no site login.
const MEMBER_FORM_URL = 'https://forms.gle/JKpmoNJ7aKGEo1hj9';
const MEMBER_FORM_EMBED_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfujt0kKmMSgUat4u8gssL7Rxv8wyE4bRuYnnJWGe4fXwpdZw/viewform?embedded=true';

export default function JoinPage() {
  const { settings } = useSettings();
  const hiringOpen = settings?.hiringEnabled !== false;

  return (
    <Layout>
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="mb-8">
          <h1 className="lb-headline mt-2">
            <span className="lb-h-line">JOIN AS A </span>
            <span className="lb-h-line lb-h-accent">MEMBER</span>
          </h1>
          <p className="lb-sub mt-3 max-w-2xl">
            Fill in the form below to join the community and hear about events, tournaments and
            game nights. You do not need to sign in to this website first.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            {hiringOpen && (
              <a
                href={MEMBER_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="lb-mono text-xs inline-flex items-center gap-1.5 px-3 py-1.5 transition-colors hover:opacity-80"
                style={{
                  border: '1px solid var(--line-2)',
                  color: 'var(--c-yellow)',
                  letterSpacing: '0.02em',
                  textDecoration: 'none',
                }}
              >
                Open in a new tab <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>

        {hiringOpen ? (
          <Brackets tag="Membership form">
            <div
              className="w-full overflow-hidden"
              style={{
                background: '#fff',
                border: '1px solid var(--line-2)',
              }}
            >
              <iframe
                src={MEMBER_FORM_EMBED_URL}
                title="Tesseract Membership Form"
                className="w-full block border-0"
                style={{ height: 'min(1400px, 85vh)', minHeight: 720 }}
                loading="lazy"
              >
                Loading membership form…
              </iframe>
            </div>
            <div className="lb-mono text-xs mt-3 px-1 flex flex-wrap items-center justify-between gap-2" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
              <span>Form not loading?</span>
              <a
                href={MEMBER_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--c-yellow)', textDecoration: 'none' }}
              >
                Open it on Google Forms <ExternalLink size={10} />
              </a>
            </div>
          </Brackets>
        ) : (
          <Brackets>
            <div
              className="lb-mono text-xs px-4 py-6 text-center"
              style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}
            >
              Membership is closed right now. Follow our social media pages for the next intake.
            </div>
          </Brackets>
        )}
      </section>
    </Layout>
  );
}
