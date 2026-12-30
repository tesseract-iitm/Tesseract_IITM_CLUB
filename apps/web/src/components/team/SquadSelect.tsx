import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion, type PanInfo } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { hasProfilePage, type ExtendedTeamMember } from '@/data/teamData';
import { ScrambleText } from './ScrambleText';
import { useTilt } from './useTilt';

export interface Squad {
  name: string;
  members: ExtendedTeamMember[];
}

export interface SquadPosition {
  squad: number;
  member: number;
}

interface SquadSelectProps {
  squads: Squad[];
  position: SquadPosition;
  autoPlay: boolean;
  onPositionChange: (position: SquadPosition) => void;
  onAutoPlayChange: (autoPlay: boolean) => void;
}

const AUTOPLAY_MS = 3600;
const SWIPE_PX = 50;

const wingColor = (member: ExtendedTeamMember) =>
  member.wing === 'Council' ? 'var(--c-purple)' : member.wing === 'Game Wing' ? 'var(--c-green)' : 'var(--c-yellow)';

const badgeFor = (member: ExtendedTeamMember) =>
  member.tier === 'COUNCIL' ? 'COUNCIL' : member.tier === 'HEAD' ? 'HEAD' : member.tier === 'CO_HEAD' ? 'CO-HEAD' : null;

/** Arcade "character select": pick a squad, then flip through its players. */
export function SquadSelect({ squads, position, autoPlay, onPositionChange, onAutoPlayChange }: SquadSelectProps) {
  const reduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const inView = useInView(stageRef, { amount: 0.3 });
  const [held, setHeld] = useState(false);
  const tilt = useTilt(9);

  const squad = squads[position.squad];
  const member = squad.members[position.member];
  const color = wingColor(member);
  const badge = badgeFor(member);
  const playing = autoPlay && !reduceMotion;
  const running = playing && inView && !held;

  // Moves through every member, rolling over into the neighbouring squad.
  const step = (direction: 1 | -1): SquadPosition => {
    const next = position.member + direction;
    if (next >= 0 && next < squad.members.length) return { squad: position.squad, member: next };
    const nextSquad = (position.squad + direction + squads.length) % squads.length;
    return { squad: nextSquad, member: direction === 1 ? 0 : squads[nextSquad].members.length - 1 };
  };

  const pick = (next: SquadPosition) => {
    onAutoPlayChange(false);
    onPositionChange(next);
  };

  const next = step(1);
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(
      () => onPositionChange({ squad: next.squad, member: next.member }),
      AUTOPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [running, next.squad, next.member, onPositionChange]);

  // Load the next photo early so the reveal never plays over an empty frame.
  const nextPhoto = squads[next.squad].members[next.member].imageUrl;
  useEffect(() => {
    if (nextPhoto) new Image().src = nextPhoto;
  }, [nextPhoto]);

  // Keep the active squad visible in the rail without moving the page itself.
  useEffect(() => {
    const rail = railRef.current;
    const tab = rail?.children[position.squad] as HTMLElement | undefined;
    if (!rail || !tab) return;
    rail.scrollTo({
      left: tab.offsetLeft - (rail.clientWidth - tab.clientWidth) / 2,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }, [position.squad, reduceMotion]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    pick(step(event.key === 'ArrowRight' ? 1 : -1));
  };

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > SWIPE_PX) pick(step(info.offset.x < 0 ? 1 : -1));
  };

  return (
    <div
      ref={stageRef}
      role="group"
      aria-label="Squad select. Use the left and right arrow keys to change member."
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="relative overflow-hidden border border-[var(--line)] bg-[var(--surface-1)]"
    >
      {/* Squad rail */}
      <div
        ref={railRef}
        className="relative flex overflow-x-auto border-b border-[var(--line)] bg-[var(--surface-0)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {squads.map((s, i) => {
          const active = i === position.squad;
          return (
            <button
              key={s.name}
              type="button"
              aria-pressed={active}
              onClick={() => pick({ squad: i, member: 0 })}
              className={`relative shrink-0 px-4 py-3 lb-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                active ? 'text-black' : 'text-[var(--fg-dim)] hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="squad-rail-active"
                  className="absolute inset-0"
                  style={{ background: color }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                />
              )}
              <span className="relative">{s.name}</span>
            </button>
          );
        })}
      </div>

      <div className="relative grid grid-cols-1 md:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-6 md:gap-10 p-5 md:p-8">
        {/* Oversized squad name drifting behind the stage */}
        <AnimatePresence>
          <motion.div
            key={squad.name}
            aria-hidden="true"
            initial={{ opacity: 0, x: 120 }}
            animate={{ opacity: 0.07, x: 0 }}
            exit={{ opacity: 0, x: -120 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="pointer-events-none absolute right-4 top-2 hidden select-none whitespace-nowrap font-display text-[110px] uppercase leading-none md:block"
            style={{ color }}
          >
            {squad.name}
          </motion.div>
        </AnimatePresence>

        {/* Portrait */}
        <motion.div
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.18}
          onDragEnd={onDragEnd}
          className="relative mx-auto w-full max-w-[380px] cursor-grab touch-pan-y active:cursor-grabbing"
        >
          <motion.div
            {...tilt.handlers}
            style={{ ...tilt.style, borderColor: color, boxShadow: `0 0 34px -8px ${color}` }}
            className="relative aspect-square overflow-hidden border-2 bg-[var(--surface-0)]"
          >
            <AnimatePresence initial={false}>
              <motion.div
                key={member.id}
                className="absolute inset-0"
                initial={{ clipPath: 'inset(0% 0% 100% 0%)', zIndex: 1 }}
                animate={{ clipPath: 'inset(0% 0% 0% 0%)', zIndex: 1 }}
                exit={{ opacity: 0.99, zIndex: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.5, ease: [0.65, 0, 0.35, 1] }}
              >
                <img
                  src={member.imageUrl}
                  alt={member.name}
                  draggable={false}
                  className="h-full w-full object-cover object-top"
                />
                {!reduceMotion && (
                  <>
                    {/* Colour-split ghosts that snap back into place */}
                    {(['-14px', '14px'] as const).map((offset, i) => (
                      <motion.img
                        key={offset}
                        src={member.imageUrl}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        initial={{ opacity: 0.7, x: offset }}
                        animate={{ opacity: 0, x: 0 }}
                        transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }}
                        className="absolute inset-0 h-full w-full object-cover object-top mix-blend-screen"
                        style={{ filter: `sepia(1) saturate(6) hue-rotate(${i ? 140 : -50}deg)` }}
                      />
                    ))}
                    {/* Scan bar riding the edge of the reveal */}
                    <motion.div
                      className="absolute left-0 h-[3px] w-full"
                      initial={{ top: '0%', opacity: 1 }}
                      animate={{ top: '100%', opacity: [1, 1, 0] }}
                      transition={{ duration: 0.5, ease: [0.65, 0, 0.35, 1] }}
                      style={{ background: color, boxShadow: `0 0 18px 4px ${color}` }}
                    />
                  </>
                )}
              </motion.div>
            </AnimatePresence>
            <motion.div className="pointer-events-none absolute inset-0 z-10" style={tilt.glareStyle} />
            {badge && (
              <span
                className="absolute right-2 top-2 z-10 border bg-black/85 px-2 py-0.5 lb-mono text-[10px] font-bold"
                style={{ color, borderColor: color }}
              >
                {badge}
              </span>
            )}
          </motion.div>
        </motion.div>

        {/* Details and roster */}
        <div className="relative flex min-w-0 flex-col justify-between gap-6">
          <div aria-live={playing ? 'off' : 'polite'}>
            <div className="lb-mono text-[11px] font-bold uppercase tracking-widest" style={{ color }}>
              {squad.name} · player {position.member + 1} of {squad.members.length}
            </div>
            {/* Fixed height, so long names do not push the page around during the slideshow */}
            <div className="mt-3 min-h-[128px] md:min-h-[150px]">
              <h3 className="break-words font-display text-[clamp(24px,3.6vw,44px)] uppercase leading-[1.15] text-white">
                <ScrambleText key={member.id} text={member.name} />
              </h3>
              <motion.p
                key={member.id}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: 0.15 }}
                className="mt-2 lb-mono text-sm uppercase text-[var(--fg-dim)]"
              >
                {member.role}
              </motion.p>
              {hasProfilePage(member) && (
                <Link to={`/team/${member.slug || member.id}`} className="lb-btn-primary mt-5">
                  View profile <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>

          <div>
            <div className="grid max-w-[560px] grid-cols-6 gap-2">
              {squad.members.map((m, i) => {
                const active = i === position.member;
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    title={m.name}
                    aria-label={`Show ${m.name}`}
                    aria-pressed={active}
                    onClick={() => pick({ squad: position.squad, member: i })}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: active ? 1 : 0.55, y: 0 }}
                    whileHover={{ opacity: 1, y: -4 }}
                    transition={{ duration: 0.25, delay: active ? 0 : i * 0.04 }}
                    className="relative aspect-square overflow-hidden border border-[var(--line)]"
                  >
                    <img src={m.imageUrl} alt="" className="h-full w-full object-cover object-top" />
                    {active && (
                      <motion.span
                        layoutId="squad-player-cursor"
                        className="absolute inset-0 border-2"
                        style={{ borderColor: color, boxShadow: `inset 0 0 14px ${color}` }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                    )}
                  </motion.button>
                );
              })}
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button type="button" onClick={() => pick(step(-1))} aria-label="Previous member" className="lb-btn-ghost !p-2.5">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => pick(step(1))} aria-label="Next member" className="lb-btn-ghost !p-2.5">
                <ChevronRight className="h-4 w-4" />
              </button>
              {!reduceMotion && (
                <button
                  type="button"
                  onClick={() => onAutoPlayChange(!autoPlay)}
                  aria-label={autoPlay ? 'Pause slideshow' : 'Play slideshow'}
                  className="lb-btn-ghost !p-2.5"
                >
                  {autoPlay ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              )}
              <div className="ml-2 h-[2px] flex-1 overflow-hidden bg-[var(--line)]">
                {running && (
                  <motion.div
                    key={member.id}
                    className="h-full origin-left"
                    style={{ background: color }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: AUTOPLAY_MS / 1000, ease: 'linear' }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
