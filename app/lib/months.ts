import { formatDay, today } from "./format";

/** The next few months as { value: "2027-01", label: "January 2027" } for date filters. */
export const upcomingMonths = (count = 6) => {
    const [y, m] = today().split("-").map(Number);
    return Array.from({ length: count }, (_, i) => {
        const value = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7);
        return { value, label: formatDay(`${value}-01`, "month") };
    });
};
