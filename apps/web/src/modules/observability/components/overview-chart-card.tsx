import type { ReactNode } from "react";

export function OverviewChartCard(props: {
  title: string;
  description: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border/80 bg-card p-5 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <header className="flex items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 className="font-heading text-sm font-medium tracking-tight text-foreground">
            {props.title}
          </h2>
          <p className="text-xs text-muted-foreground">{props.description}</p>
        </div>
        {props.meta}
      </header>
      <div>{props.children}</div>
    </section>
  );
}
