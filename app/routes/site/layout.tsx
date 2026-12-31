import { useEffect, useRef } from "react";
import { Form, Link, NavLink, Outlet, useLocation } from "react-router";
import { ChevronDown, Clock, Compass, Heart, House, LogOut, Mail, MapPin, Phone, Shield, Sparkles, Ticket, UserRound } from "lucide-react";
import { ThemeToggle } from "~/components/theme-toggle";
import { ButtonLink } from "~/components/ui";
import { cn, initials } from "~/lib/format";
import { CONTACT } from "~/lib/site";
import { useUser } from "~/lib/use-user";

export const Logo = ({ className }: { className?: string }) => (
    <Link to="/" className={cn("flex items-center gap-2 font-display text-2xl font-semibold tracking-tight", className)}>
        <img src="/assets/icons/logo.svg" alt="" className="size-8" /> TravelSphere
    </Link>
);

const AccountMenu = () => {
    const user = useUser();
    const menu = useRef<HTMLDetailsElement>(null);
    const { pathname } = useLocation();

    useEffect(() => {
        const close = (e: Event) => {
            if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) menu.current?.removeAttribute("open");
        };
        document.addEventListener("click", close);
        document.addEventListener("keydown", close);
        return () => {
            document.removeEventListener("click", close);
            document.removeEventListener("keydown", close);
        };
    }, []);
    useEffect(() => menu.current?.removeAttribute("open"), [pathname]);

    if (!user) return <ButtonLink to="/login" size="sm">Sign in</ButtonLink>;
    const item = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-sunken";
    return (
        <details ref={menu} className="relative">
            <summary className="flex list-none items-center gap-1.5 rounded-full border border-line p-1 pr-2.5 hover:border-brand" aria-label="Your account">
                <span className="grid size-8 place-items-center rounded-full bg-brand text-xs font-bold text-on-brand">{initials(user.name)}</span>
                <ChevronDown size={16} aria-hidden />
            </summary>
            <div className="card absolute right-0 z-40 mt-2 w-60 p-2 shadow-lift">
                <p className="px-3 pt-1.5 pb-2.5 text-sm"><strong className="block truncate">{user.name}</strong><span className="block truncate text-ink-3">{user.email}</span></p>
                {user.role === "admin" && <Link to="/admin" className={item}><Shield size={17} /> Admin panel</Link>}
                <Link to="/account" className={item}><Ticket size={17} /> My trips</Link>
                <Link to="/account/saved" className={item}><Heart size={17} /> Saved trips</Link>
                <Link to="/account/profile" className={item}><UserRound size={17} /> Profile</Link>
                <Form method="post" action="/logout"><button className={item}><LogOut size={17} /> Sign out</button></Form>
            </div>
        </details>
    );
};

const NAV = [{ to: "/trips", label: "All trips" }, { to: "/suggest", label: "Help me choose" }, { to: "/#dates", label: "Departures" }, { to: "/#help", label: "Help" }];

const Header = () => {
    const { pathname } = useLocation();
    return (
        <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
            <div className="wrapper flex h-16 items-center gap-6">
                <Logo />
                <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
                    {NAV.map((n) => (
                        <Link key={n.to} to={n.to} aria-current={pathname === n.to ? "page" : undefined} className="rounded-full px-3.5 py-2 text-[0.9375rem] font-medium text-ink-2 hover:text-ink aria-[current]:bg-brand-soft aria-[current]:text-brand">
                            {n.label}
                        </Link>
                    ))}
                </nav>
                <div className="ml-auto flex items-center gap-1.5 md:ml-0"><ThemeToggle /><AccountMenu /></div>
            </div>
        </header>
    );
};

/** App-style tab bar on phones. */
const TabBar = () => {
    const user = useUser();
    const tabs = [
        { to: "/", label: "Home", Icon: House },
        { to: "/trips", label: "Trips", Icon: Compass },
        { to: "/suggest", label: "Choose", Icon: Sparkles },
        { to: "/account", label: user ? "My trips" : "Account", Icon: user ? Ticket : UserRound },
    ];
    return (
        <nav aria-label="Quick links" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
            <ul className="grid h-15 grid-cols-4">
                {tabs.map(({ to, label, Icon }) => (
                    <li key={to}>
                        <NavLink to={to} end={to === "/"} className={({ isActive }) => cn("flex h-full flex-col items-center justify-center gap-0.5 text-xs font-medium", isActive ? "text-brand" : "text-ink-3")}>
                            <Icon size={21} aria-hidden /> {label}
                        </NavLink>
                    </li>
                ))}
            </ul>
        </nav>
    );
};

const Footer = () => {
    const link = "hover:text-night-ink hover:underline";
    return (
        <footer className="no-print on-night bg-night pb-20 text-night-ink-2 md:pb-0">
            <div className="wrapper grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
                <div className="flex flex-col gap-3">
                    <Logo className="text-night-ink" />
                    <p className="max-w-xs leading-7">Small-group trips across India with fixed dates and a plan for every day.</p>
                </div>
                <nav aria-label="Trips" className="flex flex-col gap-2.5">
                    <h2 className="text-lg font-semibold text-night-ink">Trips</h2>
                    <Link to="/trips" className={link}>All trips</Link>
                    <Link to="/trips?sort=soonest" className={link}>Leaving soonest</Link>
                    <Link to="/suggest" className={link}>Help me choose</Link>
                </nav>
                <nav aria-label="Account" className="flex flex-col gap-2.5">
                    <h2 className="text-lg font-semibold text-night-ink">Account</h2>
                    <Link to="/account" className={link}>My trips</Link>
                    <Link to="/account/saved" className={link}>Saved trips</Link>
                    <Link to="/admin" className={link}>Staff sign-in</Link>
                </nav>
                <address className="flex flex-col gap-2.5 not-italic">
                    <h2 className="text-lg font-semibold text-night-ink">Talk to us</h2>
                    <a href={CONTACT.phoneHref} className={cn(link, "flex items-center gap-2.5")}><Phone size={16} aria-hidden /> {CONTACT.phone}</a>
                    <a href={`mailto:${CONTACT.email}`} className={cn(link, "flex items-center gap-2.5")}><Mail size={16} aria-hidden /> {CONTACT.email}</a>
                    <span className="flex items-center gap-2.5"><Clock size={16} aria-hidden /> {CONTACT.hours}</span>
                    <span className="flex items-center gap-2.5"><MapPin size={16} aria-hidden /> {CONTACT.address}</span>
                </address>
            </div>
            <p className="wrapper border-t border-night-line py-5 text-sm">© {new Date().getFullYear()} TravelSphere</p>
        </footer>
    );
};

export default function SiteLayout() {
    return (
        <div className="flex min-h-dvh flex-col">
            <a href="#main" className="sr-only z-50 bg-surface p-3 focus:not-sr-only focus:absolute">Skip to content</a>
            <Header />
            <main id="main" className="flex-1"><Outlet /></main>
            <Footer />
            <TabBar />
        </div>
    );
}
