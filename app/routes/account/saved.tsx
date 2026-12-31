import { Heart } from "lucide-react";
import { TripCard } from "~/components/trip-card";
import { ButtonLink, Empty } from "~/components/ui";
import { requireUser } from "~/server/auth.server";
import { listTrips, savedTripIds } from "~/server/trips.server";
import type { Route } from "./+types/saved";

export const meta = () => [{ title: "Saved trips | TravelSphere" }];

export async function loader({ request, context }: Route.LoaderArgs) {
    const ids = await savedTripIds(requireUser(request, context).id);
    return { trips: ids.length ? (await listTrips({}, { ids, limit: 100 })).trips : [] };
}

export default function Saved({ loaderData: { trips } }: Route.ComponentProps) {
    return (
        <>
            <h1 className="sr-only">Saved trips</h1>
            {trips.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{trips.map((t) => <TripCard key={t.id} trip={t} saved />)}</div> : <Empty Icon={Heart} title="Nothing saved yet" action={<ButtonLink to="/trips">Browse trips</ButtonLink>}>Tap the heart on any trip to keep it here.</Empty>}
        </>
    );
}
