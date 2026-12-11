export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers =
    init?.body === undefined
      ? { ...init?.headers }
      : { "Content-Type": "application/json", ...init?.headers };
  const response = await fetch(path, {
    credentials: "include",
    ...init,
    headers,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => undefined)) as
      | { error?: { message?: string }; message?: string }
      | undefined;
    throw new ApiError(
      body?.error?.message ?? body?.message ?? `Request failed (${response.status})`,
      response.status,
    );
  }

  if (response.status === 204 || response.headers.get("content-length") === "0") {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function queryString(
  values: Record<string, string | number | Array<string | number> | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && String(item).length > 0) params.append(key, String(item));
    }
  }
  return params.toString();
}
