import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { BreadcrumbSchema } from '@/components/ui/schema';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bell, Calendar, AlertCircle, Info, AlertTriangle, Pin, Star, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import type { Announcement, Poll } from '@/lib/api';
import { PollCard } from '@/components/polls/PollCard';
import { formatDate } from '@/lib/dateUtils';
import { processImageUrl } from '@/lib/imageUtils';

const priorityConfig = {
  LOW: { color: 'bg-gray-100 dark:bg-surface-2 text-gray-700 dark:text-zinc-300 border-gray-300 dark:border-zinc-700', icon: Info },
  MEDIUM: { color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-300', icon: Bell },
  HIGH: { color: 'bg-orange-100 dark:bg-orange-100 text-orange-700 dark:text-orange-400 border-orange-300', icon: AlertTriangle },
  URGENT: { color: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-300', icon: AlertCircle },
};

const priorityLabel = { ALL: 'All', URGENT: 'Urgent', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');

  useEffect(() => {
    const loadAnnouncements = async () => {
      try {
        const [announcementData, pollData] = await Promise.all([
          api.getAnnouncements(),
          api.getPolls({ limit: 6 }),
        ]);
        setAnnouncements(announcementData);
        setPolls(pollData);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load announcements');
      } finally {
        setLoading(false);
      }
    };
    loadAnnouncements();
  }, []);

  const filteredAnnouncements = filter === 'ALL' 
    ? announcements 
    : announcements.filter(a => a.priority === filter);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  return (
    <Layout>
      <SEO 
        title="Announcements"
        description="News and updates from Tesseract, the esports society of the IIT Madras BS programme."
        url="/announcements"
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: 'https://tesseract.iitm.ac.in' },
          { name: 'Announcements', url: 'https://tesseract.iitm.ac.in/announcements' },
        ]}
      />
      <section className="py-12 sm:py-20 bg-[var(--bg)] min-h-screen">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-8"
          >
            <h1 className="lb-headline" style={{ marginBottom: 16 }}>ANNOUNCEMENTS</h1>
            <p className="text-base sm:text-lg text-gray-600 dark:text-zinc-400 max-w-2xl">
              News and updates from the society.
            </p>
          </motion.div>

          {/* Priority Filter */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="flex flex-wrap gap-2 mb-8"
          >
            {(['ALL', 'URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const).map((priority) => (
              <button
                key={priority}
                onClick={() => setFilter(priority)}
                aria-pressed={filter === priority}
                className={`lb-pill${filter === priority ? ' active' : ''}`}
              >
                {priorityLabel[priority]}
              </button>
            ))}
          </motion.div>

          {/* Loading State */}
          {loading && (
            <div className="text-center py-12">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-amber-600 border-r-transparent"></div>
              <p className="mt-4 text-gray-600 dark:text-zinc-400">Loading announcements...</p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="text-center py-12">
              <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-lg p-6 max-w-md mx-auto">
                <AlertCircle className="h-12 w-12 text-red-500 dark:text-red-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-red-700 dark:text-red-300 mb-2">Error Loading Announcements</h3>
                <p className="text-red-600 dark:text-red-400">{error}</p>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && filteredAnnouncements.length === 0 && polls.length === 0 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-12"
            >
              <Bell className="h-16 w-16 text-gray-400 dark:text-zinc-500 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 dark:text-zinc-300 mb-2">
                No announcements found
              </h3>
              <p className="text-gray-500 dark:text-zinc-400">
                {filter === 'ALL' 
                  ? 'Nothing has been posted yet.' 
                  : `No ${filter.toLowerCase()} priority announcements right now.`}
              </p>
            </motion.div>
          )}

          {!loading && !error && polls.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="mb-10"
            >
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold text-amber-900">Open Polls</h2>
                  <p className="text-sm text-gray-600 dark:text-zinc-400">
                    You can leave feedback on a poll after voting.
                  </p>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {polls.map((poll) => (
                  <PollCard key={poll.id} poll={poll} actionLabel="Vote now" />
                ))}
              </div>
            </motion.div>
          )}

          {/* Announcements Grid */}
          {!loading && !error && filteredAnnouncements.length > 0 && (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-7xl mx-auto"
            >
            {filteredAnnouncements.map((announcement) => {
              const config = priorityConfig[announcement.priority];
              const Icon = config.icon;
              const displayText = announcement.shortDescription || announcement.body;
              const hasImage = !!announcement.imageUrl;

              return (
                <motion.div
                  key={announcement.id}
                  variants={itemVariants}
                >
                  <Link to={`/announcements/${announcement.slug || announcement.id}`} className="block h-full">
                    <Card className="h-full transition-all duration-300 border-edge-default bg-surface-1 overflow-hidden group">
                      {/* Image Header */}
                      {hasImage && (
                        <div className="relative h-40 overflow-hidden">
                          <img
                            src={processImageUrl(announcement.imageUrl!, 'card')}
                            alt={announcement.title}
                            className="w-full h-full object-cover transition-transform duration-500"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                          {/* Overlay badges */}
                          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                            {announcement.pinned && (
                              <Badge variant="outline" className="border-edge-strong bg-surface-2 text-fg text-xs">
                                <Pin className="h-3 w-3 mr-1" />
                                Pinned
                              </Badge>
                            )}
                            {announcement.featured && (
                              <Badge variant="outline" className="border-edge-strong bg-surface-2 text-fg text-xs">
                                <Star className="h-3 w-3 mr-1" />
                                Featured
                              </Badge>
                            )}
                          </div>
                        </div>
                      )}
                      <CardHeader className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${config.color}`}>
                              <Icon className="h-3.5 w-3.5" />
                              {priorityLabel[announcement.priority]}
                            </div>
                            {!hasImage && announcement.pinned && (
                              <Badge variant="outline" className="border-edge-strong bg-surface-2 text-fg text-xs">
                                <Pin className="h-3 w-3 mr-1" />
                                Pinned
                              </Badge>
                            )}
                            {!hasImage && announcement.featured && (
                              <Badge variant="outline" className="border-edge-strong bg-surface-2 text-fg text-xs">
                                <Star className="h-3 w-3 mr-1" />
                                Featured
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-zinc-400 shrink-0">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDate(announcement.createdAt)}
                          </div>
                        </div>
                        <CardTitle className="text-lg sm:text-xl text-amber-900 leading-tight group-hover:text-amber-700 transition-colors line-clamp-2">
                          {announcement.title}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-gray-600 dark:text-zinc-400 text-sm leading-relaxed line-clamp-3">
                          {displayText.replace(/[#*_`~[\]]/g, '').slice(0, 150)}
                          {displayText.length > 150 ? '...' : ''}
                        </p>
                        
                        {/* Tags */}
                        {announcement.tags && announcement.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {announcement.tags.slice(0, 3).map((tag, idx) => (
                              <span key={idx} className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                                {tag}
                              </span>
                            ))}
                            {announcement.tags.length > 3 && (
                              <span className="text-xs text-gray-500 dark:text-zinc-400">+{announcement.tags.length - 3} more</span>
                            )}
                          </div>
                        )}
                        
                        {/* Footer */}
                        <div className="mt-4 pt-3 border-t border-amber-100 flex items-center justify-between">
                          {announcement.creator && (
                            <p className="text-xs text-gray-500 dark:text-zinc-400">
                              By <span className="font-medium text-amber-700">{announcement.creator.name}</span>
                            </p>
                          )}
                          <span className="text-xs text-amber-600 font-medium flex items-center gap-1 group-hover:gap-2 transition-all">
                            Read more <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
          )}
        </div>
      </section>
    </Layout>
  );
}
