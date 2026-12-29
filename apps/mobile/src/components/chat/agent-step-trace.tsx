import React, { memo, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, Linking } from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  Bell,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Image as ImageIcon,
  Search,
  Wrench,
  type LucideIcon,
} from "lucide-react-native";
import { useTheme } from "@/hooks/use-theme";
import type {
  AgentStepItem,
  StepIconKey,
  StepSourceLink,
  StepTarget,
} from "./agent-message-parser";

const STEP_ICONS: Record<StepIconKey, LucideIcon> = {
  search: Search,
  globe: Globe,
  file: FileText,
  folder: Folder,
  bell: Bell,
  brain: Brain,
  image: ImageIcon,
  wrench: Wrench,
};

interface AgentStepTraceProps {
  steps: AgentStepItem[];
  summary: string;
  isStreaming: boolean;
}

const StepRow = memo(function StepRow({
  step,
  onOpenTarget,
}: {
  step: AgentStepItem;
  onOpenTarget: (target: StepTarget) => void;
}) {
  const colors = useTheme();
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const Icon = STEP_ICONS[step.icon];
  const sources = step.sources ?? [];
  const hasSources = sources.length > 0 && !step.isRunning;

  return (
    <View>
      <Pressable
        disabled={!hasSources}
        onPress={() => hasSources && setSourcesOpen((v) => !v)}
        className="flex-row items-center gap-2 py-0.5 active:opacity-70">
        <View className="w-4 items-center justify-center">
          {step.isRunning ? (
            <ActivityIndicator size={11} color={colors.textSecondary} />
          ) : (
            <Icon size={12} color={colors.textSecondary} />
          )}
        </View>
        <Text
          className="text-[13px] text-text-secondary flex-1 min-w-0"
          numberOfLines={1}>
          {step.label}
          {step.target && (
            <>
              {" "}
              <Text
                onPress={() => onOpenTarget(step.target!)}
                className="text-primary font-medium">
                {step.target.label}
              </Text>
            </>
          )}
        </Text>
        {hasSources &&
          (sourcesOpen ? (
            <ChevronUp size={13} color={colors.textSecondary} />
          ) : (
            <ChevronDown size={13} color={colors.textSecondary} />
          ))}
      </Pressable>

      {sourcesOpen && hasSources && (
        <View className="ml-2 pl-3.5 mt-1 mb-1 border-l border-border/40 gap-1.5">
          {sources.map((src: StepSourceLink) => (
            <Pressable
              key={src.key}
              onPress={() => {
                if (src.noteId) {
                  onOpenTarget({ kind: "note", id: src.noteId, label: src.title });
                } else if (src.url) {
                  onOpenTarget({ kind: "url", url: src.url, label: src.title });
                }
              }}
              className="flex-row items-center gap-1.5 py-0.5 active:opacity-60">
              <Text
                className="text-xs text-primary flex-1 min-w-0"
                numberOfLines={1}>
                {src.title}
              </Text>
              {src.subtitle ? (
                <Text className="text-[11px] text-text-secondary">
                  {src.subtitle}
                </Text>
              ) : null}
              {src.url ? (
                <ExternalLink size={11} color={colors.textSecondary} />
              ) : (
                <ChevronRight size={12} color={colors.textSecondary} />
              )}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
});

export const AgentStepTrace = memo(function AgentStepTrace({
  steps,
  summary,
  isStreaming,
}: AgentStepTraceProps) {
  const colors = useTheme();
  const router = useRouter();
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const [wasStreaming, setWasStreaming] = useState(isStreaming);

  if (wasStreaming !== isStreaming) {
    setWasStreaming(isStreaming);
    if (!isStreaming) {
      setUserExpanded(null);
    }
  }

  const isExpanded = userExpanded ?? isStreaming;
  const allDone = !isStreaming && steps.every((s) => !s.isRunning);

  const openTarget = (target: StepTarget) => {
    Haptics.selectionAsync();
    switch (target.kind) {
      case "note":
        router.push({ pathname: "/notes/[id]", params: { id: target.id } });
        return;
      case "folder":
        router.push({ pathname: "/folders/[id]", params: { id: target.id } });
        return;
      case "reminder":
        router.push("/reminders");
        return;
      case "url":
        if (target.url.startsWith("https://") || target.url.startsWith("http://")) {
          void Linking.openURL(target.url);
        }
        return;
    }
  };

  if (steps.length === 0) return null;

  return (
    <View className="mb-2">
      <Pressable
        onPress={() => setUserExpanded(!isExpanded)}
        hitSlop={6}
        className="flex-row items-center gap-1.5 py-0.5 self-start active:opacity-60">
        {isStreaming && (
          <ActivityIndicator size={11} color={colors.textSecondary} />
        )}
        <Text
          className="text-[13px] font-medium text-text-secondary"
          numberOfLines={1}>
          {summary}
        </Text>
        {isExpanded ? (
          <ChevronUp size={14} color={colors.textSecondary} />
        ) : (
          <ChevronDown size={14} color={colors.textSecondary} />
        )}
      </Pressable>

      {isExpanded && (
        <View className="ml-1.5 pl-3.5 mt-1.5 border-l border-border/50 gap-1.5">
          {steps.map((step) => (
            <StepRow key={step.id} step={step} onOpenTarget={openTarget} />
          ))}
          {allDone && (
            <View className="flex-row items-center gap-2 py-0.5">
              <View className="w-4 items-center justify-center">
                <CheckCircle2 size={12} color={colors.textSecondary} />
              </View>
              <Text className="text-[13px] text-text-secondary">Complete</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
});
