import { Link } from 'react-router-dom';

const SOCIAL_LINKS = [
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/tesseract_iitm',
    icon: 'https://cdn-icons-png.flaticon.com/512/174/174855.png',
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/company/tesseract-iitm',
    icon: 'https://cdn-icons-png.flaticon.com/512/174/174857.png',
  },
  {
    label: 'Discord',
    href: 'https://discord.gg/UFA53dQJdT',
    icon: 'https://cdn-icons-png.flaticon.com/512/2111/2111370.png',
  },
  {
    label: 'Email',
    href: 'mailto:24f3000984@ds.study.iitm.ac.in',
    icon: 'https://cdn-icons-png.flaticon.com/512/732/732200.png',
  },
  {
    label: 'WhatsApp',
    href: 'https://chat.whatsapp.com/LRgZ03jPCJLAfKt5Nl3G7H',
    icon: 'https://cdn-icons-png.flaticon.com/512/733/733585.png',
  },
  {
    label: 'YouTube',
    href: 'https://www.youtube.com/@Tesseract-i5t',
    icon: 'https://cdn-icons-png.flaticon.com/512/1384/1384060.png',
  },
];

// Flaticon's free licence requires these credits.
const ICON_CREDITS = [
  { label: 'Instagram by Freepik', href: 'https://www.flaticon.com/free-icons/instagram' },
  { label: 'LinkedIn by Ruslan Babkin', href: 'https://www.flaticon.com/free-icons/linkedin' },
  { label: 'Discord by Pixel perfect', href: 'https://www.flaticon.com/free-icons/discord' },
  { label: 'Email by Pixel perfect', href: 'https://www.flaticon.com/free-icons/email' },
  { label: 'WhatsApp by Fathema Khanom', href: 'https://www.flaticon.com/free-icons/whatsapp' },
  { label: 'YouTube by Freepik', href: 'https://www.flaticon.com/free-icons/youtube' },
];

const EMAIL_DOMAINS = [
  '@ds.study.iitm.ac.in',
  '@es.study.iitm.ac.in',
  '@mg.study.iitm.ac.in',
  '@ae.study.iitm.ac.in',
];

export function Footer() {
  return (
    <footer className="tf-root">
      <div className="tf-main">
        <div className="tf-brand">
          <img src="/tesseract-logo.png" alt="Tesseract" className="tf-logo" />
          <div className="tf-brand-text">
            <div className="tf-wordmark">TESSERACT</div>
            <div className="tf-tag">Official Esports Society, IIT Madras BS</div>
            <div className="tf-social" style={{ marginTop: 12, flexWrap: 'wrap' }}>
              {SOCIAL_LINKS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  title={s.label}
                >
                  <img src={s.icon} alt="" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="tf-cols">
          <div className="tf-col">
            <h4>Explore</h4>
            <Link to="/">Home</Link>
            <Link to="/games">Games</Link>
            <Link to="/events">Events</Link>
            <Link to="/leaderboard">Leaderboard</Link>
          </div>
          <div className="tf-col">
            <h4>Get involved</h4>
            <Link to="/join">Join Us</Link>
            {/* Served as a static page outside the SPA, so it needs a real navigation. */}
            <a href="/recruitment">Recruitment</a>
            <Link to="/partner-with-us">Partner With Us</Link>
          </div>
          <div className="tf-col">
            <h4>Society</h4>
            <Link to="/members">Team</Link>
            <Link to="/announcements">Announcements</Link>
            <Link to="/verify">Verify Certificate</Link>
            <Link to="/privacy-policy">Privacy Policy</Link>
          </div>
          <div className="tf-col">
            <h4>Who can sign in</h4>
            {EMAIL_DOMAINS.map((domain) => (
              <div key={domain} className="tf-domain">{domain}</div>
            ))}
          </div>
        </div>
      </div>

      <div className="tf-strip">
        <div className="tf-legal">© {new Date().getFullYear()} Tesseract, IIT Madras BS</div>
        <div className="tf-credits">
          Icons from Flaticon:{' '}
          {ICON_CREDITS.map((c, i) => (
            <span key={c.href}>
              {i > 0 && ', '}
              <a href={c.href} target="_blank" rel="noopener noreferrer">{c.label}</a>
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}
