import { Kbd } from "@lens/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@lens/ui/components/tooltip";
import type { ReactElement, ReactNode } from "react";

export function WithTooltip(props: {
  children: ReactElement<{ disabled?: boolean }>;

  label: ReactNode;

  description?: ReactNode;

  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";

  delay?: number;
}) {
  const { children } = props;

  if (children.props.disabled === true) {
    return children;
  }

  return (
    <Tooltip>
      <TooltipTrigger delay={props.delay ?? 400} render={children} />
      <TooltipContent side={props.side ?? "bottom"} align={props.align ?? "center"}>
        <span className="grid gap-0.5">
          <span className="flex items-center gap-1.5 font-medium">
            {props.label}
            {props.shortcut === undefined ? null : <Kbd>{props.shortcut}</Kbd>}
          </span>
          {props.description === undefined ? null : (
            <span className="font-normal opacity-80">{props.description}</span>
          )}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
