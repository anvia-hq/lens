import { Button } from "@lens/ui/components/button";
import { cn } from "@lens/ui/lib/utils";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Check, Copy } from "@mynaui/icons-react";
import { useState } from "react";
import { jsonSyntaxTokens, rawTraceJson } from "../utils/trace-detail";

function copyTooltipLabel(failed: boolean, copied: boolean) {
  if (failed) return "Copy failed";

  return copied ? "Copied" : "Copy JSON";
}

export function RawJsonBlock({
  embedded,
  title,
  value,
}: {
  embedded?: boolean;
  title: string;
  value: unknown;
}) {
  const json = rawTraceJson(value);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative min-w-0", !embedded && "rounded-lg border bg-muted/20")}>
      <WithTooltip
        description={
          failed ? "Clipboard access was blocked; select the text and copy it manually." : undefined
        }
        label={copyTooltipLabel(failed, copied)}
        side="left"
      >
        <Button
          aria-label={`Copy ${title} JSON`}
          className="absolute right-2 top-2 z-10"
          size="icon-sm"
          variant="secondary"
          onClick={() => {
            void navigator.clipboard
              .writeText(json)
              .then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1_500);
              })
              .catch(() => {
                setFailed(true);
                window.setTimeout(() => setFailed(false), 3_000);
              });
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </WithTooltip>
      <pre className="max-h-[32rem] overflow-auto p-3.5 pr-12 font-mono text-xs leading-5 text-syntax-base">
        {jsonSyntaxTokens(json).map((token) => (
          <span
            className={cn(
              token.type === "key" && "text-syntax-key",
              token.type === "string" && "text-syntax-string",
              token.type === "number" && "text-syntax-number",
              token.type === "boolean" && "text-syntax-literal",
              token.type === "null" && "text-syntax-comment",
            )}
            key={token.start}
          >
            {token.text}
          </span>
        ))}
      </pre>
    </div>
  );
}
