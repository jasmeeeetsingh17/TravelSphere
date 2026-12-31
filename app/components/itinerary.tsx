import { ChevronDown } from "lucide-react";
import type { Activity } from "~/db/schema";

export type Day = { dayNumber: number; location: string; activities: Activity[] };

/** Day-by-day plan. The first days are open so the shape of the trip is clear without clicking. */
export const Itinerary = ({ days, openDays = 2 }: { days: Day[]; openDays?: number }) => (
    <ol className="card divide-y divide-line">
        {days.map((d, i) => (
            <li key={d.dayNumber}>
                <details className="group" open={i < openDays}>
                    <summary className="flex list-none items-center gap-4 px-5 py-4 sm:px-6">
                        <span className="board-type w-12 shrink-0 text-lg font-semibold text-brand">Day {d.dayNumber}</span>
                        <span className="flex-1 font-display text-xl font-semibold">{d.location}</span>
                        <ChevronDown size={20} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <ul className="flex flex-col gap-3 px-5 pb-5 sm:px-6 sm:pl-22">
                        {d.activities.map((a, n) => (
                            <li key={n} className="grid gap-x-4 sm:grid-cols-[5rem_1fr]">
                                <span className="text-sm leading-7 text-ink-3 tabular-nums">{a.time}</span>
                                <span className="leading-7">{a.description}</span>
                            </li>
                        ))}
                        {!d.activities.length && <li className="text-ink-3">A free day.</li>}
                    </ul>
                </details>
            </li>
        ))}
    </ol>
);
