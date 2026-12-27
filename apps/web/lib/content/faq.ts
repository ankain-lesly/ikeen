export interface FaqItem {
  question: string;
  answer: string;
  featured?: boolean;
}

export interface FaqCategory {
  id: string;
  title: string;
  description: string;
  items: readonly FaqItem[];
}

export const FAQ_CATEGORIES: readonly FaqCategory[] = [
  {
    id: "sync-and-workspace",
    title: "Sync, Offline & Workspace",
    description: "How notes, blocks, and Scratchpad stay in sync across devices.",
    items: [
      {
        question: "How does the Web Workspace sync with Mobile and Desktop?",
        answer:
          "The Web Workspace reads and writes directly to your iKeen account via REST APIs using the exact same block codec as the Mobile and Desktop apps. Any edit you make in the browser appears on your devices on the next sync.",
        featured: true,
      },
      {
        question: "What is the Scratchpad?",
        answer:
          "Scratchpad is a dedicated quick-capture note tagged with 'scratchpad' across all your devices. Use it for fleeting thoughts, links, or daily notes without creating dozens of untitled files.",
        featured: true,
      },
      {
        question: "Does iKeen work offline?",
        answer:
          "Yes. Both the Mobile (Android & iOS) and Desktop apps run on a local-first SQLite database. You can create, edit, and organize notes completely offline, and changes sync automatically once you reconnect.",
      },
      {
        question: "Which platforms are supported?",
        answer:
          "iKeen runs on the Web at /app, natively on Android and iOS, and as a lightweight Windows desktop application.",
        featured: true,
      },
    ],
  },
  {
    id: "ai-and-mcp",
    title: "AI Agent & MCP",
    description: "Connecting external AI clients and using iKeen's built-in assistant.",
    items: [
      {
        question: "Can I connect Claude Desktop, Cursor, or other AI agents?",
        answer:
          "Yes. iKeen exposes a Model Context Protocol (MCP) server authenticated with scoped API keys. You can inspect available tools and connection guides in the MCP Showcase at /mcp.",
        featured: true,
      },
      {
        question: "What can the iKeen AI Agent do?",
        answer:
          "On Mobile, the built-in AI Agent can search and summarize your notes, create folders, schedule reminders, remember preferences across conversations, and run connected external tools.",
      },
      {
        question: "What does Bring Your Own Key (BYOK) mean?",
        answer:
          "With the upcoming BYOK plan, you connect your own OpenAI, Anthropic, or OpenRouter API key directly so you get full AI Agent capabilities without token markups.",
      },
    ],
  },
  {
    id: "privacy-and-sharing",
    title: "Privacy, Security & Sharing",
    description: "How your data is scoped, shared, and controlled.",
    items: [
      {
        question: "Are my notes private?",
        answer:
          "Yes. Your notes are scoped strictly to your authenticated account. We do not sell your data or train external models on your personal workspace. Read our Privacy Policy for full details.",
        featured: true,
      },
      {
        question: "Can I share individual notes publicly?",
        answer:
          "Yes. You can publish any note to a clean public link (/share/[slug]) with view-only or copy-to-account access, optional password protection, and expiration controls, and revoke the link at any time.",
      },
      {
        question: "How do I delete my account and data?",
        answer:
          "You can request full account and data deletion at any time via the Delete Account page at /delete-account or from your mobile profile settings.",
      },
    ],
  },
  {
    id: "pricing",
    title: "Pricing & Plans",
    description: "Free personal workspace today and upcoming AI tiers.",
    items: [
      {
        question: "Is iKeen free to use?",
        answer:
          "Yes. Unlimited notes, structured blocks, folders, Scratchpad, local-first Mobile/Desktop sync, Web Workspace, and public sharing are available on the Free tier.",
      },
      {
        question: "When will BYOK and Pro plans launch?",
        answer:
          "BYOK ($4.99/mo) and Pro ($14.99/mo) are rolling out next. Creating a free account now reserves your workspace for early access when billing launches.",
      },
    ],
  },
];

export const ALL_FAQ_ITEMS: readonly FaqItem[] = FAQ_CATEGORIES.flatMap(
  (category) => category.items,
);

export const FEATURED_FAQ_ITEMS: readonly FaqItem[] = ALL_FAQ_ITEMS.filter(
  (item) => item.featured,
);
