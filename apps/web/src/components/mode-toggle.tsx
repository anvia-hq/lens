import { Button } from "@lens/ui/components/button";
import { SidebarMenuButton } from "@lens/ui/components/sidebar";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Monitor as Laptop, Moon, Sun } from "@mynaui/icons-react";
import { type Theme, useTheme } from "../hooks/use-theme";

const themeIcons = {
  light: Sun,
  dark: Moon,
  system: Laptop,
} as const;

const nextThemeMap: Record<Theme, Theme> = {
  system: "light",
  light: "dark",
  dark: "system",
};

export function ModeToggle({ standalone = false }: { standalone?: boolean }) {
  const { theme, setTheme } = useTheme();
  const Icon = themeIcons[theme];
  const nextTheme = nextThemeMap[theme];
  const label =
    theme === "system" ? "System theme" : `${theme[0]?.toUpperCase()}${theme.slice(1)} theme`;
  const toggleProps = {
    type: "button" as const,
    "aria-label": `${label}. Switch to ${nextTheme} theme`,
    onClick: () => setTheme(nextTheme),
  };
  const tooltip = {
    description:
      theme === "system"
        ? `Follows your OS setting. Next: ${nextTheme}.`
        : `Switch to ${nextTheme} theme.`,
    label,
    side: "bottom" as const,
  };
  const trigger = standalone ? (
    <Button variant="ghost" size="icon" {...toggleProps}>
      <Icon />
    </Button>
  ) : (
    <SidebarMenuButton className="size-8 justify-center p-0" {...toggleProps}>
      <Icon />
    </SidebarMenuButton>
  );
  return <WithTooltip {...tooltip}>{trigger}</WithTooltip>;
}
