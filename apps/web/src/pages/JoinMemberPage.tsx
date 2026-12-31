import { useEffect } from 'react';

// Join now goes to the Google Form (Member); this page is a redirect for old links.

export default function JoinMemberPage() {
  useEffect(() => {
    window.location.replace('https://forms.gle/JKpmoNJ7aKGEo1hj9');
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
