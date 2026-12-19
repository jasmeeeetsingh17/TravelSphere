import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import { cn } from "~/lib/utils";

export type BottomNavItem = {
    label: string;
    Icon: LucideIcon;
    /** Where the tab goes. Leave out and pass onClick for a button (e.g. "More"). */
    href?: string;
    onClick?: () => void;
    active?: boolean;
    /** Small number on the icon, e.g. pending bookings */
    badge?: number;
    /** The raised round button in the middle */
    primary?: boolean;
};

/**
 * App-style tab bar fixed to the bottom of the screen on phones and tablets (hidden from lg up).
 * Pads itself for the iPhone home bar, so pages using it need the `pb-tabbar` class.
 */
const BottomNav = ({ items, label }: { items: BottomNavItem[]; label: string }) => (
    <nav
        aria-label={label}
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/90 backdrop-blur-lg border-t border-light-400 shadow-[0_-4px_20px_rgba(16,24,40,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
        <ul className="grid h-16 max-w-xl mx-auto" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map(({ label, Icon, href, onClick, active, badge, primary }) => {
                const body = primary ? (
                    <>
                        <span className="-mt-7 size-14 rounded-full bg-linear-to-br from-primary-100 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-primary-100/40 ring-4 ring-surface transition-transform active:scale-95">
                            <Icon size={24} />
                        </span>
                        <span className={cn("text-[11px] font-semibold", active ? "text-primary-100" : "text-dark-200")}>{label}</span>
                    </>
                ) : (
                    <>
                        <span className="relative">
                            <span
                                className={cn(
                                    "flex items-center justify-center h-8 w-14 rounded-full transition-colors",
                                    active ? "bg-primary-50 text-primary-100" : "text-gray-100"
                                )}
                            >
                                <Icon size={21} strokeWidth={active ? 2.4 : 2} />
                            </span>
                            {!!badge && (
                                <span className="absolute -top-1 right-1.5 min-w-5 h-5 px-1 rounded-full bg-amber-400 text-dark-100 text-[10px] font-bold flex items-center justify-center ring-2 ring-surface">
                                    {badge > 99 ? "99+" : badge}
                                </span>
                            )}
                        </span>
                        <span className={cn("text-[11px] font-medium", active ? "text-primary-100 font-semibold" : "text-gray-100")}>{label}</span>
                    </>
                );
                const cls = "h-full w-full flex flex-col items-center justify-center gap-0.5 select-none cursor-pointer";
                return (
                    <li key={label}>
                        {href ? (
                            <Link to={href} onClick={onClick} aria-current={active ? "page" : undefined} className={cls}>
                                {body}
                            </Link>
                        ) : (
                            <button type="button" onClick={onClick} className={cls}>
                                {body}
                            </button>
                        )}
                    </li>
                );
            })}
        </ul>
    </nav>
);

export default BottomNav;
