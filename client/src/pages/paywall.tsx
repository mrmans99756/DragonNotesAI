import { useState } from "react";
import { useLocation } from "wouter";
import { Scroll, Sparkles, Shield, Download, Mic, BookOpen, Loader2, Calendar, Star, AlertCircle, Files, ArrowLeft, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: Mic, title: "AI Transcription", desc: "Upload any recording up to 2GB — audio or video" },
  { icon: Files, title: "Multi-Recording Upload", desc: "Upload up to 3 recordings per session" },
  { icon: BookOpen, title: "D&D Session Notes", desc: "Structured notes: events, NPCs, loot, lore & more" },
  { icon: Sparkles, title: "GPT-5.4 & Claude Opus", desc: "Access the most powerful AI models for notes" },
  { icon: Download, title: "Export Anywhere", desc: "Download as TXT, PDF, or editable DOCX" },
];

type Plan = "monthly" | "yearly";

export default function Paywall() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  const hitLimit = new URLSearchParams(window.location.search).get("reason") === "limit";
  const [loading, setLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<Plan>("monthly");
  const [showExitDialog, setShowExitDialog] = useState(false);

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: selectedPlan }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to start checkout");
      }
      const { url } = await res.json();
      window.location.href = url;
    } catch (err: any) {
      toast({
        title: "Checkout failed",
        description: err.message,
        variant: "destructive",
      });
      setLoading(false);
    }
  };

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
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowExitDialog(true)}
            data-testid="button-home"
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back
          </Button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl">

          {/* Limit hit alert */}
          {hitLimit && (
            <div
              data-testid="banner-limit-hit"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-5 py-4 mb-6 flex items-start gap-3"
            >
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-destructive mb-0.5">Free plan limit reached</p>
                <p className="text-sm text-muted-foreground">
                  Your free account has a 50MB file size limit, 2-hour duration limit, and allows one upload
                  every 48 hours. Upgrade to unlock unlimited uploads up to 2GB with no cooldown, plus upload
                  up to 3 recordings at once.
                </p>
              </div>
            </div>
          )}

          {/* Hero */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-foreground mb-3" style={{ fontFamily: "Playfair Display, serif" }}>
              {hitLimit ? "Upgrade to Continue" : "Unlock Session Chronicle"}
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Turn your D&D recordings into beautiful, structured session notes —<br />
              transcribed and written by AI.
            </p>
          </div>

          {/* Plan selector */}
          <div className="grid grid-cols-2 gap-3 mb-5">

            {/* Monthly */}
            <button
              data-testid="plan-monthly"
              onClick={() => setSelectedPlan("monthly")}
              className={cn(
                "relative rounded-lg border-2 p-4 text-left transition-all",
                selectedPlan === "monthly"
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-primary/40"
              )}
            >
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Monthly</span>
              </div>
              <div className="flex items-end gap-1">
                <span className="text-2xl font-bold text-foreground">$20</span>
                <span className="text-muted-foreground text-sm mb-0.5">/ mo</span>
              </div>
              <div className="mt-2">
                <Badge variant="secondary" className="text-xs bg-green-500/15 text-green-400 border-green-500/20">
                  14-day free trial
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">No charge for 14 days</p>
            </button>

            {/* Yearly */}
            <button
              data-testid="plan-yearly"
              onClick={() => setSelectedPlan("yearly")}
              className={cn(
                "relative rounded-lg border-2 p-4 text-left transition-all",
                selectedPlan === "yearly"
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-primary/40"
              )}
            >
              <div className="absolute -top-2.5 right-3">
                <Badge className="text-xs bg-primary text-primary-foreground px-2">
                  <Star className="h-2.5 w-2.5 mr-1" />
                  Best Value
                </Badge>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <Scroll className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Yearly</span>
              </div>
              <div className="flex items-end gap-1">
                <span className="text-2xl font-bold text-foreground">$180</span>
                <span className="text-muted-foreground text-sm mb-0.5">/ yr</span>
              </div>
              <div className="mt-2">
                <Badge variant="secondary" className="text-xs bg-primary/15 text-primary border-primary/20">
                  save $60 a year
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">Billed annually</p>
            </button>
          </div>

          {/* Details card */}
          <Card className="border-border mb-5">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-foreground">
                  {selectedPlan === "monthly" ? "Monthly plan" : "Yearly plan"}
                </span>
                <span className="text-sm text-muted-foreground">
                  {selectedPlan === "monthly"
                    ? "Free for 14 days, then $20/month"
                    : "$180/year"}
                </span>
              </div>
              <Separator className="mb-4" />
              <div className="space-y-3">
                {FEATURES.map(({ icon: Icon, title, desc }) => (
                  <div key={title} className="flex items-start gap-3">
                    <div className="mt-0.5 p-1.5 rounded-md bg-primary/10 shrink-0">
                      <Icon className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <div>
                      <div className="text-sm font-medium text-foreground">{title}</div>
                      <div className="text-xs text-muted-foreground">{desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Button
            className="w-full"
            size="lg"
            onClick={handleSubscribe}
            disabled={loading}
            data-testid="button-subscribe"
          >
            {loading ? (
              <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Redirecting to checkout...</>
            ) : selectedPlan === "monthly" ? (
              <><Sparkles className="h-4 w-4 mr-2" />Start Free Trial — then $20/month</>
            ) : (
              <><Sparkles className="h-4 w-4 mr-2" />Subscribe — $180/year</>
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground mt-3 flex items-center justify-center gap-1">
            <Shield className="h-3 w-3" />
            Secure payment via Stripe · Cancel anytime
          </p>

          <p className="text-center text-xs text-muted-foreground mt-4">
            Supports mp4, mov, mkv, wmv, webm, mp3, wav, flac, aac, m4a, ogg, aiff, alac, wma · Up to 2GB
          </p>
        </div>
      </div>

      {/* Exit-intent confirmation dialog */}
      {showExitDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          data-testid="dialog-exit"
          onClick={(e) => { if (e.target === e.currentTarget) setShowExitDialog(false); }}
        >
          <div className="bg-card border border-border rounded-lg shadow-xl w-full max-w-sm mx-4 p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Scroll className="h-5 w-5 text-primary shrink-0" />
              <h3 className="font-semibold text-foreground text-lg">Before you go...</h3>
            </div>

            <div>
              <p className="text-sm text-muted-foreground mb-3">You'll be missing out on:</p>
              <ul className="space-y-2">
                {[
                  "GPT-5.4 — OpenAI's most powerful model",
                  "Claude Opus 4.6 — Most powerful Claude",
                  "Upload up to 2GB with no cooldown",
                  "Upload up to 3 recordings at once",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-foreground">
                    <Lock className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <Button
              className="w-full"
              onClick={() => setShowExitDialog(false)}
              data-testid="button-stay-upgrade"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              Stay & Upgrade
            </Button>

            <button
              className="w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => navigate("/")}
              data-testid="button-confirm-back"
            >
              Go back anyway
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
