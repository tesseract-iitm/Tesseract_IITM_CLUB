import type { EventGuestSummary } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { processImageUrl } from '@/lib/imageUtils';
import { User } from 'lucide-react';

interface ChiefGuestsStripProps {
  guests: EventGuestSummary[];
}

export default function ChiefGuestsStrip({ guests }: ChiefGuestsStripProps) {
  if (guests.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-fg">Featured guests</p>
          <h2 className="mt-1 text-2xl font-semibold text-zinc-100">Chief Guests & Speakers</h2>
        </div>
        <Badge className="hidden border-amber-300 bg-amber-500/15 text-fg sm:inline-flex">
          {guests.length} confirmed
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {guests.map((guest) => {
          const image = guest.photo ? processImageUrl(guest.photo, 'square') : null;
          const content = (
            <Card className="h-full overflow-hidden border-edge-default bg-surface-1 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300">
              <CardContent className="flex items-center gap-4 p-5">
                {image ? (
                  <img src={image} alt={guest.name} className="h-16 w-16 rounded-lg object-cover shadow-sm" />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-amber-500/15 text-fg">
                    <User className="h-7 w-7" />
                  </div>
                )}
                <div className="min-w-0">
                  <Badge variant="outline" className="border-amber-300 bg-amber-500/10 text-fg">
                    {guest.role}
                  </Badge>
                  <h3 className="mt-2 truncate text-lg font-semibold text-zinc-100">{guest.name}</h3>
                  <p className="truncate text-sm text-zinc-300">{guest.designation}</p>
                  <p className="truncate text-sm text-fg-mute">{guest.company}</p>
                </div>
              </CardContent>
            </Card>
          );

          // /network/:slug isn't a real route yet — render the card without a link.
          return <div key={`${guest.name}-${guest.role}`}>{content}</div>;
        })}
      </div>
    </section>
  );
}
