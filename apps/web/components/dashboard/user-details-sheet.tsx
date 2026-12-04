"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Bell,
  Brain,
  CheckCircle2,
  Copy,
  FileText,
  Folder,
  KeyRound,
  MessageSquare,
  Share2,
  Shield,
  Smartphone,
  ExternalLink,
} from "lucide-react";

import {
  fetchUserDetailApi,
  type UserStatus,
  type UserSummary,
} from "@/lib/api/users.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface UserDetailsSheetProps {
  user: UserSummary | null;
  onClose: () => void;
}

const STATUS_BADGE_VARIANT: Record<
  UserStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  active: "default",
  inactive: "secondary",
  pending: "secondary",
  achieved: "outline",
  deleted: "destructive",
};

function formatDateTime(dateString: string | null): string {
  if (!dateString) return "Never";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelative(dateString: string | null): string {
  if (!dateString) return "Never";
  const date = new Date(dateString);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return formatDateTime(dateString);
}

function getInitials(firstName: string, lastName: string, username: string): string {
  const letters = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.trim();
  return (letters || username.slice(0, 2)).toUpperCase();
}

export function UserDetailsSheet({ user, onClose }: UserDetailsSheetProps) {
  const open = Boolean(user);

  const { data: detail, isLoading } = useQuery({
    queryKey: ["admin-user-detail", user?.id],
    queryFn: () => fetchUserDetailApi(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  const displayUser = detail ?? user;

  const handleCopyId = () => {
    if (!displayUser) return;
    navigator.clipboard.writeText(displayUser.id);
    toast.success("User ID copied");
  };

  const countCards = displayUser
    ? [
        { label: "Notes", value: displayUser.counts.notes, icon: FileText },
        { label: "Folders", value: displayUser.counts.folders, icon: Folder },
        { label: "Reminders", value: displayUser.counts.reminders, icon: Bell },
        {
          label: "AI Chats",
          value: displayUser.counts.chatConversations,
          icon: MessageSquare,
        },
        { label: "Shares", value: displayUser.counts.noteShares, icon: Share2 },
        { label: "API Keys", value: displayUser.counts.apiKeys, icon: KeyRound },
        {
          label: "Devices",
          value: displayUser.counts.pushTokens,
          icon: Smartphone,
        },
        ...(detail
          ? [
              {
                label: "Memories",
                value: detail.chatMemoriesCount,
                icon: Brain,
              },
            ]
          : []),
      ]
    : [];

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto p-6">
        {displayUser && (
          <div className="space-y-6">
            {/* Header */}
            <SheetHeader className="p-0 space-y-3 text-left">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-full bg-primary/10 text-primary font-semibold text-sm flex items-center justify-center shrink-0">
                  {getInitials(
                    displayUser.firstName,
                    displayUser.lastName,
                    displayUser.username,
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="text-lg font-semibold truncate">
                    {displayUser.firstName} {displayUser.lastName}
                  </SheetTitle>
                  <SheetDescription className="truncate">
                    @{displayUser.username} · {displayUser.email}
                  </SheetDescription>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={STATUS_BADGE_VARIANT[displayUser.status]}>
                  {displayUser.status}
                </Badge>
                <Badge
                  variant={
                    displayUser.type === "admin" ? "default" : "secondary"
                  }
                  className="gap-1"
                >
                  {displayUser.type === "admin" && (
                    <Shield className="h-3 w-3" />
                  )}
                  {displayUser.type}
                </Badge>
                {displayUser.isEmailVerified && (
                  <Badge variant="outline" className="gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    Verified
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyId}
                  className="h-6 px-2 text-xs text-muted-foreground font-mono ml-auto"
                >
                  {displayUser.id.slice(0, 8)}...
                  <Copy className="h-3 w-3 ml-1" />
                </Button>
              </div>
            </SheetHeader>

            <Separator />

            {/* Account Timestamps */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Joined</p>
                <p className="font-medium mt-0.5">
                  {formatDateTime(displayUser.createdAt)}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Last Active</p>
                <p className="font-medium mt-0.5">
                  {formatRelative(displayUser.lastLogin)}
                </p>
              </div>
            </div>

            {/* Workspace Stats */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace Footprint
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {countCards.map(({ label, value, icon: Icon }) => (
                  <div
                    key={label}
                    className="rounded-lg border border-border/60 bg-card p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="text-xs">{label}</span>
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <p className="text-lg font-semibold tabular-nums">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            {/* Recent Activity */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Activity
                  {detail ? ` (${detail.auditLogsCount} total)` : ""}
                </h3>
                <Link
                  href="/dashboard/audit"
                  onClick={onClose}
                  className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                >
                  Audit logs
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-12 w-full rounded-lg" />
                  ))}
                </div>
              ) : detail && detail.recentActivity.length > 0 ? (
                <div className="space-y-2">
                  {detail.recentActivity.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-medium truncate">
                          {item.action}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {formatRelative(item.createdAt)}
                        </span>
                      </div>
                      {item.details && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {item.details}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground py-4 text-center rounded-lg border border-dashed border-border">
                  No recent activity recorded for this user.
                </p>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
