interface RuleMember {
  userId: string;
  active: boolean;
}

// A round is over once the drawer has left, fewer than two players remain, or
// every connected guesser has solved the word. Disconnected players never block it.
export function shouldEndRound(input: {
  members: RuleMember[];
  drawerId: string | null;
  solvedUserIds: ReadonlySet<string>;
}): boolean {
  if (!hasEnoughPlayers(input.members)) return true;
  const active = input.members.filter((member) => member.active);
  if (!active.some((member) => member.userId === input.drawerId)) return true;
  return active
    .filter((member) => member.userId !== input.drawerId)
    .every((member) => input.solvedUserIds.has(member.userId));
}

// The host stays host while connected; otherwise the first connected player takes over.
export function pickHost(members: RuleMember[], currentHostId: string): string | null {
  const active = members.filter((member) => member.active);
  if (active.some((member) => member.userId === currentHostId)) return currentHostId;
  return active[0]?.userId ?? null;
}

export const MIN_PLAYERS = 2;

export function hasEnoughPlayers(members: RuleMember[]): boolean {
  return members.filter((member) => member.active).length >= MIN_PLAYERS;
}

// The turn passes in join order, skipping players who are not connected. The
// order is kept even when the current drawer is the one who left.
export function pickNextDrawer<T extends RuleMember>(members: T[], currentDrawerId: string | null): T | null {
  const start = members.findIndex((member) => member.userId === currentDrawerId);
  for (let step = 1; step <= members.length; step += 1) {
    const candidate = members[(start + step) % members.length];
    if (candidate.active) return candidate;
  }
  return null;
}
