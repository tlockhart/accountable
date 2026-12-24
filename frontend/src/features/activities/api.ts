import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, withQuery } from "../../shared/api/client";
import type { Activity, Page } from "../../shared/api/types";

export type TimelineKind = "organizations" | "contacts" | "deals";

export function useTimeline(kind: TimelineKind, id: number, page: number) {
  return useQuery({
    queryKey: ["timeline", kind, id, page],
    queryFn: () =>
      api.get<Page<Activity>>(withQuery(`/${kind}/${id}/timeline`, { page })),
    placeholderData: keepPreviousData,
  });
}

export function useSaveActivity() {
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
        ? api.patch<Activity>(`/activities/${id}`, body)
        : api.post<Activity>("/activities", body),
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useDeleteActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.delete(`/activities/${id}`),
    onSuccess: () => client.invalidateQueries(),
  });
}
