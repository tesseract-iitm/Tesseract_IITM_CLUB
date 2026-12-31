import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Trophy } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { BreadcrumbSchema } from '@/components/ui/schema';
import { InlineMarkdown } from '@/components/ui/inline-markdown';
import { Brackets, Pill } from '@/components/tesseract';
import { api, type Achievement } from '@/lib/api';
import { formatDate } from '@/lib/dateUtils';
import { processImageUrl } from '@/lib/imageUtils';

function AchievementCard({ achievement }: { achievement: Achievement }) {
  const coverImage = achievement.imageUrl ? processImageUrl(achievement.imageUrl, 'card') : null;

  return (
    <Link
      to={`/achievements/${achievement.slug || achievement.id}`}
      className="flex h-full flex-col overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface-1)] transition-colors hover:border-[var(--c-yellow)]"
    >
      <div className="aspect-[16/10] bg-[var(--surface-2)]">
        {coverImage ? (
          <img src={coverImage} alt={achievement.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Trophy className="h-10 w-10 text-[var(--fg-faint)]" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="text-sm text-[var(--fg-mute)]">
          {formatDate(achievement.date)}
          {achievement.eventName ? `, ${achievement.eventName}` : ''}
        </div>
        <h3 className="line-clamp-2 text-lg font-semibold text-white">{achievement.title}</h3>
        <div className="line-clamp-3 text-sm leading-relaxed text-[var(--fg-dim)]">
          <InlineMarkdown>{achievement.shortDescription || achievement.description}</InlineMarkdown>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-xs text-[var(--fg-mute)]">
          {achievement.achievedBy && <span className="text-sm text-[var(--fg-dim)]">{achievement.achievedBy}</span>}
          {achievement.tags?.slice(0, 3).map((tag) => (
            <span key={tag} className="rounded border border-[var(--line)] px-2 py-0.5">{tag}</span>
          ))}
        </div>
      </div>
    </Link>
  );
}

function AchievementGrid({ achievements }: { achievements: Achievement[] }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {achievements.map((achievement) => (
        <AchievementCard key={achievement.id} achievement={achievement} />
      ))}
    </div>
  );
}

export default function AchievementsPage() {
  const [activeYear, setActiveYear] = useState('All');
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAchievements = async () => {
      try {
        setLoading(true);
        setError(null);
        setAchievements(await api.getAchievements());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load achievements');
      } finally {
        setLoading(false);
      }
    };
    void fetchAchievements();
  }, []);

  const yearOf = (a: Achievement) => new Date(a.date).getFullYear().toString();
  const years = ['All', ...[...new Set(achievements.map(yearOf))].sort((a, b) => Number(b) - Number(a))];

  const visible = activeYear === 'All' ? achievements : achievements.filter((a) => yearOf(a) === activeYear);
  const featured = visible.filter((a) => a.featured);
  const others = visible.filter((a) => !a.featured);

  return (
    <Layout>
      <SEO
        title="Achievements"
        description="Achievements of Tesseract, the esports society of the IIT Madras BS programme."
        url="/achievements"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: 'https://tesseract.iitm.ac.in' },
          { name: 'Achievements', url: 'https://tesseract.iitm.ac.in/achievements' },
        ]}
      />

      <section className="mx-auto max-w-7xl px-5 pb-10 pt-14 lg:px-10">
        <h1 className="lb-headline" style={{ marginBottom: 16 }}>ACHIEVEMENTS</h1>
        <p className="lb-sub" style={{ marginBottom: 0 }}>
          Results and milestones from our members and teams.
        </p>
        {years.length > 2 && (
          <div className="mt-8 flex flex-wrap gap-2">
            {years.map((year) => (
              <Pill key={year} active={activeYear === year} onClick={() => setActiveYear(year)}>
                {year}
              </Pill>
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-16 lg:px-10">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-20 text-[var(--fg-mute)]">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading achievements...
          </div>
        ) : error ? (
          <Brackets>
            <div className="py-8 text-center">
              <p className="mb-4 text-[var(--error-fg)]">{error}</p>
              <button type="button" onClick={() => window.location.reload()} className="lb-btn-ghost">
                Try again
              </button>
            </div>
          </Brackets>
        ) : visible.length === 0 ? (
          <Brackets>
            <p className="py-8 text-center text-[var(--fg-mute)]">No achievements have been added yet.</p>
          </Brackets>
        ) : (
          <div className="space-y-12">
            {featured.length > 0 && (
              <div>
                <h2 className="mb-5 text-xl font-semibold text-white">Featured</h2>
                <AchievementGrid achievements={featured} />
              </div>
            )}
            {others.length > 0 && (
              <div>
                {featured.length > 0 && <h2 className="mb-5 text-xl font-semibold text-white">All achievements</h2>}
                <AchievementGrid achievements={others} />
              </div>
            )}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-10 lg:px-10">
        <Brackets>
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold text-white">Partner with us</h2>
              <p className="mt-1 text-sm text-[var(--fg-dim)]">
                Sponsor a tournament or host an event with the society.
              </p>
            </div>
            <Link to="/partner-with-us" className="lb-btn-primary">See how it works</Link>
          </div>
        </Brackets>
      </section>
    </Layout>
  );
}
