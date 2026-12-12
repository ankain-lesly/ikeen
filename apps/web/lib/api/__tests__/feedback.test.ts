import { describe, expect, it } from "bun:test";
import {
  deleteFeedbackResponseSchema,
  feedbackAdminListResponseSchema,
  feedbackItemSchema,
  feedbackKeys,
} from "../feedback.api";

describe("feedback.api schemas & keys", () => {
  it("produces stable hierarchical query keys", () => {
    expect(feedbackKeys.all).toEqual(["feedback"]);
    expect(feedbackKeys.adminLists()).toEqual(["feedback", "admin", "list"]);
    expect(
      feedbackKeys.adminList({ status: "open", platform: "web", limit: 20 }),
    ).toEqual([
      "feedback",
      "admin",
      "list",
      { status: "open", platform: "web", limit: 20 },
    ]);
  });

  it("parses authenticated and anonymous FeedbackItem payloads", () => {
    const withUser = feedbackItemSchema.parse({
      id: "fb-1",
      userId: "user-1",
      rating: 5,
      category: "feature",
      tags: ["Fast & smooth", "Clean design"],
      message: "Really enjoying the workspace!",
      contactEmail: null,
      platform: "web",
      appVersion: null,
      pagePath: "/app/notes",
      status: "open",
      createdAt: "2026-12-12T10:00:00.000Z",
      updatedAt: "2026-12-12T10:00:00.000Z",
      user: {
        id: "user-1",
        email: "alex@example.com",
        firstName: "Alex",
        lastName: "Doe",
        username: "alex",
      },
    });
    expect(withUser.rating).toBe(5);
    expect(withUser.user?.email).toBe("alex@example.com");

    const anonymous = feedbackItemSchema.parse({
      id: "fb-2",
      userId: null,
      rating: 2,
      category: "bug",
      tags: ["Sync issue"],
      message: null,
      contactEmail: "guest@example.com",
      platform: "mobile",
      appVersion: "2.0.0",
      pagePath: null,
      status: "resolved",
      createdAt: "2026-12-12T10:05:00.000Z",
      updatedAt: "2026-12-12T10:06:00.000Z",
      user: null,
    });
    expect(anonymous.user).toBeNull();
    expect(anonymous.contactEmail).toBe("guest@example.com");
  });

  it("rejects out-of-range ratings", () => {
    expect(() =>
      feedbackItemSchema.parse({
        id: "fb-bad",
        userId: null,
        rating: 6,
        category: "other",
        tags: [],
        message: null,
        contactEmail: null,
        platform: "web",
        appVersion: null,
        pagePath: null,
        status: "open",
        createdAt: "2026-12-12T10:00:00.000Z",
        updatedAt: "2026-12-12T10:00:00.000Z",
      }),
    ).toThrow();
  });

  it("parses admin list and delete responses", () => {
    const list = feedbackAdminListResponseSchema.parse({
      items: [],
      total: 0,
    });
    expect(list).toEqual({ items: [], total: 0 });

    const deleted = deleteFeedbackResponseSchema.parse({
      deleted: true,
      id: "fb-1",
    });
    expect(deleted).toEqual({ deleted: true, id: "fb-1" });
  });
});
