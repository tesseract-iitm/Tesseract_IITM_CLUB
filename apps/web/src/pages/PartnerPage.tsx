import { motion, MotionConfig } from 'framer-motion';
import { Copy, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { Brackets, TesseractHero, type Accent } from '@/components/tesseract';

const PARTNER_EMAIL = 'esports.club@study.iitm.ac.in';

const MAILTO = `mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent('Partnership with Tesseract')}&body=${encodeURIComponent(
  'Hi Tesseract team,\n\nOrganisation:\nWhat we have in mind:\nPreferred dates (if any):\n\nThanks,\n',
)}`;

const WAYS: Array<{ tag: string; accent: Accent; title: string; body: string }> = [
  {
    tag: '01 · sponsor',
    accent: 'yellow',
    title: 'SPONSOR AN EVENT',
    body: 'Support a tournament, game night or festival event with prizes, funding or gear.',
  },
  {
    tag: '02 · collaborate',
    accent: 'green',
    title: 'HOST SOMETHING TOGETHER',
    body: 'Student clubs, societies and colleges: bring an idea and we will plan a joint event around it.',
  },
  {
    tag: '03 · games',
    accent: 'blue',
    title: 'BRING YOUR GAME',
    body: 'Studios and gaming communities can run a playtest, workshop or showcase with our players.',
  },
];

const STEPS = [
  { title: 'WRITE TO US', body: 'Tell us who you are and what you have in mind.' },
  { title: 'WE TALK', body: 'Our sponsorship team gets back to you to work out the details.' },
  { title: 'GAME ON', body: 'We plan it, announce it and run it together.' },
];

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(PARTNER_EMAIL);
    toast.success('Email address copied');
  } catch {
    toast.error(`Could not copy. Our address is ${PARTNER_EMAIL}`);
  }
}

function ContactButtons() {
  return (
    <div className="flex flex-wrap gap-3">
      <a href={MAILTO} className="lb-btn-primary">
        <Mail className="h-4 w-4" /> Get in touch
      </a>
      <button type="button" onClick={() => void copyEmail()} className="lb-btn-ghost">
        <Copy className="h-4 w-4" /> Copy email
      </button>
    </div>
  );
}

export default function PartnerPage() {
  return (
    <MotionConfig reducedMotion="user">
      <Layout>
        <SEO
          title="Partner With Us — Tesseract"
          description="Sponsor an event or collaborate with Tesseract, the official Esports Society of the IIT Madras BS Program."
          url="/partner-with-us"
        />

        <section className="lb-hero" style={{ alignItems: 'center' }}>
          <motion.div
            className="lb-hero-left"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div className="lb-hero-label">&gt; player 2, press start…</div>
            <h1 className="lb-headline">
              <span className="lb-h-line">PARTNER</span>
              <span className="lb-h-line lb-h-accent">WITH US.</span>
            </h1>
            <p className="lb-sub">
              Tesseract is the official esports society of the IIT Madras BS program. If you want to sponsor
              an event or build something with our community, we would love to hear from you.
            </p>
            <ContactButtons />
          </motion.div>
          <motion.div
            className="lb-hero-right"
            style={{ minHeight: 360 }}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          >
            <div className="lb-viz-ring" />
            <TesseractHero size={320} speed={0.7} glow />
          </motion.div>
        </section>

        <section className="lb-modules">
          <div className="lb-sect-head">
            <div>
              <div className="lb-kicker">// ways_to_partner</div>
              <h2 className="lb-section-title">CHOOSE YOUR MODE</h2>
            </div>
          </div>
          <div className="lb-module-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {WAYS.map((way, i) => (
              <motion.div
                key={way.tag}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: i * 0.1 }}
                className={`lb-module-wrap lb-c-${way.accent}`}
              >
                <Brackets tag={way.tag} accent={way.accent}>
                  <div className="lb-module" style={{ minHeight: 150 }}>
                    <h3 className="lb-module-title">{way.title}</h3>
                    <p className="lb-module-desc">{way.body}</p>
                  </div>
                </Brackets>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="lb-board-section">
          <Brackets tag="how_it_works" accent="yellow">
            <ol className="grid grid-cols-1 gap-8 p-2 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <div className="font-display text-3xl" style={{ color: 'var(--c-yellow)' }}>
                    {i + 1}
                  </div>
                  <h3 className="mt-2 font-display text-lg uppercase">{step.title}</h3>
                  <p className="mt-1 text-sm text-[var(--fg-dim)]">{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] p-2 pt-6">
              <a href={MAILTO} className="lb-mono break-all text-sm hover:underline" style={{ color: 'var(--c-yellow)' }}>
                {PARTNER_EMAIL}
              </a>
              <ContactButtons />
            </div>
          </Brackets>
        </section>
      </Layout>
    </MotionConfig>
  );
}
