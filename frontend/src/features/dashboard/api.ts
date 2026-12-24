import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, withQuery } from "../../shared/api/client";
import type {
  Activity,
  Dashboard,
  DashboardPeriod,
} from "../../shared/api/types";

export const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: "this_month", label: "This month" },
  { value: "this_quarter", label: "This quarter" },
  { value: "this_year", label: "This year" },
  { value: "last_12_months", label: "Last 12 months" },
  { value: "last_year", label: "Last year" },
];

export function useDashboard(period: DashboardPeriod) {
  return useQuery({
    queryKey: ["dashboard", period],
    queryFn: () => api.get<Dashboard>(withQuery("/dashboard", { period })),
    placeholderData: keepPreviousData,
  });
}

export function useMarkFollowUpDone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api.patch<Activity>(`/activities/${id}`, { follow_up_done: true }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
