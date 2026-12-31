import { Link } from "react-router";
import { Ticket } from "lucide-react";
import { ButtonLink, Empty, StatusTag } from "~/components/ui";
import { formatDay, money, plural, today } from "~/lib/format";
import { requireUser } from "~/server/auth.server";
import { listOwnBookings } from "~/server/bookings.server";
import type { Route } from "./+types/bookings";

export const meta = () => [{ title: "My trips | TravelSphere" }];

export async function loader({ request, context }: Route.LoaderArgs) {
    const all = await listOwnBookings(requireUser(request, context).id);
    const isUpcoming = (b: (typeof all)[number]) => (b.status === "pending" || b.status === "confirmed") && b.startDate >= today();
    return { upcoming: all.filter(isUpcoming).reverse(), past: all.filter((b) => !isUpcoming(b)) }; // soonest first, then latest first
}

type Row = Route.ComponentProps["loaderData"]["past"][number];

const List = ({ title, rows }: { title: string; rows: Row[] }) => (
    <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <ul className="flex flex-col gap-4">
            {rows.map((b) => (
                <li key={b.id} className="card relative grid overflow-hidden hover:shadow-lift sm:grid-cols-[13rem_1fr]">
                    <img src={b.imageUrl} alt="" className="h-36 w-full object-cover sm:h-full" />
                    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div className="flex flex-col gap-1.5">
                            <StatusTag status={b.status} />
                            <h3 className="text-xl font-semibold"><Link to={`/account/bookings/${b.reference}`} className="after:absolute after:inset-0 hover:text-brand">{b.tripTitle}</Link></h3>
                            <p className="text-ink-2">{formatDay(b.startDate, "long")} · {plural(b.travellers, "traveller")}</p>
                        </div>
                        <p className="text-right"><strong className="block text-lg tabular-nums">{money(b.totalAmount)}</strong><span className="text-sm text-ink-3">{b.reference}</span></p>
                    </div>
                </li>
            ))}
        </ul>
    </section>
);

export default function Bookings({ loaderData: { upcoming, past } }: Route.ComponentProps) {
    return (
        <div className="flex flex-col gap-10">
            <h1 className="sr-only">My trips</h1>
            {upcoming.length ? <List title="Coming up" rows={upcoming} /> : <Empty Icon={Ticket} title="No trips coming up" action={<ButtonLink to="/trips">Find a trip</ButtonLink>}>When you request a booking, it shows here with its status.</Empty>}
            {past.length > 0 && <List title="Past and cancelled" rows={past} />}
        </div>
    );
}
