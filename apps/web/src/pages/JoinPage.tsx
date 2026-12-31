import { ExternalLink, Users2 } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { Brackets, GateBar, MetaChip } from '@/components/tesseract';
import { useSettings } from '@/context/SettingsContext';

// Join is handled by the embedded Google Form (Google sign-in + email capture) — no site login, no backend.
const MEMBER_FORM_URL = 'https://forms.gle/JKpmoNJ7aKGEo1hj9';
const MEMBER_FORM_EMBED_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfujt0kKmMSgUat4u8gssL7Rxv8wyE4bRuYnnJWGe4fXwpdZw/viewform?embedded=true';

export default function JoinPage() {
  const { settings } = useSettings();
  const hiringOpen = settings?.hiringEnabled !== false;

  return (
    <Layout>
      <GateBar />

      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-20">
        <div className="mb-8">
          <div className="lb-kicker">// join.tesseract</div>
          <h1 className="lb-headline mt-2">
            <span className="lb-h-line">JOIN AS A </span>
            <span className="lb-h-line lb-h-accent">MEMBER.</span>
          </h1>
          <p className="lb-sub mt-3 max-w-2xl">
            Drop into the community for events, tournaments, and game nights. Fill out the
            membership form below — no website login required.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <MetaChip label="STATUS" value={hiringOpen ? 'open' : 'closed'} accent={hiringOpen ? 'green' : 'red'} />
            <MetaChip label="DOMAIN" value="iitm.bs" accent="blue" />
            {hiringOpen && (
              <a
                href={MEMBER_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="lb-mono text-[10px] inline-flex items-center gap-1.5 px-3 py-1.5 transition-colors hover:opacity-80"
                style={{
                  border: '1px solid var(--line-2)',
                  color: 'var(--c-yellow)',
                  letterSpacing: '0.12em',
                  textDecoration: 'none',
                }}
              >
                OPEN IN NEW TAB <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>

        {hiringOpen ? (
          <Brackets tag="membership.form" accent="yellow">
            <div className="flex items-center gap-3 mb-4 px-1">
              <Users2 size={18} style={{ color: 'var(--c-yellow)' }} />
              <span className="lb-mono text-[11px]" style={{ color: 'var(--fg-dim)', letterSpacing: '0.08em' }}>
                // complete the form below to join the community
              </span>
            </div>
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
            <div className="lb-mono text-[10px] mt-3 px-1 flex flex-wrap items-center justify-between gap-2" style={{ color: 'var(--fg-mute)', letterSpacing: '0.06em' }}>
              <span>// trouble loading the embedded form?</span>
              <a
                href={MEMBER_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--c-yellow)', textDecoration: 'none' }}
              >
                OPEN FORM DIRECTLY <ExternalLink size={10} />
              </a>
            </div>
          </Brackets>
        ) : (
          <Brackets tag="status · closed" accent="red">
            <div
              className="lb-mono text-xs px-4 py-6 text-center"
              style={{ color: 'var(--fg-mute)', letterSpacing: '0.06em' }}
            >
              // membership intake is currently <span style={{ color: 'var(--c-red)' }}>closed</span> — follow socials for the next intake
            </div>
          </Brackets>
        )}
      </section>
    </Layout>
  );
}
