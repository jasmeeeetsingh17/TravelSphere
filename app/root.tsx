import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useNavigation } from "react-router";
import type { Route } from "./+types/root";
import { ButtonLink } from "~/components/ui";
import { cn } from "~/lib/format";
import { getUser, loadUser } from "~/server/auth.server";
import "./app.css";

/** Runs before every loader and action, so all of them know who is signed in. */
export const middleware: Route.MiddlewareFunction[] = [({ request, context }) => loadUser(request, context)];

export const loader = ({ context }: Route.LoaderArgs) => {
    const user = getUser(context);
    return { user: user && { name: user.name, email: user.email, phone: user.phone, role: user.role } };
};

export const headers = () => ({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
});

export const links: Route.LinksFunction = () => [
    { rel: "preconnect", href: "https://fonts.googleapis.com" },
    { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
    { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Anek+Latin:wdth,wght@75..125,400..700&family=Figtree:wght@400..700&display=swap" },
];

export const meta: Route.MetaFunction = () => [
    { title: "TravelSphere | Small-group trips across India" },
    { name: "description", content: "Small-group trips across India with fixed dates, live seat counts and day-by-day plans." },
];

export function Layout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <meta charSet="utf-8" />
                <script src="/theme.js" />
                <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
                <link rel="icon" href="/assets/icons/logo.svg" type="image/svg+xml" />
                <link rel="manifest" href="/manifest.webmanifest" />
                <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
                <meta name="theme-color" content="#ffffff" suppressHydrationWarning />
                <Meta />
                <Links />
            </head>
            <body>
                {children}
                <ScrollRestoration />
                <Scripts />
            </body>
        </html>
    );
}

/** Thin bar at the top while the next page loads. Waits a moment so quick pages don't flash. */
const LoadingBar = () => {
    const busy = useNavigation().state !== "idle";
    return <div aria-hidden className={cn("fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-marigold transition-transform", busy ? "scale-x-75 delay-150 duration-[2s] ease-out" : "scale-x-0 duration-0")} />;
};

export default function App() {
    return (
        <>
            <LoadingBar />
            <Outlet />
        </>
    );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
    let title = "Something went wrong";
    let text = "The problem is on our side. Please try again in a moment.";
    if (isRouteErrorResponse(error)) {
        if (error.status === 404) [title, text] = ["We can't find that page", "It may have been moved or removed."];
        if (error.status === 403) [title, text] = ["You don't have access to this page", String(error.data)];
    } else if (import.meta.env.DEV && error instanceof Error) {
        text = error.message;
    }
    return (
        <main className="grid min-h-dvh place-items-center px-6 text-center">
            <div className="flex max-w-lg flex-col items-center gap-4">
                <img src="/assets/icons/logo.svg" alt="" className="size-12" />
                <h1 className="text-4xl font-semibold">{title}</h1>
                <p className="text-ink-2">{text}</p>
                <ButtonLink to="/" reloadDocument>Go to the home page</ButtonLink>
            </div>
        </main>
    );
}
