import Image from "next/image";
import Link from "next/link";
import { Mail } from "lucide-react";

interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

const FOOTER_LINK_COLUMNS: readonly {
  heading: string;
  links: readonly FooterLink[];
}[] = [
  {
    heading: "Product",
    links: [
      { label: "Web Workspace", href: "/app" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Pricing", href: "/#pricing" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    heading: "Platforms",
    links: [
      { label: "Download Apps", href: "/download" },
      { label: "Android & iOS", href: "/download#mobile" },
      { label: "Desktop", href: "/download#desktop" },
      { label: "MCP Showcase", href: "/mcp" },
    ],
  },
  {
    heading: "Resources & Legal",
    links: [
      {
        label: "Releases & Changelog",
        href: "https://github.com/ankain-lesly/ikeen/releases",
        external: true,
      },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Delete Account", href: "/delete-account" },
    ],
  },
];

export function PublicFooter() {
  return (
    <footer className="mt-auto w-full px-6 pb-12 sm:px-10">
      <div className="mx-auto w-full max-w-[1120px] border-t border-border pt-12">
        <div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand + brief description + icon-only socials */}
          <div className="space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-heading text-lg font-bold tracking-tight text-foreground"
            >
              <Image
                src="/icon.png"
                alt="iKeen"
                width={30}
                height={30}
                className="size-7.5 rounded-lg"
              />
              <span>iKeen</span>
            </Link>

            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Local-first notes, structured blocks, Scratchpad, and AI agents
              synced across Web, Mobile, and Desktop.
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <a
                href="https://github.com/ankain-lesly/ikeen"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="iKeen on GitHub"
                className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <svg
                  className="size-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.085 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.762-1.604-2.665-.305-5.467-1.332-5.467-5.93 0-1.31.468-2.38 1.236-3.22-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.3 1.23a11.52 11.52 0 0 1 3.003-.404c1.02.005 2.047.138 3.006.404 2.29-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.91 1.235 3.22 0 4.61-2.807 5.624-5.48 5.92.43.372.823 1.102.823 2.222 0 1.606-.014 2.898-.014 3.293 0 .322.216.694.825.576C20.565 21.795 24 17.298 24 12c0-6.63-5.373-12-12-12Z" />
                </svg>
              </a>

              <a
                href="https://www.linkedin.com/in/leslychuo"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <svg
                  className="size-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
              </a>

              <a
                href="mailto:lesly@letech-cg.com"
                aria-label="Email support"
                className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <Mail className="size-4" />
              </a>
            </div>
          </div>

          {/* Columns 2, 3, 4 */}
          {FOOTER_LINK_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-3.5">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                {col.heading}
              </h3>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.href}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-foreground/90 transition-colors hover:text-primary"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm font-medium text-foreground/90 transition-colors hover:text-primary"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <span>© {new Date().getFullYear()} iKeen · Built by TechForge</span>
          <span>Write everything. Keep it yours.</span>
        </div>
      </div>
    </footer>
  );
}
