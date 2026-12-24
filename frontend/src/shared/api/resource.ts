import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, withQuery } from "./client";
import type { Page } from "./types";

export type ListQuery = {
  q?: string;
  sort?: string;
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
  status?: string;
  stage?: string;
};

type Kind = "organizations" | "contacts" | "deals";

/** The query hooks every record kind needs. Any change invalidates every cached query. */
export function resource<Item, Detail = Item, Impact = unknown>(kind: Kind) {
  const base = `/${kind}`;

  return {
    useList: (params: ListQuery) =>
      useQuery({
        queryKey: [kind, "list", params],
        queryFn: () => api.get<Page<Item>>(withQuery(base, params)),
        placeholderData: keepPreviousData,
      }),

    useDetail: (id: number, enabled = true) =>
      useQuery({
        queryKey: [kind, "detail", id],
        queryFn: () => api.get<Detail>(`${base}/${id}`),
        enabled,
      }),

    useImpact: (id: number | null) =>
      useQuery({
        queryKey: [kind, "impact", id],
        queryFn: () => api.get<Impact>(`${base}/${id}/delete-impact`),
        enabled: id !== null,
        gcTime: 0,
      }),

    useSave: () => {
      const client = useQueryClient();
      return useMutation({
        mutationFn: ({
          id,
          body,
        }: {
          id?: number;
          body: Record<string, unknown>;
        }) =>
          id
            ? api.patch<Detail>(`${base}/${id}`, body)
            : api.post<Detail>(base, body),
        onSuccess: () => client.invalidateQueries(),
      });
    },

    useDelete: () => {
      const client = useQueryClient();
      return useMutation({
        mutationFn: (id: number) => api.delete(`${base}/${id}`),
        onSuccess: () => client.invalidateQueries(),
      });
    },
  };
}
