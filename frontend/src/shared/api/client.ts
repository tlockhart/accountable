/** Error body from the API: `{ detail, fields }`, plus `warnings` or `contacts` on some 409s. */
export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;
  warnings: string[];
  extra: Record<string, unknown>;

  constructor(status: number, body: Record<string, unknown>) {
    super(
      typeof body.detail === "string" ? body.detail : "Something went wrong",
    );
    this.status = status;
    this.fields = (body.fields as Record<string, string>) ?? {};
    this.warnings = (body.warnings as string[]) ?? [];
    this.extra = body;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, {
      detail: "Can't reach the server. Check that the app is running.",
    });
  }
  if (response.status === 204) return undefined as T;
  const data = await response
    .json()
    .catch(() => ({ detail: "Something went wrong" }));
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) =>
    request<T>("POST", path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string) => request<void>("DELETE", path),
};

export type ListParams = {
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
  [filter: string]: string | number | undefined;
};

export function withQuery(
  path: string,
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "")
      search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}
