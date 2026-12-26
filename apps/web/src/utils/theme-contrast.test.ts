import css from "@lens/ui/globals.css?raw";
import { describe, expect, it } from "vitest";

function variables(selector: string): Map<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return new Map(
    [...block.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((match) => [match[1]!, match[2]!]),
  );
}

const light = variables(":root");
const dark = new Map([...light, ...variables(".dark")]);

function color(theme: Map<string, string>, name: string): string {
  const value = theme.get(name) ?? "";
  const reference = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return reference === undefined ? value : color(theme, reference);
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].toSorted((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe("control outline", () => {
  it.each([
    ["light", light],
    ["dark", dark],
  ])("stays visible on every %s surface", (_name, theme) => {
    for (const surface of ["--background", "--card", "--popover", "--row-selected"]) {
      expect(
        contrast(color(theme, "--control-outline"), color(theme, surface)),
        surface,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
