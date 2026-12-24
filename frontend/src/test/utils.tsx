import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import { ToastProvider } from "../shared/ui/Toast";

type RenderOptions = {
  /** Where the router starts, e.g. "/deals/3". */
  route?: string;
  /** Route pattern the element is mounted on, e.g. "/deals/:id". Defaults to matching every path. */
  path?: string;
};

export function renderWithProviders(
  ui: ReactElement,
  { route = "/", path = "*" }: RenderOptions = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const result = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { ...result, client };
}

export type FetchCall = { method: string; path: string; body: unknown };
type Reply =
  unknown | ((call: FetchCall) => unknown | { status: number; body: unknown });
type Handlers = Record<string, Reply>;

/**
 * Replaces fetch. Keys are "METHOD /path" with the /api prefix removed and the query string kept,
 * e.g. "GET /deals?page=1". A key without a query string also matches any query string.
 * A reply is a body, or a function returning a body or `{ status, body }`.
 */
export function mockApi(handlers: Handlers) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input).replace(/^\/api/, "");
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const call = { method, path: url, body };
      calls.push(call);
      const withoutQuery = url.split("?")[0];
      const reply =
        handlers[`${method} ${url}`] ?? handlers[`${method} ${withoutQuery}`];
      if (reply === undefined) {
        return new Response(
          JSON.stringify({
            detail: `No mock for ${method} ${url}`,
            fields: {},
          }),
          { status: 404 },
        );
      }
      const value =
        typeof reply === "function"
          ? (reply as (c: FetchCall) => unknown)(call)
          : reply;
      if (
        value &&
        typeof value === "object" &&
        "status" in value &&
        "body" in value
      ) {
        const { status, body: replyBody } = value as {
          status: number;
          body: unknown;
        };
        return new Response(status === 204 ? null : JSON.stringify(replyBody), {
          status,
        });
      }
      return new Response(JSON.stringify(value), { status: 200 });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}
