import { ButtonPrimitive } from "@lens/ui/components/button";
import { Activity, Database, FlaskConical } from "@mynaui/icons-react";
import { type ReactNode, useContext, useEffect, useId, useState } from "react";
import { AnviaWordmark } from "../../../components/anvia-wordmark";
import { ModeToggle } from "../../../components/mode-toggle";
import { ThemeContext } from "../../../hooks/use-theme";
import "./auth-shell.css";
import { GlassDispersionCanvas } from "./glass-dispersion-canvas";

const BULLETS = [
  { icon: Activity, label: "Observability and evaluation for production agents" },
  { icon: FlaskConical, label: "Evidence-backed release gates" },
  { icon: Database, label: "Your data stays on infrastructure you control" },
] as const;

const PILLARS = [
  {
    id: "traces",
    title: "End-to-end traces",
    copy: "Follow model calls, tools, errors, latency, and usage through the complete run that produced them.",
  },
  {
    id: "evaluations",
    title: "Comparable evaluation",
    copy: "Keep suite, case, metric, release, dataset version, and trace identity together as one evaluation run.",
  },
  {
    id: "ownership",
    title: "Self-hosted control",
    copy: "Send native Anvia telemetry or supported OTLP traces to infrastructure and storage your team operates.",
  },
] as const;

function matchesMedia(query: string): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(query).matches
  );
}

export function AuthShell(props: {
  sectionIndex: string;
  title: string;
  description: ReactNode;
  asideTitle: string;
  children: ReactNode;
}) {
  const hasTheme = useContext(ThemeContext) !== null;
  const baseId = useId();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    matchesMedia("(prefers-reduced-motion: reduce)"),
  );
  const [showAsideCanvas, setShowAsideCanvas] = useState(() => matchesMedia("(min-width: 1024px)"));

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const syncMotion = () => setReducedMotion(motionQuery.matches);
    const syncDesktop = () => setShowAsideCanvas(desktopQuery.matches);
    syncMotion();
    syncDesktop();
    motionQuery.addEventListener("change", syncMotion);
    desktopQuery.addEventListener("change", syncDesktop);
    return () => {
      motionQuery.removeEventListener("change", syncMotion);
      desktopQuery.removeEventListener("change", syncDesktop);
    };
  }, []);

  return (
    <main className="grid min-h-svh grid-cols-1 bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_28px_minmax(0,2fr)]">
      <aside
        className="relative hidden overflow-hidden bg-muted text-foreground lg:flex lg:flex-col dark:bg-[#0a0a0a] dark:text-[#ededed]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setPaused(false);
          }
        }}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="auth-glass-fallback" />
          {showAsideCanvas ? <GlassDispersionCanvas reducedMotion={reducedMotion} /> : null}
        </div>

        <div className="relative z-10 flex flex-1 flex-col justify-between gap-10 p-8 xl:p-10">
          <div>
            <div className="flex items-center gap-3">
              <AnviaWordmark />
              <span className="h-3.5 w-px bg-border dark:bg-white/20" aria-hidden="true" />
              <span className="font-logo text-xs text-muted-foreground dark:text-[#a3a3a3]">
                Lens
              </span>
            </div>

            <div className="mt-10 inline-flex h-7 w-fit items-center gap-2 rounded-md border border-border bg-background/75 px-2.5 font-logo text-xs font-medium text-muted-foreground backdrop-blur-xs dark:border-[#353535] dark:bg-[#0a0a0a]/65 dark:text-[#c9c9c9]">
              <span
                className="size-1.5 rounded-full bg-status-success dark:bg-[#7fd39a]"
                aria-hidden="true"
              />
              <span>anvia/lens · self-hosted</span>
            </div>

            <h2 className="mt-5 text-[clamp(30px,2.7vw,44px)] leading-[1.04] font-medium tracking-[-0.025em] whitespace-pre-line text-foreground dark:text-white">
              {props.asideTitle}
            </h2>

            <ul className="mt-6 grid gap-3">
              {BULLETS.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="flex items-center gap-2.5 text-[13.5px] leading-snug text-muted-foreground dark:text-[#c9c9c9]"
                >
                  <Icon className="size-4 shrink-0 text-foreground dark:text-white" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={`auth-pillars grid min-h-[214px] content-end${paused ? " is-paused" : ""}`}
          >
            {PILLARS.map((pillar, index) => {
              const isActive = index === active;
              const panelId = `${baseId}-panel-${pillar.id}`;
              return (
                <div
                  key={pillar.id}
                  className={`auth-pillar relative${isActive ? " is-active" : ""}`}
                >
                  <span className="auth-pillar-rule" aria-hidden="true">
                    {isActive ? (
                      <span
                        key={`${pillar.id}-${active}`}
                        className="auth-pillar-progress"
                        onAnimationEnd={() => {
                          if (!reducedMotion) {
                            setActive((current) => (current + 1) % PILLARS.length);
                          }
                        }}
                      />
                    ) : null}
                  </span>
                  <ButtonPrimitive
                    type="button"
                    className="auth-pillar-trigger"
                    aria-expanded={isActive}
                    aria-controls={panelId}
                    onClick={() => setActive(index)}
                  >
                    {pillar.title}
                  </ButtonPrimitive>
                  <div id={panelId} className="auth-pillar-body" aria-hidden={!isActive}>
                    <div className="auth-pillar-body-inner">
                      <p>{pillar.copy}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      <div
        aria-hidden="true"
        className="relative hidden border-x border-border bg-background lg:block"
      >
        <div className="auth-ruler-ticks" />
        <div className="auth-ruler-mark">
          <span>{props.sectionIndex}</span>
        </div>
      </div>

      <section className="relative flex min-h-svh flex-col items-center justify-center bg-background px-6 py-16 sm:px-10">
        <div className="absolute top-5 left-6 flex items-center gap-3 sm:top-6 sm:left-8 lg:hidden">
          <AnviaWordmark />
          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <span className="font-logo text-xs text-muted-foreground">Lens</span>
        </div>
        {hasTheme ? (
          <div className="absolute top-4 right-5 sm:top-6 sm:right-8">
            <ModeToggle standalone />
          </div>
        ) : null}

        <div className="w-full max-w-[380px]">
          <div className="mb-7">
            <h1 className="text-2xl font-medium tracking-[-0.025em] text-foreground">
              {props.title}
            </h1>
            <p className="mt-1.5 text-base text-muted-foreground">{props.description}</p>
          </div>
          {props.children}
        </div>
      </section>
    </main>
  );
}
