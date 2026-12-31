/** Small display helpers shared by the server and the browser. */
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** 120000 -> "₹1,20,000" (Indian digit grouping) */
export const money = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** 120000 -> "₹1.2L", 25000 -> "₹25K", for chart labels and tiles */
export const moneyShort = (n: number) =>
    n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${Math.round(n / 1e3)}K` : `₹${Math.round(n)}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** Every date in the app is shown and compared in India time, whatever the server's time zone is. */
const TZ = "Asia/Kolkata";

/** Today in India as YYYY-MM-DD, optionally moved by some days. */
export const today = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: TZ });

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const daysUntil = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

type DateStyle = "short" | "medium" | "long" | "month";
const DATE_STYLES: Record<DateStyle, Intl.DateTimeFormatOptions> = {
    short: { day: "numeric", month: "short" },
    medium: { day: "numeric", month: "short", year: "numeric" },
    long: { weekday: "short", day: "numeric", month: "long", year: "numeric" },
    month: { month: "long", year: "numeric" },
};

/** Formats a calendar day (YYYY-MM-DD). */
export const formatDay = (day: string, style: DateStyle = "medium") =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { ...DATE_STYLES[style], timeZone: "UTC" });

/** Formats a moment in time (a timestamp from the database). */
export const formatWhen = (at: Date | string, withTime = false) =>
    new Date(at).toLocaleString("en-IN", { ...DATE_STYLES.medium, ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}), timeZone: TZ });

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
