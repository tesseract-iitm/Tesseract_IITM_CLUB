import { useEffect } from 'react';

// Join now goes to the Google Form (Core Team); this page is a redirect for old links.

export default function JoinCorePage() {
  useEffect(() => {
    window.location.replace('https://forms.gle/NFLeVpiFziPjYY2m8');
  }, []);

  return <PageLoader />;
}

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center" style={{ background: '#000' }}>
    <div className="lb-bracket t-yellow" style={{ padding: '24px 40px', textAlign: 'center' }}>
      <p className="lb-mono" style={{ color: 'var(--c-green)', fontSize: '12px', letterSpacing: '0.02em', margin: 0 }}>
        Loading...
      </p>
    </div>
  </div>
);
