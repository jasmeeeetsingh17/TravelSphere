import type { BookingStatus } from "~/db/schema";
import { formatWhen } from "~/lib/format";
import { BOOKING_STATUS } from "./ui";

type Event = { id: string; status: BookingStatus; note: string; createdAt: Date; actor: string | null };

/** What happened to a booking and when. Staff also see who did it. */
export const History = ({ events, showActor }: { events: Event[]; showActor?: boolean }) => (
    <ol className="flex flex-col gap-4">
        {events.map((e, i) => {
            const { Icon, label } = BOOKING_STATUS[e.status];
            return (
                <li key={e.id} className="flex gap-3">
                    <Icon size={19} className={i === events.length - 1 ? "mt-0.5 shrink-0 text-brand" : "mt-0.5 shrink-0 text-ink-3"} aria-hidden />
                    <div>
                        <strong className="font-semibold">{i === 0 && e.status === "pending" ? "Request received" : label}</strong>
                        <p className="text-sm text-ink-2">{formatWhen(e.createdAt, true)}{showActor && e.actor && ` by ${e.actor}`}</p>
                        {e.note && <p className="text-sm text-ink-2">{e.note}</p>}
                    </div>
                </li>
            );
        })}
    </ol>
);
