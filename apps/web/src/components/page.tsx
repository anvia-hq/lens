import { cn } from "@lens/ui/lib/utils";
import type { ReactNode } from "react";

export function Page(props: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
  headerClassName?: string;
  children: ReactNode;
}) {
  return (
    <main
      className={cn("flex w-full flex-1 flex-col gap-6 px-5 py-5 md:px-7 md:py-6", props.className)}
    >
      <header
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
          props.headerClassName,
        )}
      >
        <div className="grid gap-1">
          {props.eyebrow ? (
            <p className="font-logo text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              {props.eyebrow}
            </p>
          ) : null}
          <h1 className="font-heading text-2xl font-medium tracking-[-0.025em] text-foreground">
            {props.title}
          </h1>
          <p className="text-sm text-muted-foreground">{props.description}</p>
        </div>
        {props.action}
      </header>
      {props.children}
    </main>
  );
}
