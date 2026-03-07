import { useState } from "react";
import { Scroll, Sparkles, Shield, Download, Mic, BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";

const FEATURES = [
  { icon: Mic, title: "AI Transcription", desc: "Upload any recording up to 2GB — audio or video" },
  { icon: BookOpen, title: "D&D Session Notes", desc: "Structured notes: events, NPCs, loot, lore & more" },
  { icon: Sparkles, title: "GPT-4 or Claude", desc: "Choose your AI model for note generation" },
  { icon: Download, title: "Export Anywhere", desc: "Download as TXT, PDF, or editable DOCX" },
];

export default function Paywall() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const handlePurchase = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST" });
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
      </div>

      {/* Main content */}
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg">

          {/* Hero */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium mb-5">
              <Shield className="h-3.5 w-3.5" />
              Monthly subscription
            </div>
            <h1 className="text-4xl font-bold text-foreground mb-3" style={{ fontFamily: "Playfair Display, serif" }}>
              Unlock Session Chronicle
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Turn your D&D recordings into beautiful, structured session notes —<br />
              transcribed and written by AI.
            </p>
          </div>

          {/* Pricing card */}
          <Card className="border-primary/20 mb-6">
            <CardContent className="p-6">
              {/* Price */}
              <div className="flex items-end gap-2 mb-1">
                <span className="text-5xl font-bold text-foreground">$15</span>
                <span className="text-muted-foreground mb-1.5 text-lg">/ month</span>
              </div>
              <p className="text-sm text-muted-foreground mb-6">
                Billed monthly. Cancel anytime from your Stripe billing portal.
              </p>

              <Separator className="mb-6" />

              {/* Features */}
              <div className="space-y-3.5 mb-6">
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

              <Button
                className="w-full"
                size="lg"
                onClick={handlePurchase}
                disabled={loading}
                data-testid="button-purchase"
              >
                {loading ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Redirecting to checkout...</>
                ) : (
                  <><Sparkles className="h-4 w-4 mr-2" />Subscribe — $15/month</>
                )}
              </Button>

              <p className="text-center text-xs text-muted-foreground mt-3 flex items-center justify-center gap-1">
                <Shield className="h-3 w-3" />
                Secure payment via Stripe
              </p>
            </CardContent>
          </Card>

          {/* Supported formats note */}
          <p className="text-center text-xs text-muted-foreground">
            Supports mp4, mov, mkv, wmv, mp3, wav, flac, aac, m4a, ogg, aiff, alac, wma · Up to 2GB
          </p>
        </div>
      </div>
    </div>
  );
}
