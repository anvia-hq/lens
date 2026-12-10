import { Kbd } from "@lens/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@lens/ui/components/tooltip";
import type { ReactElement, ReactNode } from "react";

/**
 * Wraps an existing element in a tooltip without replacing it.
 *
 * The trigger is the element itself, so it keeps its own accessible name (`aria-label` or visible
 * text) and behaviour: the tooltip is an explanation layered on top, never the only source of a
 * control's meaning. Native `title` is avoided for explanations because it opens after about a
 * second, cannot hold structure, and never appears on touch.
 *
 * Attach this to a control — a button, a link, a badge — rather than to content sitting inside an
 * already-clickable row: the trigger takes pointer and focus handling, so a nested trigger would
 * swallow the parent's interaction.
 */
export function WithTooltip(props: {
  /** The trigger: any single focusable or hoverable element. */
  children: ReactElement<{ disabled?: boolean }>;
  /** Short label. Keep it to a few words so it reads at a glance. */
  label: ReactNode;
  /** Optional second line: what the control does, or what its current state means. */
  description?: ReactNode;
  /** Optional keyboard hint rendered as a key cap. */
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  /** Milliseconds before opening. `0` keeps dense toolbars responsive. */
  delay?: number;
}) {
  const { children } = props;
  if (children.props.disabled === true) {
    // A disabled trigger receives no pointer or focus events, so its hint could never open.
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
