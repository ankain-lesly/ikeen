import { describe, expect, test } from "bun:test";
import type { InfiniteData } from "@tanstack/react-query";
import type { NoteListItem } from "../schemas";
import {
  patchNoteInListCache,
  removeNoteFromListCache,
} from "../notes.api";

function makeNote(overrides: Partial<NoteListItem> = {}): NoteListItem {
  return {
    id: "note-1",
    title: "Initial title",
    folderId: null,
    userId: "user-1",
    content: "Initial body",
    tags: ["work"],
    isPinned: false,
    isArchived: false,
    summary: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    deletedAt: null,
    coverImageUrl: null,
    ...overrides,
  };
}

describe("notes list cache helpers", () => {
  test("patchNoteInListCache updates matching note in flat NoteListItem[]", () => {
    const list = [makeNote({ id: "n-1" }), makeNote({ id: "n-2", title: "Other" })];

    const updated = patchNoteInListCache(list, "n-1", {
      title: "Renamed",
      content: "Updated body",
      folderId: "folder-9",
      isPinned: true,
    }) as NoteListItem[];

    expect(updated).toHaveLength(2);
    expect(updated[0]).toMatchObject({
      id: "n-1",
      title: "Renamed",
      content: "Updated body",
      folderId: "folder-9",
      isPinned: true,
    });
    expect(updated[1]?.title).toBe("Other");
  });

  test("patchNoteInListCache updates matching note inside InfiniteData pages", () => {
    const infiniteData: InfiniteData<NoteListItem[]> = {
      pages: [
        [makeNote({ id: "n-1" })],
        [makeNote({ id: "n-2", isPinned: false }), makeNote({ id: "n-3" })],
      ],
      pageParams: [0, 20],
    };

    const updated = patchNoteInListCache(infiniteData, "n-2", {
      isPinned: true,
      folderId: "folder-3",
    }) as InfiniteData<NoteListItem[]>;

    expect(updated.pageParams).toEqual([0, 20]);
    expect(updated.pages[0]?.[0]?.isPinned).toBe(false);
    expect(updated.pages[1]?.[0]).toMatchObject({
      id: "n-2",
      isPinned: true,
      folderId: "folder-3",
    });
    expect(updated.pages[1]?.[1]?.id).toBe("n-3");
  });

  test("removeNoteFromListCache removes matching note from flat and infinite caches", () => {
    const flat = [makeNote({ id: "n-1" }), makeNote({ id: "n-2" })];
    const nextFlat = removeNoteFromListCache(flat, "n-1") as NoteListItem[];
    expect(nextFlat.map((n) => n.id)).toEqual(["n-2"]);

    const infiniteData: InfiniteData<NoteListItem[]> = {
      pages: [
        [makeNote({ id: "n-1" }), makeNote({ id: "n-2" })],
        [makeNote({ id: "n-3" })],
      ],
      pageParams: [0, 20],
    };
    const nextInfinite = removeNoteFromListCache(
      infiniteData,
      "n-2",
    ) as InfiniteData<NoteListItem[]>;
    expect(nextInfinite.pages[0]?.map((n) => n.id)).toEqual(["n-1"]);
    expect(nextInfinite.pages[1]?.map((n) => n.id)).toEqual(["n-3"]);
  });

  test("helpers defensively ignore undefined or non-array cache shapes", () => {
    expect(patchNoteInListCache(undefined, "n-1", { title: "X" })).toBeUndefined();
    expect(removeNoteFromListCache(undefined, "n-1")).toBeUndefined();

    const unexpected = { foo: "bar" } as unknown as NoteListItem[];
    expect(patchNoteInListCache(unexpected, "n-1", { title: "X" })).toBe(
      unexpected,
    );
    expect(removeNoteFromListCache(unexpected, "n-1")).toBe(unexpected);
  });
});
