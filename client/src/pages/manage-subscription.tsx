import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft, Scroll, CreditCard, Calendar, AlertTriangle,
  CheckCircle2, Loader2, Eye, EyeOff, User, Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

type SubscriptionData = {
  plan: string;
  status: string;
  currentPeriodEnd: string;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  amount: number;
  currency: string;
  subscriptionId: string;
};

type MeData = {
  user: { id: string; email: string; name: string } | null;
  subscription: SubscriptionData | null;
};

function statusBadge(status: string) {
  const map: Record<string, { label: string; className: string }> = {
    active: { label: "Active", className: "bg-green-500/15 text-green-400 border-green-500/20" },
    trialing: { label: "Free Trial", className: "bg-blue-500/15 text-blue-400 border-blue-500/20" },
    past_due: { label: "Past Due", className: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20" },
    canceled: { label: "Cancelled", className: "bg-red-500/15 text-red-400 border-red-500/20" },
    incomplete: { label: "Incomplete", className: "bg-muted text-muted-foreground" },
  };
  const s = map[status] ?? { label: status, className: "bg-muted text-muted-foreground" };
  return <Badge variant="secondary" className={`text-xs ${s.className}`}>{s.label}</Badge>;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100);
}

export default function ManageSubscription() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const { data: meData, isLoading } = useQuery<MeData>({
    queryKey: ["/api/auth/me"],
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/subscriptions/cancel", {
        confirm: confirmText.toUpperCase().trim() === "CANCEL" ? "CANCEL" : confirmText.trim(),
        password,
      });
      return res.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
        setCancelOpen(false);
        toast({ title: "Subscription cancelled", description: "Your subscription has been cancelled." });
        navigate("/paywall");
      } else {
        toast({ title: "Cancellation failed", description: data.error, variant: "destructive" });
      }
    },
    onError: (err: any) => {
      toast({ title: "Error", description: err.message || "Failed to cancel subscription", variant: "destructive" });
    },
  });

  const canSubmitCancel = confirmText.trim().toUpperCase() === "CANCEL" && password.length >= 8;

  const handleCancelStep1 = () => setStep(2);
  const handleCloseCancelDialog = () => {
    setCancelOpen(false);
    setStep(1);
    setConfirmText("");
    setPassword("");
  };
  const handleSubmitCancel = () => {
    if (!canSubmitCancel) return;
    cancelMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    );
  }

  const { user, subscription } = meData ?? { user: null, subscription: null };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="border-b border-border py-4 px-6 flex items-center gap-3">
        <div className="p-2 rounded-md bg-primary/15 border border-primary/25">
          <Scroll className="h-5 w-5 text-primary" />
        </div>
        <span className="font-bold text-foreground" style={{ fontFamily: "Playfair Display, serif" }}>
          Session Chronicle
        </span>
        <div className="ml-auto">
          <Link href="/">
            <Button variant="ghost" size="sm" data-testid="link-back-home">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to app
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex-1 px-4 py-10 max-w-xl mx-auto w-full">
        <h1 className="text-2xl font-bold text-foreground mb-6" style={{ fontFamily: "Playfair Display, serif" }}>
          Account & Subscription
        </h1>

        {/* User info */}
        <Card className="border-border mb-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <User className="h-4 w-4" /> Account
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-1">
            <p className="text-foreground font-medium" data-testid="text-user-name">{user?.name}</p>
            <p className="text-sm text-muted-foreground" data-testid="text-user-email">{user?.email}</p>
          </CardContent>
        </Card>

        {/* Subscription details */}
        <Card className="border-border mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CreditCard className="h-4 w-4" /> Subscription
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {!subscription ? (
              <div className="text-center py-6">
                <p className="text-muted-foreground text-sm mb-4">No active subscription.</p>
                <Link href="/paywall">
                  <Button size="sm" data-testid="button-subscribe">Choose a Plan</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Plan</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground capitalize" data-testid="text-plan">
                      {subscription.plan === "yearly" ? "Yearly" : "Monthly"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      ({formatAmount(subscription.amount, subscription.currency)}
                      {subscription.plan === "yearly" ? "/yr" : "/mo"})
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <span data-testid="text-status">{statusBadge(subscription.status)}</span>
                </div>

                {subscription.status === "trialing" && subscription.trialEnd && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> Trial ends
                    </span>
                    <span className="text-sm text-foreground" data-testid="text-trial-end">
                      {formatDate(subscription.trialEnd)}
                    </span>
                  </div>
                )}

                {subscription.status !== "trialing" && (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {subscription.cancelAtPeriodEnd ? "Access until" : "Next billing"}
                    </span>
                    <span className="text-sm text-foreground" data-testid="text-next-billing">
                      {formatDate(subscription.currentPeriodEnd)}
                    </span>
                  </div>
                )}

                {subscription.cancelAtPeriodEnd && (
                  <div className="rounded-md bg-yellow-500/10 border border-yellow-500/20 px-3 py-2 text-xs text-yellow-400">
                    Your subscription is set to cancel at the end of the billing period.
                  </div>
                )}

                <Separator />

                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => setCancelOpen(true)}
                  disabled={subscription.cancelAtPeriodEnd || subscription.status === "canceled"}
                  data-testid="button-cancel-subscription"
                >
                  Cancel Subscription
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Cancel Confirmation Dialog ────────────────────────────────────── */}
      <Dialog open={cancelOpen} onOpenChange={handleCloseCancelDialog}>
        <DialogContent className="max-w-md">
          {step === 1 ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-full bg-destructive/15">
                    <AlertTriangle className="h-5 w-5 text-destructive" />
                  </div>
                  <DialogTitle>Cancel your subscription?</DialogTitle>
                </div>
                <DialogDescription className="pt-2 space-y-2">
                  <p>
                    You're about to cancel your Session Chronicle subscription.
                    Your access will be revoked <strong className="text-foreground">immediately</strong>.
                  </p>
                  <p className="text-sm">
                    All your session recordings and notes will be lost once the server restarts
                    (in-memory storage). This action <strong className="text-foreground">cannot be undone</strong>.
                  </p>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={handleCloseCancelDialog} data-testid="button-cancel-dismiss">
                  Keep My Subscription
                </Button>
                <Button variant="destructive" onClick={handleCancelStep1} data-testid="button-cancel-continue">
                  Yes, Continue
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Confirm Cancellation</DialogTitle>
                <DialogDescription>
                  To confirm, type <strong className="text-foreground font-mono">CANCEL</strong> below and enter your account password.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cancel-confirm">
                    Type <span className="font-mono font-semibold text-foreground">CANCEL</span> to confirm
                  </Label>
                  <Input
                    id="cancel-confirm"
                    placeholder="CANCEL"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    data-testid="input-cancel-confirm"
                    autoComplete="off"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cancel-password">Account password</Label>
                  <div className="relative">
                    <Input
                      id="cancel-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Your account password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      data-testid="input-cancel-password"
                      autoComplete="current-password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={handleCloseCancelDialog}>
                  Go Back
                </Button>
                <Button
                  variant="destructive"
                  disabled={!canSubmitCancel || cancelMutation.isPending}
                  onClick={handleSubmitCancel}
                  data-testid="button-cancel-submit"
                >
                  {cancelMutation.isPending
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Cancelling...</>
                    : "Permanently Cancel"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
