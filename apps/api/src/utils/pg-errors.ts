const UNIQUE_VIOLATION = "23505";

export function isPgUniqueViolation(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current = error;

  while (typeof current === "object" && current !== null && !seen.has(current)) {
    if ("code" in current && current.code === UNIQUE_VIOLATION) return true;

    seen.add(current);
    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}
