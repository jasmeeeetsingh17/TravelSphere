/** Layout pieces shared by the admin pages. */
import type { ReactNode } from "react";
import { Link, useFetcher, type FetcherWithComponents } from "react-router";
import { cn } from "~/lib/format";
import { Button, Notice } from "./ui";

export const PageHead = ({ title, children }: { title: ReactNode; children?: ReactNode }) => (
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-semibold">{title}</h1>{children && <div className="flex flex-wrap gap-2">{children}</div>}</header>
);

export const Panel = ({ title, note, action, className, children }: { title?: string; note?: string; action?: ReactNode; className?: string; children: ReactNode }) => (
    <section className={cn("card min-w-0 p-5", className)}>
        {title && <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{title}</h2>{note && <p className="text-sm text-ink-2">{note}</p>}</div>{action}</div>}
        {children}
    </section>
);

/** Table that scrolls sideways inside its card on small screens. */
export const Table = ({ head, children, empty }: { head: ReactNode[]; children: ReactNode[]; empty: string }) => (
    <div className="card overflow-x-auto">
        <table className="w-full text-left text-[0.9375rem]">
            <thead className="border-b border-line bg-sunken/60 text-sm text-ink-2"><tr>{head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line [&_td]:px-4 [&_td]:py-3">{children.length ? children : <tr><td colSpan={head.length}><p className="py-10 text-center text-ink-2">{empty}</p></td></tr>}</tbody>
        </table>
    </div>
);

/** Filter links that look like tabs. */
export const Tabs = ({ items }: { items: { to: string; label: string; count?: number; active: boolean }[] }) => (
    <nav className="flex gap-1 overflow-x-auto" aria-label="Filter">
        {items.map((t) => (
            <Link key={t.label} to={t.to} aria-current={t.active ? "page" : undefined} className="rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-ink-2 hover:bg-sunken aria-[current]:bg-brand-soft aria-[current]:text-brand">
                {t.label}{t.count !== undefined && <span className="ml-1.5 font-normal tabular-nums">{t.count}</span>}
            </Link>
        ))}
    </nav>
);

type Reply = { error?: string } | undefined;

/** A single button that posts to an action, asks first when needed, and shows the problem if it fails. */
export const ActionButton = ({ fields, action, ask, children, ...look }: { fields: Record<string, string>; action?: string; ask?: string; children: ReactNode; variant?: "primary" | "outline" | "danger" | "quiet"; size?: "sm" | "md" }) => {
    const fetcher: FetcherWithComponents<Reply> = useFetcher<Reply>();
    return (
        <fetcher.Form method="post" action={action} className="contents" onSubmit={(e) => { if (ask && !confirm(ask)) e.preventDefault(); }}>
            {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <Button type="submit" size="sm" {...look} busy={fetcher.state !== "idle"}>{children}</Button>
            {fetcher.state === "idle" && fetcher.data?.error && <div className="w-full"><Notice>{fetcher.data.error}</Notice></div>}
        </fetcher.Form>
    );
};
