import {
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "../../shared/api/client";
import type { Board, BoardTotals, Deal, Page } from "../../shared/api/types";
import { STAGES, type Stage } from "../../shared/lib/stages";
import { useToast } from "../../shared/ui/Toast";
import {
  applyMove,
  emptyPages,
  moveBody,
  withOpenTotals,
  type BoardState,
  type MoveInput,
} from "./board";

export const BOARD_KEY = ["pipeline", "board"] as const;
const CARDS_KEY = ["pipeline", "cards"] as const;

type MoveResponse = BoardTotals & { deal: Deal };

const cardsKey = (stage: Stage, page: number) =>
  [...CARDS_KEY, stage, page] as const;

/** Seeded and cached cards stay fresh until something invalidates them. */
const CARDS_STALE_MS = 60_000;

export function boardQuery(client: QueryClient) {
  return queryOptions({
    queryKey: BOARD_KEY,
    staleTime: CARDS_STALE_MS,
    queryFn: async (): Promise<BoardTotals> => {
      const board = await api.get<Board>("/pipeline");
      for (const column of board.columns) {
        client.setQueryData<Page<Deal>>(cardsKey(column.stage, 1), {
          items: column.cards,
          total: column.count,
          page: 1,
          page_size: column.page_size,
        });
      }
      return withOpenTotals(
        board.columns.map(
          ({ stage, count, total_value, expected_revenue }) => ({
            stage,
            count,
            total_value,
            expected_revenue,
          }),
        ),
      );
    },
  });
}

export function cardsQuery(stage: Stage, page: number) {
  return queryOptions({
    queryKey: cardsKey(stage, page),
    staleTime: CARDS_STALE_MS,
    queryFn: () => api.get<Page<Deal>>(`/pipeline/${stage}/cards?page=${page}`),
  });
}

function readState(client: QueryClient): BoardState | null {
  const totals = client.getQueryData<BoardTotals>(BOARD_KEY);
  if (!totals) return null;
  const pages = emptyPages();
  for (const [key, data] of client.getQueriesData<Page<Deal>>({
    queryKey: CARDS_KEY,
  })) {
    if (data) pages[key[2] as Stage][Number(key[3])] = data;
  }
  return { totals, pages };
}

function writeState(client: QueryClient, state: BoardState) {
  client.setQueryData(BOARD_KEY, state.totals);
  for (const stage of STAGES) {
    for (const [page, data] of Object.entries(state.pages[stage])) {
      client.setQueryData(cardsKey(stage, Number(page)), data);
    }
  }
}

export function useMoveDeal() {
  const client = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: (input: MoveInput) =>
      api.post<MoveResponse>(`/deals/${input.deal.id}/move`, moveBody(input)),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: ["pipeline"] });
      const snapshot = client.getQueriesData({ queryKey: ["pipeline"] });
      const state = readState(client);
      if (state) writeState(client, applyMove(state, input));
      return { snapshot };
    },
    onError: (_error, _input, context) => {
      for (const [key, data] of context?.snapshot ?? [])
        client.setQueryData(key, data);
      toast("Couldn't move the deal. It is back where it was.");
    },
    onSuccess: (response) => {
      const { deal, ...totals } = response;
      client.setQueryData<BoardTotals>(BOARD_KEY, totals);
      client.setQueriesData<Page<Deal>>(
        { queryKey: CARDS_KEY },
        (page) =>
          page && {
            ...page,
            items: page.items.map((d) => (d.id === deal.id ? deal : d)),
          },
      );
      client.invalidateQueries({ queryKey: ["pipeline"] });
      client.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "pipeline",
      });
    },
  });
}

export const pipelineApi = { boardQuery, cardsQuery, useMoveDeal };
