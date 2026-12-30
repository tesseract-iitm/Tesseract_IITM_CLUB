import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Link, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { api } from '@/lib/api';
import { AuthProvider } from '@/context/AuthContext';
import { SettingsProvider } from '@/context/SettingsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { CustomCursor } from '@/components/ui/CustomCursor';

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center" style={{ background: '#000' }}>
    <div className="lb-bracket t-yellow" style={{ padding: '24px 40px', textAlign: 'center' }}>
      <div className="lb-bracket-corner lb-c-tl" />
      <div className="lb-bracket-corner lb-c-tr" />
      <div className="lb-bracket-corner lb-c-bl" />
      <div className="lb-bracket-corner lb-c-br" />
      <p className="lb-mono ts-blink" style={{ color: 'var(--c-green)', fontSize: '12px', letterSpacing: '0.15em', margin: 0 }}>
        &gt; loading…
      </p>
    </div>
  </div>
);

function RouteBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

function wrap(element: ReactNode) {
  return <RouteBoundary>{element}</RouteBoundary>;
}

const REDIRECT_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

// Catch-all for unmatched routes. Single-segment paths (e.g. /hustlepreneurs) are
// resolved against admin-managed redirects (api.resolveRedirect) and, if found,
// the browser is sent to the external destination. Everything else is a 404.
// Static/high-value links are additionally pinned in render.yaml for an instant
// server-side 302 that fires before this code ever runs.
function RedirectGate() {
  const location = useLocation();
  const slug = location.pathname.replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
  const isCandidate = REDIRECT_SLUG_PATTERN.test(slug);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['redirect', slug],
    queryFn: () => api.resolveRedirect(slug),
    enabled: isCandidate,
    retry: false,
    staleTime: 0,
  });

  // Defensive: only ever navigate to an absolute http(s) URL. The API validates
  // this on write, but never trust a stored value with `window.location.replace`
  // (a javascript:/data: URL would otherwise execute in this origin).
  const dest = data?.destinationUrl;
  const safeDest = dest && /^https?:\/\//i.test(dest) ? dest : null;

  useEffect(() => {
    if (safeDest) {
      window.location.replace(safeDest);
    }
  }, [safeDest]);

  if (!isCandidate || isError) return <NotFound />;
  if (safeDest) return <PageLoader />;
  return isLoading ? <PageLoader /> : <NotFound />;
}

/**
 * /recruitment is served as a standalone static page (apps/web/public/recruitment.html)
 * so Core Team recruitment keeps working while the API free tier is capped — it
 * collects applications through the Google Form and needs no backend.
 *
 * In production the render.yaml rewrite serves that file directly and this component
 * never renders. It exists for local dev and any host without the rewrite, so every
 * environment lands on the same page.
 *
 * To hand recruitment back to the in-app form: restore
 *   const RecruitmentPage = lazy(() => import('@/pages/RecruitmentPage'));
 * point the route at wrap(<RecruitmentPage />), and drop the /recruitment rewrites
 * from render.yaml.
 */
function StaticRecruitmentRedirect() {
  useEffect(() => {
    window.location.replace('/recruitment.html');
  }, []);
  return <PageLoader />;
}

function ScrollToTop() {
  const location = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.search]);
  return null;
}

// ── Public pages ──────────────────────────────────────────────────────────────
const HomePage               = lazy(() => import('@/pages/HomePage'));
const AboutPage              = lazy(() => import('@/pages/AboutPage'));
const EventsPage             = lazy(() => import('@/pages/EventsPage'));
const EventDetailPage        = lazy(() => import('@/pages/EventDetailPage'));
const QuizPage               = lazy(() => import('@/pages/QuizPage'));
const TeamPage               = lazy(() => import('@/pages/TeamPage'));
const TeamMemberProfilePage  = lazy(() => import('@/pages/TeamMemberProfilePage'));
const AchievementsPage       = lazy(() => import('@/pages/AchievementsPage'));
const AchievementDetailPage  = lazy(() => import('@/pages/AchievementDetailPage'));
const AnnouncementsPage      = lazy(() => import('@/pages/AnnouncementsPage'));
const AnnouncementDetailPage = lazy(() => import('@/pages/AnnouncementDetailPage'));
const SignInPage             = lazy(() => import('@/pages/SignInPage'));
const AuthCallbackPage       = lazy(() => import('@/pages/AuthCallbackPage'));
const OnboardingPage         = lazy(() => import('@/pages/OnboardingPage'));
const PrivacyPolicyPage      = lazy(() => import('@/pages/PrivacyPolicyPage'));
const PartnerPage            = lazy(() => import('@/pages/PartnerPage'));
const VerifyCertificatePage  = lazy(() => import('@/pages/VerifyCertificatePage'));
const JoinPage               = lazy(() => import('@/pages/JoinPage'));
const JoinMemberPage         = lazy(() => import('@/pages/JoinMemberPage'));
const JoinCorePage           = lazy(() => import('@/pages/JoinCorePage'));
const PollDetailPage         = lazy(() => import('@/pages/PollDetailPage'));

// ── Games (new) ───────────────────────────────────────────────────────────────
const GamesPage      = lazy(() => import('@/pages/GamesPage'));
const GameDetailPage = lazy(() => import('@/pages/GameDetailPage'));
const GamePlayRouter = lazy(() => import('@/pages/games/GamePlayRouter'));

// ── Leaderboard (public) ──────────────────────────────────────────────────────
const LeaderboardPage = lazy(() => import('@/pages/LeaderboardPage'));

// ── Dashboard ─────────────────────────────────────────────────────────────────
const DashboardLayout        = lazy(() => import('@/components/dashboard/DashboardLayout'));
const DashboardOverview      = lazy(() => import('@/pages/dashboard/DashboardOverview'));
const DashboardEvents        = lazy(() => import('@/pages/dashboard/DashboardEvents'));
const DashboardAnnouncements = lazy(() => import('@/pages/dashboard/DashboardAnnouncements'));
const DashboardLeaderboard   = lazy(() => import('@/pages/dashboard/DashboardLeaderboard'));
const DashboardCertificates  = lazy(() => import('@/pages/dashboard/DashboardCertificates'));
const CreateEvent            = lazy(() => import('@/pages/dashboard/CreateEvent'));
const CreateAnnouncement     = lazy(() => import('@/pages/dashboard/CreateAnnouncement'));
const ProfilePage            = lazy(() => import('@/pages/dashboard/ProfilePage'));
const ImageUploadTool        = lazy(() => import('@/pages/dashboard/ImageUploadTool'));
const EditTeamProfile        = lazy(() => import('@/pages/dashboard/EditTeamProfile'));
const AttendancePage         = lazy(() => import('@/pages/dashboard/AttendancePage'));
const EventAdminHub          = lazy(() => import('@/components/attendance/EventAdminHub'));

// ── Admin ─────────────────────────────────────────────────────────────────────
const AdminUsersRealtime     = lazy(() => import('@/pages/admin/AdminUsersRealtime'));
const AdminTeam              = lazy(() => import('@/pages/admin/AdminTeam'));
const AdminAchievements      = lazy(() => import('@/pages/admin/AdminAchievements'));
const AdminSettings          = lazy(() => import('@/pages/admin/AdminSettings'));
const AdminEventRegistrations = lazy(() => import('@/pages/admin/AdminEventRegistrations'));
const EditEvent              = lazy(() => import('@/pages/admin/EditEvent'));
const AdminCertificates      = lazy(() => import('@/pages/admin/AdminCertificates'));
const AdminAuditLog          = lazy(() => import('@/pages/admin/AdminAuditLog'));
const AdminMail              = lazy(() => import('@/pages/admin/AdminMail'));
const AdminPublicView        = lazy(() => import('@/pages/admin/AdminPublicView'));
const AdminGameContent       = lazy(() => import('@/pages/admin/AdminGameContent'));
const AdminHiring            = lazy(() => import('@/pages/admin/AdminHiring'));
const AdminRedirects         = lazy(() => import('@/pages/admin/AdminRedirects'));

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { SuperAdminOrPresidentRoute } from '@/components/auth/SuperAdminOrPresidentRoute';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SettingsProvider>
          <ErrorBoundary>
            <Router>
              <ScrollToTop />
              <CustomCursor />
              <Toaster
                position="top-right"
                toastOptions={{ style: { background: 'var(--bg-2)', border: '1px solid var(--line-2)', color: '#fff', fontFamily: '"JetBrains Mono", monospace', borderRadius: 0 } }}
              />
              <Routes>
                {/* ── Public ───────────────────────────────────────────── */}
                <Route path="/"              element={wrap(<HomePage />)} />
                <Route path="/about"         element={wrap(<AboutPage />)} />
                <Route path="/events"        element={wrap(<EventsPage />)} />
                <Route path="/events/:id"    element={wrap(<EventDetailPage />)} />
                <Route path="/quiz"          element={wrap(<QuizPage />)} />
                <Route path="/quizzes"       element={wrap(<QuizPage />)} />
                <Route path="/announcements"     element={wrap(<AnnouncementsPage />)} />
                <Route path="/announcements/:id" element={wrap(<AnnouncementDetailPage />)} />
                <Route path="/team"          element={wrap(<TeamPage />)} />
                <Route path="/team/:slug"    element={wrap(<TeamMemberProfilePage />)} />
                <Route path="/members"       element={wrap(<TeamPage />)} />
                <Route path="/members/:slug" element={wrap(<TeamMemberProfilePage />)} />
                <Route path="/achievements"      element={wrap(<AchievementsPage />)} />
                <Route path="/achievements/:id"  element={wrap(<AchievementDetailPage />)} />
                <Route path="/games"         element={wrap(<GamesPage />)} />
                <Route path="/games/:id"     element={wrap(<GameDetailPage />)} />
                <Route path="/leaderboard"   element={wrap(<LeaderboardPage />)} />
                <Route path="/signin"        element={wrap(<SignInPage />)} />
                <Route path="/signup"        element={wrap(<SignInPage />)} />
                <Route path="/auth/callback" element={wrap(<AuthCallbackPage />)} />
                <Route path="/onboarding"    element={wrap(<OnboardingPage />)} />
                <Route path="/verify"        element={wrap(<VerifyCertificatePage />)} />
                <Route path="/verify/:certId" element={wrap(<VerifyCertificatePage />)} />
                <Route path="/privacy-policy" element={wrap(<PrivacyPolicyPage />)} />
                <Route path="/partner-with-us" element={wrap(<PartnerPage />)} />
                <Route path="/recruitment"   element={<StaticRecruitmentRedirect />} />
                <Route path="/join"          element={wrap(<JoinPage />)} />
                <Route path="/join/member"   element={wrap(<JoinMemberPage />)} />
                <Route path="/join/core"     element={wrap(<JoinCorePage />)} />
                <Route path="/join-us"       element={<Navigate to="/join" replace />} />
                <Route path="/polls/:slug"   element={wrap(<PollDetailPage />)} />

                {/* ── Protected user ────────────────────────────────────── */}
                <Route element={<ProtectedRoute minRole="USER" />}>
                  <Route path="/games/:id/play" element={wrap(<GamePlayRouter />)} />
                  <Route path="/dashboard" element={wrap(<DashboardLayout />)}>
                    <Route index           element={wrap(<DashboardOverview />)} />
                    <Route path="events"   element={wrap(<DashboardEvents />)} />
                    <Route path="announcements" element={wrap(<DashboardAnnouncements />)} />
                    <Route path="leaderboard"   element={wrap(<DashboardLeaderboard />)} />
                    <Route path="events/new"    element={wrap(<CreateEvent />)} />
                    <Route path="announcements/new" element={wrap(<CreateAnnouncement />)} />
                    <Route path="upload"   element={wrap(<ImageUploadTool />)} />
                    <Route path="profile"  element={wrap(<ProfilePage />)} />
                    <Route path="team/:id/edit" element={wrap(<EditTeamProfile />)} />
                    <Route path="certificates"  element={wrap(<DashboardCertificates />)} />
                    <Route element={<ProtectedRoute minRole="CORE_MEMBER" />}>
                      <Route path="attendance"                     element={wrap(<AttendancePage />)} />
                      <Route path="events/:eventId/attendance"     element={wrap(<EventAdminHub />)} />
                    </Route>
                  </Route>
                </Route>

                {/* ── Protected admin ───────────────────────────────────── */}
                <Route element={<ProtectedRoute minRole="ADMIN" />}>
                  <Route path="/admin" element={wrap(<DashboardLayout />)}>
                    <Route path="users"              element={wrap(<AdminUsersRealtime />)} />
                    <Route path="team"               element={wrap(<AdminTeam />)} />
                    <Route path="achievements"       element={wrap(<AdminAchievements />)} />
                    <Route path="event-registrations" element={wrap(<AdminEventRegistrations />)} />
                    <Route path="events/:id/edit"    element={wrap(<EditEvent />)} />
                    <Route path="certificates"       element={wrap(<AdminCertificates />)} />
                    <Route path="audit-log"          element={wrap(<AdminAuditLog />)} />
                    <Route path="mail"               element={wrap(<AdminMail />)} />
                    <Route path="public-view"        element={wrap(<AdminPublicView />)} />
                    <Route path="game-content"       element={wrap(<AdminGameContent />)} />
                    <Route path="hiring"             element={wrap(<AdminHiring />)} />
                    <Route path="redirects"          element={wrap(<AdminRedirects />)} />
                    <Route path="events/:eventId/attendance" element={wrap(<EventAdminHub />)} />
                    <Route element={<SuperAdminOrPresidentRoute />}>
                      <Route path="settings" element={wrap(<AdminSettings />)} />
                    </Route>
                  </Route>
                </Route>

                {/* ── 404 + admin-managed redirects ────────────────────── */}
                <Route path="*" element={wrap(<RedirectGate />)} />
              </Routes>
            </Router>
          </ErrorBoundary>
        </SettingsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function NotFound() {
  return (
    <div className="lb-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div className="lb-scanlines" />
      <div className="lb-grid-bg" />
      <div className="lb-bracket t-yellow" style={{ position: 'relative', zIndex: 1, padding: '48px', textAlign: 'center', maxWidth: 480 }}>
        <div className="lb-bracket-tag">error_404</div>
        <div className="lb-bracket-corner lb-c-tl" />
        <div className="lb-bracket-corner lb-c-tr" />
        <div className="lb-bracket-corner lb-c-bl" />
        <div className="lb-bracket-corner lb-c-br" />
        <h1 className="lb-headline" style={{ fontSize: '80px', marginBottom: '16px' }}>404</h1>
        <p className="lb-sub" style={{ margin: '0 auto 32px' }}>Page not found. This route doesn't exist in the Tesseract universe.</p>
        <Link to="/" className="lb-btn-primary">← GO HOME</Link>
      </div>
    </div>
  );
}

export default App;
