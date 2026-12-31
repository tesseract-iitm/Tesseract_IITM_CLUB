import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, ExternalLink, XCircle, CalendarClock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { api } from '@/lib/api';
import type { Registration, Announcement, MyHiringApplications, HiringApplicationStatus } from '@/lib/api';
import { Brackets, MetaChip, RowAccent, rotateAccent } from '@/components/tesseract';
import { formatDate } from '@/lib/dateUtils';
import { formatRole } from '@/lib/utils';
import { STATUS_LABEL } from '@/pages/join/_shared';

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3 },
};
function stagger(i: number) {
  return { ...fadeUp, transition: { ...fadeUp.transition, delay: i * 0.05 } };
}

const GAMES = [
  { id: 'scribbl', title: 'Scribbl', note: 'Draw and guess with friends' },
  { id: 'smash-kart', title: 'Smash Kart', note: 'Top-down kart racing' },
  { id: 'type-wars', title: 'Type Wars', note: 'Typing speed races' },
];

export default function DashboardOverview() {
  const { user, token } = useAuth();
  const { settings } = useSettings();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [myApps, setMyApps] = useState<MyHiringApplications | null>(null);
  const [loading, setLoading] = useState(true);
  const [partialError, setPartialError] = useState<string | null>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const [regsResult, annsResult, mineResult] = await Promise.allSettled([
          api.getMyRegistrations(token),
          api.getAnnouncements(),
          api.getMyHiringApplication(token),
        ]);
        const regs = regsResult.status === 'fulfilled' ? regsResult.value : [];
        const anns = annsResult.status === 'fulfilled' ? annsResult.value : [];
        const mine = mineResult.status === 'fulfilled' ? mineResult.value : null;
        setPartialError(
          [regsResult, annsResult].some((r) => r.status === 'rejected')
            ? 'Some dashboard data could not be loaded.'
            : null,
        );
        setRegistrations(regs);
        setAnnouncements(anns.slice(0, 6));
        setMyApps(mine);
      } catch {
        setPartialError('Failed to load dashboard data.');
      } finally {
        setLoading(false);
      }
    };
    void loadData();
  }, [token]);

  const firstName = user?.name?.split(' ')[0] || 'player';
  const upcomingRegs = registrations.filter((r) => r.event.status !== 'PAST').slice(0, 2);
  const nextEvent = upcomingRegs[0];

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="t-skeleton h-32" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="t-skeleton h-20" />
          <div className="t-skeleton h-20" />
          <div className="t-skeleton h-20" />
          <div className="t-skeleton h-20" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 t-skeleton h-64" />
          <div className="t-skeleton h-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 w-full">
      <motion.section {...fadeUp} className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display uppercase text-[clamp(36px,5vw,56px)] leading-[1.05] tracking-[0.02em] mt-2">
            WELCOME BACK, <span className="lb-h-accent">{firstName}</span>
          </h1>
          <p className="lb-sub mt-3">
            {upcomingRegs.length} event{upcomingRegs.length === 1 ? '' : 's'} on your calendar,{' '}
            {announcements.length} recent announcement{announcements.length === 1 ? '' : 's'}.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <MetaChip label="Role" value={formatRole(user?.role)} accent="yellow" />
          <MetaChip label="Events" value={registrations.length} accent="blue" />
        </div>
      </motion.section>

      {partialError && (
        <motion.div {...stagger(1)}>
          <div className="lb-bracket t-red px-4 py-3 lb-mono text-xs" style={{ color: 'var(--c-red)' }}>
            {partialError}
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
        <div className="lg:col-span-2 flex flex-col gap-8">
          <motion.div {...stagger(2)}>
            <Brackets tag="Your upcoming events" accent="yellow">
              {upcomingRegs.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="lb-mono text-xs uppercase" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
                    You have not registered for any upcoming events.
                  </p>
                  <Link to="/events" className="lb-btn-ghost mt-4 inline-flex">
                    BROWSE EVENTS
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {upcomingRegs.map((reg) => (
                      <Link
                        key={reg.id}
                        to={`/events/${reg.event.slug || reg.event.id}`}
                        className="lb-mod"
                      >
                        <div className="lb-mod-title text-base">{reg.event.title}</div>
                        <div className="lb-mod-desc text-xs lb-mono uppercase" style={{ letterSpacing: '0.02em' }}>
                          {formatDate(reg.event.startDate)} · {formatRole(reg.event.status)}
                        </div>
                        <div className="lb-mod-cta">View event</div>
                      </Link>
                  ))}
                </div>
              )}
            </Brackets>
          </motion.div>

          <motion.div {...stagger(3)}>
            <Brackets tag="Games" accent="blue">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {GAMES.map((g) => (
                  <Link key={g.id} to={`/games/${g.id}`} className="lb-mod">
                    <div className="lb-mod-title">{g.title}</div>
                    <div className="lb-mod-desc">{g.note}</div>
                    <div className="lb-mod-cta text-xs">Play</div>
                  </Link>
                ))}
              </div>
            </Brackets>
          </motion.div>

          <motion.div {...stagger(4)}>
            <Brackets tag="Announcements" accent="purple">
              {announcements.length === 0 ? (
                <p className="py-6 text-center lb-mono text-xs uppercase" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
                  No announcements yet.
                </p>
              ) : (
                <div>
                  {announcements.map((a, i) => (
                    <RowAccent
                      key={a.id}
                      accent={rotateAccent(i)}
                      time={formatDate(a.createdAt).split(',')[0]}
                      tag={formatRole(a.priority)}
                    >
                      <Link to={`/announcements/${a.slug || a.id}`} className="hover:text-white transition-colors">
                        {a.title}
                      </Link>
                    </RowAccent>
                  ))}
                </div>
              )}
              <div className="mt-4 text-right">
                <Link to="/dashboard/announcements" className="lb-mono text-xs" style={{ color: 'var(--c-yellow)', letterSpacing: '0.02em' }}>
                  All announcements
                </Link>
              </div>
            </Brackets>
          </motion.div>
        </div>

        <div className="flex flex-col gap-8">
          <motion.div {...stagger(2)}>
            <Brackets tag="Next event" accent="red">
              {nextEvent ? (
                <div className="flex flex-col gap-3">
                  <div className="lb-mono text-xs uppercase" style={{ color: 'var(--c-red)', letterSpacing: '0.02em' }}>
                    {formatDate(nextEvent.event.startDate)}
                  </div>
                  <div className="font-display uppercase text-xl" style={{ letterSpacing: '0.04em' }}>
                    {nextEvent.event.title}
                  </div>
                  <div className="lb-mono text-xs" style={{ color: 'var(--fg-dim)' }}>
                    {nextEvent.event.venue || nextEvent.event.location || 'Location to be announced'}
                  </div>
                  <Link
                    to={`/events/${nextEvent.event.slug || nextEvent.event.id}`}
                    className="lb-btn-primary lb-btn-sm self-start mt-2"
                  >
                    View
                  </Link>
                </div>
              ) : (
                <div className="py-4 text-center lb-mono text-xs uppercase" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
                  Nothing coming up.
                </div>
              )}
            </Brackets>
          </motion.div>

          <motion.div {...stagger(3)}>
            <Brackets tag="Membership" accent="green">
              <MyTesseractTile myApps={myApps} />
            </Brackets>
          </motion.div>

          <motion.div {...stagger(4)}>
            <Brackets tag="Quick links" accent="green">
              <div className="flex flex-col gap-2">
                <QuickLink to="/dashboard/events" label="My events" />
                <QuickLink to="/dashboard/announcements" label="Announcements" />
                <QuickLink to="/dashboard/profile" label="Profile" />
                {settings?.certificatesEnabled !== false && (
                  <QuickLink to="/dashboard/certificates" label="Certificates" />
                )}
                <QuickLink to="/dashboard/leaderboard" label="Leaderboard" />
              </div>
            </Brackets>
          </motion.div>

          <motion.div {...stagger(5)}>
            <Brackets tag="Account" accent="yellow">
              <div className="flex flex-col gap-2 lb-mono text-xs" style={{ letterSpacing: '0.02em' }}>
                <AccountRow label="Email" value={user?.email ?? '-'} />
                <AccountRow label="Role" value={formatRole(user?.role)} />
              </div>
            </Brackets>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function QuickLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between px-3 py-2 lb-mono text-xs transition-all"
      style={{
        color: 'var(--fg-dim)',
        letterSpacing: '0.02em',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = 'var(--c-yellow)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = 'var(--fg-dim)';
      }}
    >
      <span>{label}</span>
    </Link>
  );
}

function MyTesseractTile({ myApps }: { myApps: MyHiringApplications | null }) {
  // If the fetch hasn't returned a result, treat as "not joined" so the
  // user is never stranded on a perpetual loading state when the call
  // silently fails (e.g. token not yet hydrated, transient network blip).
  const hasMember = Boolean(myApps?.member);
  const core = myApps?.core ?? null;
  const whatsappUrl = myApps?.whatsappCommunityUrl ?? null;

  if (!hasMember && !core) {
    return (
      <div className="flex flex-col gap-3 py-2">
        <p className="text-sm" style={{ color: 'var(--fg-dim)' }}>
          You have not joined yet. Become a member or apply for the Core Team.
        </p>
        <Link to="/join" className="lb-btn-primary lb-btn-sm self-start mt-1">JOIN TESSERACT</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {hasMember && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-400" />
            <span className="lb-mono text-[11px]" style={{ color: 'var(--c-green)', letterSpacing: '0.02em' }}>
              Member
            </span>
          </div>
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lb-btn-primary lb-btn-sm inline-flex items-center gap-2"
              style={{ background: '#25d366', borderColor: '#25d366', color: '#000', width: 'fit-content' }}
            >
              Open WhatsApp <ExternalLink size={12} />
            </a>
          ) : (
            <p className="lb-mono text-xs" style={{ color: 'var(--fg-mute)', letterSpacing: '0.02em' }}>
              The WhatsApp invite link will appear here once it is ready.
            </p>
          )}
        </div>
      )}

      {core && (
        <div className="flex flex-col gap-2" style={hasMember ? { borderTop: '1px solid var(--line)', paddingTop: 12 } : undefined}>
          <CoreStatusBadge status={core.status} />
          <p className="text-sm" style={{ color: 'var(--fg-dim)' }}>
            {STATUS_LABEL[core.status]}
          </p>
        </div>
      )}

      {hasMember && !core && (
        <Link to="/join/core" className="lb-mono text-[11px]" style={{ color: 'var(--c-yellow)', letterSpacing: '0.02em' }}>
          Apply for the Core Team
        </Link>
      )}
    </div>
  );
}

function CoreStatusBadge({ status }: { status: HiringApplicationStatus }) {
  const conf: Record<HiringApplicationStatus, { label: string; color: string; Icon: typeof Clock }> = {
    PENDING: { label: 'Core Team: pending', color: 'var(--c-yellow)', Icon: Clock },
    INTERVIEW_SCHEDULED: { label: 'Core Team: interview', color: 'var(--c-blue)', Icon: CalendarClock },
    SELECTED: { label: 'Core Team: selected', color: 'var(--c-green)', Icon: CheckCircle2 },
    REJECTED: { label: 'Core Team: not selected', color: 'var(--c-red)', Icon: XCircle },
  };
  const c = conf[status];
  const I = c.Icon;
  return (
    <div className="flex items-center gap-2">
      <I size={16} style={{ color: c.color }} />
      <span className="lb-mono text-[11px]" style={{ color: c.color, letterSpacing: '0.02em' }}>{c.label}</span>
    </div>
  );
}

function AccountRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="lb-tel-k">{label}</span>
      <span className="break-all">{value}</span>
    </div>
  );
}
