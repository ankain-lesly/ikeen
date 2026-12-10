import { z } from "zod";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Note } from "@repo/types";
import { apiClient } from "./api-client";
import {
  createNoteInputSchema,
  noteDetailSchema,
  noteSchema,
  updateNoteInputSchema,
  type NoteDetail,
  type NoteListItem,
} from "./schemas";

export interface NotesFilter {
  folderId?: string;
  pinnedOnly?: boolean;
  archivedOnly?: boolean;
  includeArchived?: boolean;
  limit?: number;
  offset?: number;
}

export type CreateNotePayload = z.infer<typeof createNoteInputSchema>;
export type UpdateNotePayload = z.infer<typeof updateNoteInputSchema>;

export const noteKeys = {
  all: ["notes"] as const,
  lists: () => [...noteKeys.all, "list"] as const,
  list: (filters: NotesFilter = {}) => [...noteKeys.lists(), filters] as const,
  infinite: (pageSize: number) =>
    [...noteKeys.lists(), "infinite", pageSize] as const,
  trash: () => [...noteKeys.all, "trash"] as const,
  details: () => [...noteKeys.all, "detail"] as const,
  detail: (id: string) => [...noteKeys.details(), id] as const,
};

function buildNotesParams(filters: NotesFilter): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.folderId !== undefined) params.folderId = filters.folderId;
  if (filters.pinnedOnly) params.pinnedOnly = "true";
  if (filters.archivedOnly) params.archivedOnly = "true";
  if (filters.includeArchived) params.includeArchived = "true";
  if (filters.limit !== undefined) params.limit = String(filters.limit);
  if (filters.offset !== undefined) params.offset = String(filters.offset);
  return params;
}

export function useNotes(filters: NotesFilter = {}, enabled = true) {
  return useQuery({
    queryKey: noteKeys.list(filters),
    queryFn: async (): Promise<NoteListItem[]> => {
      const { data } = await apiClient.get("/api/v1/notes", {
        params: buildNotesParams(filters),
      });
      return z.array(noteSchema).parse(data);
    },
    enabled,
  });
}

export function useInfiniteNotes(pageSize = 20, enabled = true) {
  return useInfiniteQuery({
    queryKey: noteKeys.infinite(pageSize),
    queryFn: async ({ pageParam }): Promise<NoteListItem[]> => {
      const { data } = await apiClient.get("/api/v1/notes", {
        params: buildNotesParams({ limit: pageSize, offset: pageParam }),
      });
      return z.array(noteSchema).parse(data);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < pageSize) return undefined;
      return allPages.reduce((sum, page) => sum + page.length, 0);
    },
    enabled,
  });
}

export function useNote(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: noteKeys.detail(id ?? ""),
    queryFn: async (): Promise<NoteDetail> => {
      const { data } = await apiClient.get(`/api/v1/notes/${id}`);
      return noteDetailSchema.parse(data);
    },
    enabled: Boolean(id) && enabled,
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: CreateNotePayload): Promise<Note> => {
      const payload = createNoteInputSchema.parse(dto);
      const { data } = await apiClient.post("/api/v1/notes", payload);
      return noteSchema.parse(data);
    },
    onSuccess: (created) => {
      queryClient.setQueryData<NoteDetail>(noteKeys.detail(created.id), {
        ...created,
        blocks: [],
      });
      queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
    },
  });
}

export type NoteListCacheData = NoteListItem[] | InfiniteData<NoteListItem[]>;

function isInfiniteNotesData(
  data: unknown,
): data is InfiniteData<NoteListItem[]> {
  return (
    typeof data === "object" &&
    data !== null &&
    "pages" in data &&
    Array.isArray((data as InfiniteData<NoteListItem[]>).pages)
  );
}

export function patchNoteInListCache(
  data: NoteListCacheData | undefined,
  id: string,
  dto: UpdateNotePayload,
): NoteListCacheData | undefined {
  if (Array.isArray(data)) {
    return data.map((n) => (n.id === id ? { ...n, ...dto } : n));
  }
  if (isInfiniteNotesData(data)) {
    return {
      ...data,
      pages: data.pages.map((page) =>
        page.map((n) => (n.id === id ? { ...n, ...dto } : n)),
      ),
    };
  }
  return data;
}

export function removeNoteFromListCache(
  data: NoteListCacheData | undefined,
  id: string,
): NoteListCacheData | undefined {
  if (Array.isArray(data)) {
    return data.filter((n) => n.id !== id);
  }
  if (isInfiniteNotesData(data)) {
    return {
      ...data,
      pages: data.pages.map((page) => page.filter((n) => n.id !== id)),
    };
  }
  return data;
}

export function useUpdateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      dto,
    }: {
      id: string;
      dto: UpdateNotePayload;
    }): Promise<Note> => {
      const payload = updateNoteInputSchema.parse(dto);
      const { data } = await apiClient.patch(`/api/v1/notes/${id}`, payload);
      return noteSchema.parse(data);
    },
    onMutate: async ({ id, dto }) => {
      await queryClient.cancelQueries({ queryKey: noteKeys.detail(id) });
      await queryClient.cancelQueries({ queryKey: noteKeys.lists() });

      const prevDetail = queryClient.getQueryData<NoteDetail>(
        noteKeys.detail(id),
      );
      const prevLists = queryClient.getQueriesData<NoteListCacheData>({
        queryKey: noteKeys.lists(),
      });

      if (prevDetail) {
        queryClient.setQueryData<NoteDetail>(noteKeys.detail(id), {
          ...prevDetail,
          ...dto,
        });
      }

      for (const [key, list] of prevLists) {
        if (!list) continue;
        queryClient.setQueryData<NoteListCacheData>(
          key,
          patchNoteInListCache(list, id, dto),
        );
      }

      return { prevDetail, prevLists };
    },
    onError: (_err, { id }, ctx) => {
      if (ctx?.prevDetail) {
        queryClient.setQueryData(noteKeys.detail(id), ctx.prevDetail);
      }
      if (ctx?.prevLists) {
        for (const [key, list] of ctx.prevLists) {
          queryClient.setQueryData(key, list);
        }
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<NoteDetail>(
        noteKeys.detail(updated.id),
        (prev) => (prev ? { ...prev, ...updated } : undefined),
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<Note> => {
      const { data } = await apiClient.delete(`/api/v1/notes/${id}`);
      return noteSchema.parse(data);
    },
    onSuccess: (_deleted, id) => {
      void queryClient.cancelQueries({ queryKey: noteKeys.detail(id) });
      const cachedLists = queryClient.getQueriesData<NoteListCacheData>({
        queryKey: noteKeys.lists(),
      });
      for (const [key, list] of cachedLists) {
        if (!list) continue;
        queryClient.setQueryData<NoteListCacheData>(
          key,
          removeNoteFromListCache(list, id),
        );
      }
      queryClient.removeQueries({
        queryKey: noteKeys.detail(id),
        type: "inactive",
      });
      queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
      queryClient.invalidateQueries({ queryKey: noteKeys.trash() });
    },
  });
}

export function useTrashedNotes(enabled = true) {
  return useQuery({
    queryKey: noteKeys.trash(),
    queryFn: async (): Promise<Note[]> => {
      const { data } = await apiClient.get("/api/v1/notes/trash");
      return z.array(noteSchema).parse(data);
    },
    enabled,
  });
}

export function useRestoreNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<Note> => {
      const { data } = await apiClient.post(`/api/v1/notes/${id}/restore`);
      return noteSchema.parse(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: noteKeys.trash() });
      queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
    },
  });
}

export function usePermanentDeleteNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      id: string,
    ): Promise<{ id: string; deleted: boolean }> => {
      const { data } = await apiClient.delete(`/api/v1/notes/${id}/permanent`);
      return z.object({ id: z.string(), deleted: z.boolean() }).parse(data);
    },
    onSuccess: (_res, id) => {
      queryClient.removeQueries({ queryKey: noteKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: noteKeys.trash() });
    },
  });
}
