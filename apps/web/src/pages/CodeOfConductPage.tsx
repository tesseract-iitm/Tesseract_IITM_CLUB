import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { Brackets, KickerHeading } from '@/components/tesseract';

const CONTACT_EMAIL = 'esports.club@study.iitm.ac.in';

interface Section {
  id: string;
  title: string;
  intro?: string;
  points: Array<{ label?: string; text: string; email?: boolean }>;
  outro?: string;
}

// Sections 1 to 8 are the wording of the club's official document. Change them here only when that document changes.
const SECTIONS: Section[] = [
  {
    id: 'respect',
    title: 'Respect and Inclusivity',
    points: [
      { text: 'All members must treat one another with dignity and respect, regardless of background, identity, opinions, or experience level.' },
      { text: 'Discrimination, harassment, bullying, hate speech, or derogatory behavior of any kind will not be tolerated.' },
      { text: 'Members are expected to engage in healthy discussions while maintaining civility, even during disagreements.' },
      { text: 'Inclusive language should be used at all times, and members should avoid assumptions about others.' },
    ],
  },
  {
    id: 'professional-conduct',
    title: 'Professional Conduct',
    points: [
      { text: 'Members must maintain professionalism in all TES-related interactions, including meetings, events, online discussions, WhatsApp/GSpace groups, and official communications.' },
      { text: 'Offensive language, personal attacks, or inappropriate behavior toward any member or core team representative is strictly prohibited.' },
      { text: 'Instructions and guidelines shared by the core team during activities or events must be followed.' },
    ],
  },
  {
    id: 'content',
    title: 'Content Guidelines',
    points: [
      { text: 'Sharing obscene, explicit, age-restricted, offensive, or inappropriate content (text, images, videos, voice notes, stickers, or links) is not permitted.' },
      { text: 'Spam, excessive messaging, repeated forwards, irrelevant content, or unsolicited promotions are prohibited unless explicitly approved by the core team.' },
      { text: 'External links (social media, promotions, surveys, etc.) may be shared only with prior permission from a core member.' },
      { text: 'Members are expected to actively participate in community discussions and activities. TES community is meant for engagement, gaming, and fun, not merely for sharing PR or promotional content.' },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy and Personal Boundaries',
    points: [
      { text: 'Members must respect the privacy of others.' },
      { text: 'Personal information, private conversations, screenshots, recordings, or internal group discussions must not be shared outside official TES platforms without explicit consent.' },
      { text: 'Direct messaging other members without consent is discouraged unless related to official TIG activities.' },
    ],
  },
  {
    id: 'fair-participation',
    title: 'Fair Participation and Responsibility',
    points: [
      { text: 'Members are expected to participate honestly and fairly in all TES events and activities.' },
      { text: 'Cheating, manipulation, misrepresentation, or unfair practices during events will result in disciplinary action.' },
      { text: 'Members are responsible for their words and actions. If harm or discomfort is caused, accountability and corrective behavior are expected.' },
    ],
  },
  {
    id: 'reporting',
    title: 'Reporting Concerns and Grievance Redressal',
    points: [
      { text: 'Any member who experiences or witnesses a violation of this Code of Conduct is encouraged to report it promptly.' },
      { text: 'Concerns can be raised confidentially to the Core Team at:', email: true },
      { text: 'All reports will be reviewed seriously and handled with confidentiality, in accordance with IITM BS policies.' },
    ],
  },
  {
    id: 'enforcement',
    title: 'Enforcement and Disciplinary Action',
    intro: 'Violations of this Code of Conduct may result in the following actions, depending on severity:',
    points: [
      { label: 'First instance:', text: 'Verbal or written warning' },
      { label: 'Repeated violations:', text: 'Temporary restriction from group activities or communication platforms' },
      { label: 'Serious misconduct:', text: 'Removal from the Interest Group and escalation to relevant IITM BS authorities' },
    ],
    outro: 'Zero tolerance will be applied for severe harassment, hate speech, or distribution of harmful content.',
  },
  {
    id: 'membership',
    title: 'Membership and Communication Platforms',
    points: [
      { text: 'Official communication will take place via approved platforms such as WhatsApp and GSpace.' },
      { text: 'Voluntary exit from official TES groups will be considered a withdrawal from the Interest Group. Re-entry may only be permitted with approval from the core team under special circumstances.' },
    ],
  },
  // Not in the club's document: added for the website. Keep it true to what the site really does.
  {
    id: 'your-data',
    title: 'Your Data on This Website',
    intro: 'We take care of the information you share when you sign in to this website.',
    points: [
      { text: 'Sign-in is handled by Google. We receive only your name, email address, and profile photo, and we never see your Google password.' },
      { text: 'We use your information only to run club activities, such as event registrations, attendance, certificates, and games. We do not sell it.' },
      { text: 'The website uses a secure (HTTPS) connection, and only authorised members of the core team can open member and registration records.' },
      { text: 'Your name and profile photo may be visible to others, for example on leaderboards.' },
      { text: 'To see, correct, or delete your data, write to us at:', email: true },
    ],
  },
];

function EmailLink() {
  return (
    <a
      href={`mailto:${CONTACT_EMAIL}`}
      className="break-all underline underline-offset-4 hover:no-underline"
      style={{ color: 'var(--c-yellow)' }}
    >
      {CONTACT_EMAIL}
    </a>
  );
}

export default function CodeOfConductPage() {
  return (
    <Layout>
      <SEO
        title="Code of Conduct"
        description="Community guidelines and code of conduct for members of the TESSERACT Esports Society, IIT Madras BS Program."
        url="/code-of-conduct"
      />
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-10 sm:py-20">
        <KickerHeading kicker="// Tesseract Esports Society · Community Guidelines" title="Code of" accent="Conduct" size="lg" />
        <div className="mt-6 max-w-3xl space-y-4 font-sans text-base leading-relaxed text-[var(--fg-dim)]">
          <p>
            This Code of Conduct outlines the expectations for all members of the TESSERACT Esports Society (TES).
            The objective is to maintain a safe, inclusive, respectful, and productive environment for participation,
            collaboration, and community engagement.
          </p>
          <p>All members are expected to read, understand, and adhere to the guidelines stated below.</p>
        </div>

        <div className="mt-12 grid gap-12 lg:grid-cols-[260px_minmax(0,1fr)]">
          <nav aria-label="Sections" className="hidden self-start lg:block">
            <ol className="space-y-3 border-l border-[var(--line)] pl-5 font-sans text-sm">
              {SECTIONS.map((section, i) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-[var(--fg-dim)] transition-colors hover:text-[var(--c-yellow)] focus-visible:text-[var(--c-yellow)]"
                  >
                    {i + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="min-w-0 max-w-3xl space-y-12">
            {SECTIONS.map((section, i) => (
              <section key={section.id} id={section.id} className="scroll-mt-24" aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`} className="font-display text-xl leading-snug sm:text-2xl">
                  <span style={{ color: 'var(--c-yellow)' }}>{i + 1}.</span> {section.title}
                </h2>
                <div className="mt-4 space-y-4 font-sans text-base leading-relaxed text-[var(--fg-dim)]">
                  {section.intro ? <p>{section.intro}</p> : null}
                  <ul className="list-disc space-y-3 pl-5 marker:text-[var(--c-yellow)]">
                    {section.points.map((point) => (
                      <li key={point.text}>
                        {point.label ? <strong className="text-[var(--fg)]">{point.label} </strong> : null}
                        {point.text}
                        {point.email ? <> <EmailLink /></> : null}
                      </li>
                    ))}
                  </ul>
                  {section.outro ? <p className="text-[var(--fg)]">{section.outro}</p> : null}
                </div>
              </section>
            ))}

            <Brackets accent="yellow">
              <h2 className="font-display text-xl sm:text-2xl">Conclusion</h2>
              <p className="mt-4 font-sans text-base leading-relaxed text-[var(--fg-dim)]">
                By joining the TESSERACT Esports Society, all members agree to abide by this Code of Conduct. These
                guidelines exist to ensure a respectful, inclusive, and collaborative environment where members can
                participate freely and meaningfully.
              </p>
              <h3 className="mt-6 font-display text-base">Official Contact</h3>
              <p className="mt-2 font-sans text-base"><EmailLink /></p>
            </Brackets>
          </div>
        </div>
      </div>
    </Layout>
  );
}
