import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { folders, notes } from "./schema";
import * as schema from "./schema";

// Deterministic valid RFC 4122 UUIDv4 constants for onboarding seed entities
export const SEED_FOLDER_PROJECTS = "018f0000-0000-4000-8000-000000000001";
export const SEED_FOLDER_FOOD = "018f0000-0000-4000-8000-000000000002";
export const SEED_FOLDER_REFERRAL = "018f0000-0000-4000-8000-000000000003";
export const SEED_FOLDER_SECRET = "018f0000-0000-4000-8000-000000000004";

export const SEED_NOTE_WELCOME = "018f0000-0001-4000-8000-000000000001";
export const SEED_NOTE_QUICK_TIPS = "018f0000-0001-4000-8000-000000000002";
export const SEED_NOTE_PROJECT_IDEAS = "018f0000-0001-4000-8000-000000000003";
export const SEED_NOTE_MARKDOWN_DEMO = "018f0000-0001-4000-8000-000000000004";
export const SEED_NOTE_TASK_LIST = "018f0000-0001-4000-8000-000000000005";
export const SEED_NOTE_ARCHIVE_DEMO = "018f0000-0001-4000-8000-000000000006";
export const SEED_NOTE_TAGGING_DEMO = "018f0000-0001-4000-8000-000000000007";
export const SEED_NOTE_OFFLINE_DEMO = "018f0000-0001-4000-8000-000000000008";

/**
 * Seeds initial onboarding folders and notes into SQLite database if empty.
 * Idempotent: safe to call on every app startup.
 */
export async function seedDefaultNotes(
  db: ExpoSQLiteDatabase<typeof schema>,
): Promise<void> {
  try {
    if (__DEV__) {
      // const result = await db.delete(notes);
      // console.log({result})
    }

    // 1. Seed Folders if empty
    await seedFolders(db);

    // 2. Seed Default Notes
    // await seedNotes(db);
  } catch (error) {
    console.log("[🚨] Failed to seed default notes:", error);
  }
}

// Seed Folders
export async function seedNotes(
  db: ExpoSQLiteDatabase<typeof schema>,
): Promise<void> {
  try {
    const result = await db.select({ total: count() }).from(notes);
    const totalNotes = result[0]?.total ?? 0;

    if (totalNotes > 0) {
      return;
    }

    const now = new Date().toISOString();

    await db.insert(notes).values([
      {
        id: SEED_NOTE_WELCOME,
        folderId: SEED_FOLDER_PROJECTS,
        title: "Welcome to iKeen ✨",
        content:
          "iKeen is a fast, local-first notes and thinking space.\n\n" +
          "• Local-First: All notes live directly on your device via SQLite.\n" +
          "• Instant: Real-time queries with live updates.\n" +
          "• Offline-First: Works with zero internet connection.\n\n" +
          "Pin notes to keep them at the top, or archive them when finished.",
        tags: JSON.stringify(["welcome", "guide"]),
        isPinned: true,
        isArchived: false,
        summary:
          "Introduction to iKeen features and local-first SQLite architecture.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_QUICK_TIPS,
        folderId: SEED_FOLDER_PROJECTS,
        title: "Quick Tips & Markdown 🚀",
        content:
          "A few helpful tips to get the most out of iKeen:\n\n" +
          "1. Tagging: Organize notes with tags like #ideas, #meeting, or #project.\n" +
          "2. Pinning: Tap the pin icon on key thoughts for rapid access.\n" +
          "3. Search: Fast substring and full-text search across titles and contents.",
        tags: JSON.stringify(["tips", "markdown"]),
        isPinned: false,
        isArchived: false,
        summary: "Tips for organizing notes, tagging, and searching.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_PROJECT_IDEAS,
        folderId: SEED_FOLDER_PROJECTS,
        title: "App Architecture & Brainstorming 💡",
        content:
          "Key ideas for upcoming features:\n\n" +
          "• Offline sync queue with conflict resolution\n" +
          "• Biometric lock for sensitive thoughts\n" +
          "• Export notes to Markdown or JSON format\n" +
          "• Color-coded tag filters",
        tags: JSON.stringify(["ideas", "roadmap"]),
        isPinned: false,
        isArchived: false,
        summary: "Brainstorming roadmap for future local-first capabilities.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_MARKDOWN_DEMO,
        folderId: SEED_FOLDER_FOOD,
        title: "Markdown Demo 📒",
        content:
          "iKeen supports basic Markdown formatting:\n\n" +
          "# Big Heading\n" +
          "## Medium Heading\n" +
          "**Bold** _Italic_ `Code`\n\n" +
          "- Lists\n" +
          "- [ ] Tasks\n" +
          "- [x] Completed tasks\n\n> Quotes, checkboxes, and monospaced styles are supported.\n\n" +
          "Check the preview above your keyboard!",
        tags: JSON.stringify(["markdown", "demo"]),
        isPinned: false,
        isArchived: false,
        summary: "Sample note demonstrating supported markdown formats.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_TASK_LIST,
        folderId: SEED_FOLDER_FOOD,
        title: "Your First Task List ✅",
        content:
          "You can use task lists for rapid checklists:\n\n" +
          "- [ ] Buy groceries\n" +
          "- [ ] Read a book\n" +
          "- [x] Try creating a new note\n" +
          "- [ ] Pin this note for quick access\n\n" +
          "Tasks can be toggled directly in the note preview, once supported!",
        tags: JSON.stringify(["tasks", "checklist"]),
        isPinned: false,
        isArchived: false,
        summary: "Checklist example using markdown task syntax.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_ARCHIVE_DEMO,
        folderId: SEED_FOLDER_REFERRAL,
        title: "Archiving Notes 🗄️",
        content:
          "You can archive notes to clear your workspace without deleting anything.\n\n" +
          "• Tap the Archive button from the note editor.\n" +
          "• Archived notes are hidden from All/Pinned views by default.\n" +
          '• Find them anytime on the "Archived" tab.',
        tags: JSON.stringify(["archive", "workflow"]),
        isPinned: false,
        isArchived: false,
        summary:
          "How archiving works in iKeen and how to retrieve archived notes.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_TAGGING_DEMO,
        folderId: SEED_FOLDER_REFERRAL,
        title: "Organize with Tags 🏷️",
        content:
          "Tags make finding, filtering, and organizing your thoughts effortless.\n\n" +
          "• Add tags like #work, #learning, or #ideas to any note.\n" +
          "• Filter by tag using the search or tag chips in the UI.\n" +
          "• Each note can have any number of tags—think of them as folders for your brain!",
        tags: JSON.stringify(["tags", "organization"]),
        isPinned: false,
        isArchived: false,
        summary:
          "Introduction to organizing notes with tags for fast retrieval.",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: SEED_NOTE_OFFLINE_DEMO,
        folderId: SEED_FOLDER_SECRET,
        title: "Works 100% Offline 🌐",
        content:
          "Never lose a thought due to spotty Wi-Fi! All your notes are always available—even on flights, subways, or in airplane mode.\n\n" +
          "• Everything is stored locally via fast SQLite\n" +
          "• No signup required, no cloud dependency\n" +
          "• Seamless offline and online experience",
        tags: JSON.stringify(["offline", "local-first"]),
        isPinned: false,
        isArchived: false,
        summary:
          "Details on offline capabilities and privacy via local storage.",
        createdAt: now,
        updatedAt: now,
      },
    ]);
  } catch (error) {
    console.log("[🚨] Failed to seed default notes:", error);
  }
}

// Seed Folders
export async function seedFolders(
  db: ExpoSQLiteDatabase<typeof schema>,
): Promise<void> {
  try {
    const now = new Date().toISOString();

    // 1. Seed Folders if empty
    const folderResult = await db.select({ total: count() }).from(folders);
    const totalFolders = folderResult[0]?.total ?? 0;

    if (totalFolders === 0) {
      await db.insert(folders).values([
        {
          id: SEED_FOLDER_PROJECTS,
          name: "Projects",
          color: "#2563eb", // Blue
          icon: "folder",
          isLocked: false,
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: SEED_FOLDER_FOOD,
          name: "Food recipes",
          color: "#16a34a", // Green
          icon: "folder",
          isLocked: false,
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: SEED_FOLDER_REFERRAL,
          name: "Referral code",
          color: "#9333ea", // Purple
          icon: "folder",
          isLocked: false,
          sortOrder: 2,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: SEED_FOLDER_SECRET,
          name: "Secret files",
          color: "#ef4444", // Red
          icon: "lock",
          isLocked: true,
          pinCode: "1234",
          sortOrder: 3,
          createdAt: now,
          updatedAt: now,
        },
      ]);
    }

    const result = await db.select({ total: count() }).from(notes);
    const totalNotes = result[0]?.total ?? 0;

    if (totalNotes > 0) {
      return;
    }
  } catch (error) {
    console.log("[🚨] Failed to seed default folders:", error);
  }
}
