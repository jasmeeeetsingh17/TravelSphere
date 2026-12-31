import type { ReactNode } from "react";

export const AuthCard = ({ title, image, children }: { title: string; image: string; children: ReactNode }) => (
    <div className="wrapper max-w-5xl py-10 sm:py-14">
        <div className="card grid overflow-hidden md:grid-cols-2">
            <div className="flex flex-col gap-5 p-6 sm:p-10"><h1 className="text-4xl font-semibold">{title}</h1>{children}</div>
            <img src={image} alt="" className="hidden size-full object-cover md:block" />
        </div>
    </div>
);
