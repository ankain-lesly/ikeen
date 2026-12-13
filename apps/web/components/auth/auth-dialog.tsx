"use client";

import * as React from "react";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";

import {
  PLAN_INTENT_LABELS,
  useAuthUiStore,
  type AuthModalMode,
  type AuthPlanIntent,
} from "@/lib/stores/auth-ui-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import {
  useForgotPassword,
  useLogin,
  useRegister,
  useResetPassword,
} from "@/lib/api/auth.api";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

function getErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as {
    response?: { data?: { message?: string | string[] } };
    message?: string;
  };
  const msg = axiosErr.response?.data?.message;
  if (Array.isArray(msg)) return msg[0] || fallback;
  return msg || axiosErr.message || fallback;
}

function clearPlanQueryParam() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (url.searchParams.has("plan")) {
    url.searchParams.delete("plan");
    window.history.replaceState({}, "", url.toString());
  }
}

export function AuthDialog() {
  const { isAuthOpen, openAuth, closeAuth, authMode, intentLabel, clearIntent } =
    useAuthUiStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const forgotMutation = useForgotPassword();
  const resetMutation = useResetPassword();

  const [userMode, setUserMode] = React.useState<AuthModalMode | null>(null);
  const mode = userMode ?? authMode;
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [resetCode, setResetCode] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || isAuthenticated) return;
    const rawPlan = new URLSearchParams(window.location.search).get("plan")?.toLowerCase();
    if (rawPlan === "byok" || rawPlan === "pro") {
      const plan: AuthPlanIntent = rawPlan;
      openAuth("register", { plan, label: PLAN_INTENT_LABELS[plan] });
    }
  }, [isAuthenticated, openAuth]);

  function resetForm() {
    setName("");
    setEmail("");
    setPassword("");
    setResetCode("");
    setShowPassword(false);
    setUserMode(null);
  }

  function handleOpenChange(open: boolean) {
    if (!open) {
      closeAuth();
      clearPlanQueryParam();
      resetForm();
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();

    if (mode === "forgot") {
      if (!trimmedEmail) {
        toast.error("Please enter your email address");
        return;
      }
      forgotMutation.mutate(
        { email: trimmedEmail },
        {
          onSuccess: (data) => {
            toast.success(
              data.message || "If an account exists, a 6-digit reset code was sent.",
            );
            setUserMode("reset");
          },
          onError: (err: unknown) => {
            toast.error(getErrorMessage(err, "Failed to send reset code"));
          },
        },
      );
      return;
    }

    if (mode === "reset") {
      if (!trimmedEmail || resetCode.trim().length !== 6) {
        toast.error("Please enter your email and the 6-digit reset code");
        return;
      }
      if (password.length < 8) {
        toast.error("New password must be at least 8 characters long");
        return;
      }
      resetMutation.mutate(
        {
          email: trimmedEmail,
          code: resetCode.trim(),
          newPassword: password,
        },
        {
          onSuccess: (data) => {
            toast.success(data.message || "Password updated. You can now sign in.");
            setPassword("");
            setResetCode("");
            setShowPassword(false);
            setUserMode("login");
          },
          onError: (err: unknown) => {
            toast.error(getErrorMessage(err, "Failed to reset password"));
          },
        },
      );
      return;
    }

    if (!trimmedEmail || !password.trim()) {
      toast.error("Please enter email and password");
      return;
    }

    if (mode === "login") {
      loginMutation.mutate(
        { email: trimmedEmail, password },
        {
          onSuccess: (data) => {
            toast.success(`Welcome back, ${data.user.firstName || data.user.email}!`);
            clearPlanQueryParam();
            closeAuth();
            resetForm();
          },
          onError: (err: unknown) => {
            toast.error(getErrorMessage(err, "Failed to sign in"));
          },
        },
      );
    } else {
      if (!name.trim()) {
        toast.error("Please enter your name");
        return;
      }
      if (password.length < 6) {
        toast.error("Password must be at least 6 characters long");
        return;
      }
      registerMutation.mutate(
        { name: name.trim(), email: trimmedEmail, password },
        {
          onSuccess: () => {
            toast.success("Account created successfully!");
            clearPlanQueryParam();
            closeAuth();
            resetForm();
          },
          onError: (err: unknown) => {
            toast.error(getErrorMessage(err, "Failed to create account"));
          },
        },
      );
    }
  }

  const isLoading =
    loginMutation.isPending ||
    registerMutation.isPending ||
    forgotMutation.isPending ||
    resetMutation.isPending;

  const isRecoveryMode = mode === "forgot" || mode === "reset";

  const titleByMode: Record<AuthModalMode, string> = {
    login: "Sign in to iKeen",
    register: "Create your iKeen account",
    forgot: "Reset your password",
    reset: "Enter reset code",
  };

  const descriptionByMode: Record<AuthModalMode, string> = {
    login: "Access your synced notes, folders, scratchpad, and MCP keys.",
    register: "Start capturing and syncing notes across Web, Mobile, and Desktop.",
    forgot: "Enter your account email and we will send you a 6-digit verification code.",
    reset: "Enter the 6-digit code sent to your email and choose a new password.",
  };

  const submitLabelByMode: Record<AuthModalMode, string> = {
    login: "Sign In",
    register: "Create Account",
    forgot: "Send Reset Code",
    reset: "Update Password",
  };

  return (
    <Sheet open={isAuthOpen} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-6 overflow-y-auto">
        <SheetHeader className="text-left space-y-2 pb-4 border-b border-border/50">
          <div className="flex items-center gap-2 text-primary font-mono text-xs uppercase tracking-wider">
            {isRecoveryMode ? (
              <KeyRound className="size-4" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            <span>{isRecoveryMode ? "Password Recovery" : "Account Access"}</span>
          </div>
          <SheetTitle className="text-xl font-heading tracking-tight">
            {titleByMode[mode]}
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            {descriptionByMode[mode]}
          </SheetDescription>
        </SheetHeader>

        {intentLabel && !isRecoveryMode && (
          <div className="mt-5 flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
            <span className="inline-flex items-center gap-2 font-medium">
              <Sparkles className="size-3.5 shrink-0 text-primary" />
              <span>Early access · {intentLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                clearIntent();
                clearPlanQueryParam();
              }}
              aria-label="Clear selected plan"
              className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {!isRecoveryMode ? (
          <div className="flex rounded-lg border border-border p-1 my-6 bg-muted/20">
            <button
              type="button"
              onClick={() => setUserMode("login")}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === "login"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LogIn className="size-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => setUserMode("register")}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserPlus className="size-3.5" />
              <span>Create Account</span>
            </button>
          </div>
        ) : (
          <div className="my-5">
            <button
              type="button"
              onClick={() => setUserMode("login")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to Sign In</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name" className="text-xs font-medium text-muted-foreground">
                Full Name
              </Label>
              <Input
                id="auth-name"
                type="text"
                autoComplete="name"
                placeholder="Ada Lovelace"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isLoading}
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="auth-email" className="text-xs font-medium text-muted-foreground">
              Email Address
            </Label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              required
            />
          </div>

          {mode === "reset" && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-reset-code" className="text-xs font-medium text-muted-foreground">
                6-Digit Reset Code
              </Label>
              <Input
                id="auth-reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                placeholder="123456"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                disabled={isLoading}
                required
              />
            </div>
          )}

          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-password" className="text-xs font-medium text-muted-foreground">
                  {mode === "reset" ? "New Password" : "Password"}
                </Label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => setUserMode("forgot")}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
          )}

          <Button type="submit" disabled={isLoading} className="w-full mt-4">
            {isLoading ? (
              <span className="flex items-center gap-2">
                <Spinner />
                <span>Processing...</span>
              </span>
            ) : (
              submitLabelByMode[mode]
            )}
          </Button>

          {mode === "forgot" && (
            <p className="text-center text-xs text-muted-foreground pt-1">
              Already have a code?{" "}
              <button
                type="button"
                onClick={() => setUserMode("reset")}
                className="font-medium text-primary hover:underline cursor-pointer"
              >
                Enter reset code
              </button>
            </p>
          )}
        </form>
      </SheetContent>
    </Sheet>
  );
}
