import { cn } from "@lens/ui/lib/utils";
import wordmarkAvif from "../assets/anvia-wordmark-h64.avif";
import wordmarkPng from "../assets/anvia-wordmark-h64.png";
import wordmarkWebp from "../assets/anvia-wordmark-h64.webp";

export function AnviaWordmark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <picture className="block leading-none">
      <source srcSet={wordmarkAvif} type="image/avif" />
      <source srcSet={wordmarkWebp} type="image/webp" />
      <img
        src={wordmarkPng}
        alt="Anvia"
        width={306}
        height={64}
        className={cn(
          "block h-4 w-auto select-none",
          inverted ? "brightness-0 invert" : "brightness-0 dark:invert",
          className,
        )}
      />
    </picture>
  );
}
