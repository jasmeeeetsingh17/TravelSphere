/** Two small charts drawn in plain HTML, one colour each. Both have a table version for screen readers and copying. */
import { useId, useState } from "react";
import { cn } from "~/lib/format";

export type Point = { label: string; value: number; detail?: string };

/** A round number at or above the largest value, so the axis labels are easy to read. */
const niceMax = (max: number) => {
    if (max <= 0) return 1;
    const step = 10 ** Math.floor(Math.log10(max));
    return [1, 1.5, 2, 3, 4, 5, 7.5, 10].map((m) => m * step).find((n) => n >= max)!;
};

const TableView = ({ points, format, heading }: { points: Point[]; format: (n: number) => string; heading: string }) => (
    <details className="mt-4 text-sm">
        <summary className="w-fit font-medium text-ink-2 hover:text-brand">View as table</summary>
        <table className="mt-2 w-full">
            <thead className="sr-only"><tr><th>{heading}</th><th>Value</th></tr></thead>
            <tbody className="divide-y divide-line">{points.map((p) => <tr key={p.label}><td className="py-1.5">{p.label}</td><td className="py-1.5 text-right tabular-nums">{format(p.value)}</td></tr>)}</tbody>
        </table>
    </details>
);

/** Values over time. Hover, tap or tab to a column to read it. */
export const ColumnChart = ({ points, format, axis = format, label }: { points: Point[]; format: (n: number) => string; axis?: (n: number) => string; label: string }) => {
    const [active, setActive] = useState<number | null>(null);
    const id = useId();
    const top = niceMax(Math.max(0, ...points.map((p) => p.value)));
    const shown = active === null ? null : points[active];
    return (
        <figure aria-label={label}>
            <div className="relative ml-12 h-56 border-b border-line">
                {[1, 0.5].map((f) => (
                    <div key={f} className="absolute inset-x-0 border-t border-line/70" style={{ bottom: `${f * 100}%` }}><span className="absolute right-full -translate-y-1/2 pr-2 text-xs text-ink-3 tabular-nums">{axis(top * f)}</span></div>
                ))}
                <div className="absolute inset-0 flex" onMouseLeave={() => setActive(null)}>
                    {points.map((p, i) => (
                        <button
                            key={p.label} type="button" aria-label={`${p.label}: ${format(p.value)}${p.detail ? `, ${p.detail}` : ""}`} aria-describedby={active === i ? id : undefined}
                            onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}
                            className="flex h-full flex-1 items-end justify-center"
                        >
                            <span className={cn("block w-3/5 max-w-10 rounded-t bg-brand transition-opacity", active !== null && active !== i && "opacity-45")} style={{ height: `${(p.value / top) * 100}%`, minHeight: p.value ? 2 : 0 }} />
                        </button>
                    ))}
                </div>
                {shown && (
                    <div id={id} role="tooltip" className="card pointer-events-none absolute top-0 z-10 px-3 py-2 text-sm whitespace-nowrap shadow-lift" style={active! < points.length / 2 ? { left: `${((active! + 1) / points.length) * 100}%` } : { right: `${(1 - active! / points.length) * 100}%` }}>
                        <span className="block text-ink-2">{shown.label}</span><strong>{format(shown.value)}</strong>{shown.detail && <span className="block text-ink-2">{shown.detail}</span>}
                    </div>
                )}
            </div>
            <div className="ml-12 flex pt-2" aria-hidden>
                {points.map((p, i) => <span key={p.label} className={cn("flex-1 text-center text-xs text-ink-3", points.length > 6 && (points.length - 1 - i) % 2 && "max-sm:invisible")}>{p.label.split(" ")[0]}</span>)}
            </div>
            <TableView points={points} format={format} heading="Month" />
        </figure>
    );
};

/** Ranked values. Every bar has its number beside it, so there is nothing to hover. */
export const BarList = ({ points, format }: { points: Point[]; format: (n: number) => string }) => {
    const top = Math.max(1, ...points.map((p) => p.value));
    if (!points.length) return <p className="py-8 text-center text-ink-2">Nothing in this period yet.</p>;
    return (
        <ul className="flex flex-col gap-3.5">
            {points.map((p) => (
                <li key={p.label}>
                    <div className="flex items-baseline justify-between gap-4 text-sm"><span className="truncate font-medium">{p.label}</span><span className="shrink-0 tabular-nums">{format(p.value)}{p.detail && <span className="text-ink-3"> · {p.detail}</span>}</span></div>
                    <div className="mt-1.5 h-2" aria-hidden><div className="h-full rounded-r bg-brand" style={{ width: `${Math.max(p.value ? 0.5 : 0, (p.value / top) * 100)}%` }} /></div>
                </li>
            ))}
        </ul>
    );
};

/** Seats sold out of seats available. */
export const SeatMeter = ({ booked, capacity, className }: { booked: number; capacity: number; className?: string }) => (
    <div className={cn("min-w-32", className)}>
        <div className="mb-1 text-sm tabular-nums"><strong className="font-semibold">{booked}</strong> <span className="text-ink-2">of {capacity} seats</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden><div className="h-full rounded-full bg-brand" style={{ width: `${capacity ? Math.min(100, (booked / capacity) * 100) : 0}%` }} /></div>
    </div>
);
