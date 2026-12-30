"use client";

import * as React from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import type {
  AppReleaseEntry,
  AppReleasePlatformConfig,
  AppStorePlatform,
} from "@repo/types";

import {
  useAdminAppReleases,
  useUpdateAppReleaseConfig,
} from "@/lib/api/releases.api";
import { useAuthHydration, useAuthStore } from "@/lib/stores/auth-store";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";

const NONE_VALUE = "__none__";

const PLATFORM_META: Record<
  AppStorePlatform,
  { label: string; storeLabel: string }
> = {
  android: { label: "Android", storeLabel: "Google Play Store" },
  ios: { label: "iOS", storeLabel: "Apple App Store" },
};

function PlatformReleaseCard({
  platform,
  config,
  releases,
}: {
  platform: AppStorePlatform;
  config: AppReleasePlatformConfig;
  releases: readonly AppReleaseEntry[];
}) {
  const meta = PLATFORM_META[platform];
  const updateMutation = useUpdateAppReleaseConfig();

  const [activeVersion, setActiveVersion] = React.useState<string | null>(
    config.activeVersion,
  );
  const [minRequiredVersion, setMinRequiredVersion] = React.useState<
    string | null
  >(config.minRequiredVersion);
  const [mandatory, setMandatory] = React.useState<boolean>(config.mandatory);

  React.useEffect(() => {
    setActiveVersion(config.activeVersion);
    setMinRequiredVersion(config.minRequiredVersion);
    setMandatory(config.mandatory);
  }, [config.activeVersion, config.minRequiredVersion, config.mandatory]);

  const isDirty =
    activeVersion !== config.activeVersion ||
    minRequiredVersion !== config.minRequiredVersion ||
    mandatory !== config.mandatory;

  const selectedRelease = React.useMemo(
    () =>
      activeVersion
        ? releases.find((r) => r.version === activeVersion) ?? null
        : null,
    [activeVersion, releases],
  );

  const handleSave = async () => {
    try {
      await updateMutation.mutateAsync({
        platform,
        payload: { activeVersion, minRequiredVersion, mandatory },
      });
      toast.success(`${meta.label} release config updated`);
    } catch {
      toast.error(`Failed to update ${meta.label} config`);
    }
  };

  return (
    <Card className="border-border/70">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
            <Smartphone className="h-4 w-4 text-foreground" />
          </div>
          <div>
            <CardTitle className="text-base">{meta.label}</CardTitle>
            <p className="text-xs text-muted-foreground">{meta.storeLabel}</p>
          </div>
        </div>
        <Badge variant={config.activeVersion ? "default" : "secondary"}>
          {config.activeVersion ? `v${config.activeVersion}` : "Disabled"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Active Release Version
          </label>
          <Select
            value={activeVersion ?? NONE_VALUE}
            onValueChange={(v) =>
              setActiveVersion(v === NONE_VALUE ? null : v)
            }>
            <SelectTrigger>
              <SelectValue placeholder="Disabled (No updates)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>
                None — Disabled (No updates)
              </SelectItem>
              {releases.map((r) => (
                <SelectItem key={r.version} value={r.version}>
                  v{r.version} (Build {r.build}) — {r.releasedAt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Minimum Required Version
          </label>
          <Select
            value={minRequiredVersion ?? NONE_VALUE}
            onValueChange={(v) =>
              setMinRequiredVersion(v === NONE_VALUE ? null : v)
            }>
            <SelectTrigger>
              <SelectValue placeholder="None (Optional)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_VALUE}>None (Optional)</SelectItem>
              {releases.map((r) => (
                <SelectItem key={r.version} value={r.version}>
                  v{r.version} (Build {r.build})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Clients older than this version receive a mandatory update prompt.
          </p>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5">
          <div>
            <p className="text-sm font-medium">Force Mandatory Update</p>
            <p className="text-xs text-muted-foreground">
              Require all users on older builds to update immediately.
            </p>
          </div>
          <Switch checked={mandatory} onCheckedChange={setMandatory} />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <a
            href={config.storeUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 truncate hover:text-foreground">
            <span className="truncate">{config.storeUrl}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </div>

        {selectedRelease && (
          <div className="rounded-lg bg-muted/40 p-3 space-y-1.5">
            <p className="text-xs font-semibold text-foreground">
              {selectedRelease.title}
            </p>
            <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {selectedRelease.notes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-muted-foreground">
            {config.updatedAt
              ? `Updated ${new Date(config.updatedAt).toLocaleString()}`
              : "Not yet configured"}
          </span>
          <Button
            size="sm"
            disabled={!isDirty || updateMutation.isPending}
            onClick={handleSave}>
            {updateMutation.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminAppReleasesPage() {
  const hydrated = useAuthHydration();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.type === "admin";

  const { data, isLoading, isFetching, refetch } = useAdminAppReleases(
    hydrated && isAdmin,
  );

  if (!hydrated) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <ShieldAlert className="h-10 w-10 text-muted-foreground mb-3" />
        <h2 className="text-lg font-semibold">Admin Access Required</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Only administrators can manage active mobile app releases.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            App Releases
          </h1>
          <p className="text-sm text-muted-foreground">
            Promote versions from the release registry to Android and iOS
            clients independently once store review completes.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}>
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <PlatformReleaseCard
              platform="android"
              config={data.configs.android}
              releases={data.releases}
            />
            <PlatformReleaseCard
              platform="ios"
              config={data.configs.ios}
              releases={data.releases}
            />
          </div>

          <Card className="border-border/70">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Available Registry Releases ({data.releases.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border/60">
              {data.releases.map((rel) => {
                const isAndroidLive =
                  data.configs.android.activeVersion === rel.version;
                const isIosLive =
                  data.configs.ios.activeVersion === rel.version;
                return (
                  <div key={rel.version} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold">
                          v{rel.version}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Build {rel.build} · {rel.releasedAt}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isAndroidLive && (
                          <Badge variant="default" className="gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            Android Live
                          </Badge>
                        )}
                        {isIosLive && (
                          <Badge variant="default" className="gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            iOS Live
                          </Badge>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {rel.title}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
