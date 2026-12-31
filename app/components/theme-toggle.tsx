import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "~/lib/format";

/** The "dark" class on <html> is the source of truth. public/theme.js sets it before the page paints. */
const subscribe = (notify: () => void) => {
    const watcher = new MutationObserver(notify);
    watcher.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => watcher.disconnect();
};
const isDark = () => document.documentElement.classList.contains("dark");

export const ThemeToggle = ({ className }: { className?: string }) => {
    const dark = useSyncExternalStore(subscribe, isDark, () => false);
    const toggle = () => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next ? "#122325" : "#ffffff");
        try {
            localStorage.setItem("ts-theme", next ? "dark" : "light");
        } catch {
            // storage is blocked, so the choice just won't be remembered
        }
    };
    return (
        <button type="button" onClick={toggle} aria-label={dark ? "Use light mode" : "Use dark mode"} className={cn("grid size-10 place-items-center rounded-full text-ink-2 hover:bg-sunken hover:text-ink", className)}>
            {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
    );
};
