import { Link } from "react-router";
import { MessageSquareQuote } from "lucide-react";
import { ActionButton, PageHead } from "~/components/admin";
import { Empty, Stars, Tag } from "~/components/ui";
import { cn, formatWhen } from "~/lib/format";
import { adminReviews, setReviewHidden } from "~/server/bookings.server";
import { uuidOr404 } from "~/server/errors.server";
import type { Route } from "./+types/reviews";

export const loader = async () => ({ reviews: await adminReviews() });

export async function action({ request }: Route.ActionArgs) {
    const form = await request.formData();
    await setReviewHidden(uuidOr404(form.get("id")), form.get("hidden") === "true");
    return { error: undefined };
}

export default function Reviews({ loaderData: { reviews } }: Route.ComponentProps) {
    return (
        <>
            <PageHead title="Reviews" />
            {reviews.length ? (
                <ul className="card divide-y divide-line">
                    {reviews.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-start gap-4 p-5">
                            <div className={cn("min-w-60 flex-1", r.hidden && "opacity-60")}>
                                <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Stars value={r.rating} /><strong>{r.author}</strong><span className="text-sm text-ink-3">{formatWhen(r.createdAt)} · {r.reference}</span>{r.hidden && <Tag>Hidden</Tag>}</p>
                                <p className="mt-1.5 max-w-[70ch] leading-7">{r.comment}</p>
                                <Link to={`/trips/${r.slug}`} className="text-sm text-brand hover:underline">{r.trip}</Link>
                            </div>
                            <ActionButton fields={{ id: r.id, hidden: String(!r.hidden) }} variant="outline">{r.hidden ? "Show" : "Hide"}</ActionButton>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty Icon={MessageSquareQuote} title="No reviews yet">Travellers can leave one after their trip is marked completed.</Empty>
            )}
        </>
    );
}
