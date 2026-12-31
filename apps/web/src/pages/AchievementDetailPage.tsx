import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { AchievementSchema, BreadcrumbSchema } from '@/components/ui/schema';
import { Markdown } from '@/components/ui/markdown';
import { InlineMarkdown } from '@/components/ui/inline-markdown';
import { LightboxGallery } from '@/components/media/LightboxGallery';
import { Brackets } from '@/components/tesseract';
import { api, type Achievement } from '@/lib/api';
import { formatDate } from '@/lib/dateUtils';
import { processImageUrl } from '@/lib/imageUtils';

export default function AchievementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [achievement, setAchievement] = useState<Achievement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchAchievement = async () => {
      if (!id) return;
      try {
        setLoading(true);
        setError(null);
        setAchievement(await api.getAchievement(id));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load achievement');
      } finally {
        setLoading(false);
      }
    };
    void fetchAchievement();
  }, [id]);

  const handleShare = async () => {
    if (!achievement) return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: achievement.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch {
      // The user closed the share sheet.
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex min-h-[60vh] items-center justify-center gap-3 text-[var(--fg-mute)]">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading achievement...
        </div>
      </Layout>
    );
  }

  if (error || !achievement) {
    return (
      <Layout>
        <SEO title="Achievement Not Found" description="This achievement could not be found." noIndex={true} />
        <div className="mx-auto max-w-xl px-5 py-24">
          <Brackets>
            <h1 className="text-2xl font-semibold text-white">Achievement not found</h1>
            <p className="mb-6 mt-2 text-[var(--fg-dim)]">
              {error || 'It does not exist or has been removed.'}
            </p>
            <Link to="/achievements" className="lb-btn-ghost">
              <ArrowLeft className="h-4 w-4" /> Back to achievements
            </Link>
          </Brackets>
        </div>
      </Layout>
    );
  }

  const coverImage = achievement.imageUrl ? processImageUrl(achievement.imageUrl, 'cover') : null;
  const gallery = achievement.imageGallery ?? [];
  const path = `/achievements/${achievement.slug || achievement.id}`;

  return (
    <Layout>
      <SEO
        title={achievement.title}
        description={achievement.shortDescription || achievement.description}
        url={path}
        image={achievement.imageUrl}
      />
      <AchievementSchema
        title={achievement.title}
        description={achievement.shortDescription || achievement.description}
        image={achievement.imageUrl || 'https://tesseract.iitm.ac.in/logo.png'}
        datePublished={achievement.createdAt}
        dateModified={achievement.updatedAt || achievement.createdAt}
        slug={achievement.slug || achievement.id}
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: 'https://tesseract.iitm.ac.in' },
          { name: 'Achievements', url: 'https://tesseract.iitm.ac.in/achievements' },
          { name: achievement.title, url: `https://tesseract.iitm.ac.in${path}` },
        ]}
      />

      <article className="mx-auto max-w-4xl px-5 pb-16 pt-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link to="/achievements" className="lb-btn-ghost lb-btn-sm">
            <ArrowLeft className="h-4 w-4" /> Achievements
          </Link>
          <button type="button" onClick={() => void handleShare()} className="lb-btn-ghost lb-btn-sm">
            <Share2 className="h-4 w-4" /> Share
          </button>
        </div>

        {coverImage && (
          <img
            src={coverImage}
            alt={achievement.title}
            className="mb-8 max-h-[480px] w-full rounded-lg border border-[var(--line)] object-cover"
          />
        )}

        <h1 className="lb-section-title">{achievement.title}</h1>
        <p className="mt-3 text-sm text-[var(--fg-mute)]">
          {[achievement.achievedBy, achievement.eventName, formatDate(achievement.date)].filter(Boolean).join(', ')}
        </p>

        {achievement.tags && achievement.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--fg-mute)]">
            {achievement.tags.map((tag) => (
              <span key={tag} className="rounded border border-[var(--line)] px-2 py-0.5">{tag}</span>
            ))}
          </div>
        )}

        {achievement.shortDescription && (
          <div className="mt-8 text-lg leading-relaxed text-white">
            <InlineMarkdown>{achievement.shortDescription}</InlineMarkdown>
          </div>
        )}

        <div className="prose prose-invert mt-6 max-w-none">
          <Markdown>{achievement.description}</Markdown>
          {achievement.content && <Markdown>{achievement.content}</Markdown>}
        </div>

        {gallery.length > 0 && (
          <div className="mt-12">
            <h2 className="mb-5 text-xl font-semibold text-white">Photos</h2>
            <LightboxGallery images={gallery} imageAltPrefix="Achievement photo" />
          </div>
        )}
      </article>
    </Layout>
  );
}
