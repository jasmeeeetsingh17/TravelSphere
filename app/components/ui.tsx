/** The small building blocks every page is made from. */
import { useId, type ComponentProps, type ReactNode } from "react";
import { Link, useNavigation, type LinkProps } from "react-router";
import { AlertCircle, Ban, CheckCircle2, CircleDashed, Clock, Flag, Loader2, Star, type LucideIcon } from "lucide-react";
import type { BookingStatus } from "~/db/schema";
import { cn } from "~/lib/format";

/* ---------------- Buttons ---------------- */

const VARIANTS = {
    primary: "bg-brand text-on-brand hover:bg-brand-strong",
    outline: "border border-line bg-surface text-ink hover:border-brand hover:text-brand",
    quiet: "text-ink-2 hover:bg-sunken hover:text-ink",
    danger: "border border-line bg-surface text-bad hover:border-bad hover:bg-bad-soft",
    marigold: "bg-marigold text-night hover:brightness-105",
};
const SIZES = { sm: "h-9 px-3.5 text-sm gap-1.5", md: "h-11 px-5 text-[0.9375rem] gap-2", lg: "h-12 px-6 text-base gap-2" };
type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

const buttonClass = ({ variant = "primary", size = "md" }: Look, extra?: string) =>
    cn("inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-colors disabled:opacity-55", VARIANTS[variant], SIZES[size], extra);

export const Button = ({ variant, size, className, busy, children, ...props }: Look & ComponentProps<"button"> & { busy?: boolean }) => (
    <button type="button" {...props} disabled={props.disabled || busy} className={buttonClass({ variant, size }, className)}>
        {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
        {children}
    </button>
);

export const ButtonLink = ({ variant, size, className, ...props }: Look & LinkProps & { className?: string }) => <Link {...props} className={buttonClass({ variant, size }, className)} />;

/** Submit button for a page-level <Form>. Blocks a second click while the first is being saved. */
export const SubmitButton = (props: ComponentProps<typeof Button>) => {
    const { state, formMethod } = useNavigation();
    return <Button {...props} type="submit" busy={props.busy || (state !== "idle" && formMethod === "POST")} />;
};

/* ---------------- Forms ---------------- */

type FieldProps = { label: ReactNode; hint?: string; error?: string; className?: string };

/** Connects a label, hint and error message to one control. */
const Labelled = ({ label, hint, error, className, children }: FieldProps & { children: (a11y: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) => {
    const id = useId();
    const note = error ?? hint;
    return (
        <div className={cn("flex flex-col gap-1.5", className)}>
            <label htmlFor={id} className="text-sm font-semibold">{label}</label>
            {children({ id, ...(error ? { "aria-invalid": true } : {}), ...(note ? { "aria-describedby": `${id}-note` } : {}) })}
            {note && <p id={`${id}-note`} className={cn("text-sm", error ? "text-bad" : "text-ink-3")}>{note}</p>}
        </div>
    );
};

export const Field = ({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"input">) => (
    <Labelled {...{ label, hint, error, className }}>{(a11y) => <input {...props} {...a11y} className="input" />}</Labelled>
);
export const TextArea = ({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"textarea">) => (
    <Labelled {...{ label, hint, error, className }}>{(a11y) => <textarea rows={3} {...props} {...a11y} className="input leading-6" />}</Labelled>
);
export const Select = ({ label, hint, error, className, children, ...props }: FieldProps & ComponentProps<"select">) => (
    <Labelled {...{ label, hint, error, className }}>{(a11y) => <select {...props} {...a11y} className="input">{children}</select>}</Labelled>
);

/* ---------------- Messages ---------------- */

export const Notice = ({ tone = "bad", children }: { tone?: "bad" | "good" | "warn"; children: ReactNode }) =>
    children ? (
        <p
            role={tone === "bad" ? "alert" : "status"}
            className={cn("flex items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium", { bad: "bg-bad-soft text-bad", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn" }[tone])}
        >
            {tone === "good" ? <CheckCircle2 size={18} className="shrink-0" aria-hidden /> : <AlertCircle size={18} className="shrink-0" aria-hidden />}
            <span>{children}</span>
        </p>
    ) : null;

export const Empty = ({ Icon, title, children, action }: { Icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) => (
    <div className="card border-dashed flex flex-col items-center gap-3 px-6 py-14 text-center">
        <Icon size={30} className="text-ink-3" aria-hidden />
        <h2 className="text-xl font-semibold">{title}</h2>
        {children && <p className="max-w-md text-ink-2">{children}</p>}
        {action && <div className="pt-1">{action}</div>}
    </div>
);

/* ---------------- Status and rating ---------------- */

export const Tag = ({ tone = "plain", className, children }: { tone?: "plain" | "brand" | "good" | "warn" | "bad" | "bloom"; className?: string; children: ReactNode }) => (
    <span
        className={cn(
            "inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
            { plain: "bg-sunken text-ink-2", brand: "bg-brand-soft text-brand", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", bloom: "bg-bloom-soft text-bloom" }[tone],
            className
        )}
    >
        {children}
    </span>
);

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: "warn" | "good" | "brand" | "plain"; Icon: LucideIcon }> = {
    pending: { label: "Waiting for confirmation", tone: "warn", Icon: Clock },
    confirmed: { label: "Confirmed", tone: "good", Icon: CheckCircle2 },
    completed: { label: "Completed", tone: "brand", Icon: Flag },
    cancelled: { label: "Cancelled", tone: "plain", Icon: Ban },
};
export const StatusTag = ({ status, short }: { status: BookingStatus; short?: boolean }) => {
    const { label, tone, Icon } = BOOKING_STATUS[status];
    return <Tag tone={tone}><Icon size={13} aria-hidden /> {short && status === "pending" ? "Pending" : label}</Tag>;
};

export const Rating = ({ value, count, className }: { value: number | null; count?: number; className?: string }) =>
    value ? (
        <span className={cn("inline-flex items-center gap-1 text-sm font-semibold", className)}>
            <Star size={15} className="fill-marigold text-marigold" aria-hidden />
            <span><span className="sr-only">Rated </span>{value.toFixed(1)}</span>
            {count !== undefined && <span className="font-normal text-ink-3">({count})</span>}
        </span>
    ) : (
        <span className={cn("inline-flex items-center gap-1 text-sm text-ink-3", className)}><CircleDashed size={14} aria-hidden /> No reviews yet</span>
    );

export const Stars = ({ value }: { value: number }) => (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} className={n <= value ? "fill-marigold text-marigold" : "text-line"} aria-hidden />)}
    </span>
);

/** Page links that keep the current filters in the address. */
export const Pager = ({ page, pages, params }: { page: number; pages: number; params: URLSearchParams }) => {
    if (pages < 2) return null;
    const to = (n: number) => {
        const next = new URLSearchParams(params);
        next.set("page", String(n));
        return `?${next}`;
    };
    return (
        <nav aria-label="Pages" className="flex items-center justify-center gap-3">
            {page > 1 && <ButtonLink to={to(page - 1)} variant="outline" size="sm">Previous</ButtonLink>}
            <span className="text-sm text-ink-2">Page {page} of {pages}</span>
            {page < pages && <ButtonLink to={to(page + 1)} variant="outline" size="sm">Next</ButtonLink>}
        </nav>
    );
};
