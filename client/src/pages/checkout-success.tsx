import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle2, Loader2, AlertCircle, Scroll } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function CheckoutSuccess() {
  const [, navigate] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");

    if (!sessionId) {
      setStatus("error");
      setErrorMsg("No session ID found. Please contact support.");
      return;
    }

    (async () => {
      try {
        const res = await fetch("/api/payment/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Payment verification failed");
        }

        const { token } = await res.json();
        localStorage.setItem("dnd_access_token", token);
        setStatus("success");

        // Redirect to home after 2 seconds
        setTimeout(() => navigate("/"), 2000);
      } catch (err: any) {
        setStatus("error");
        setErrorMsg(err.message || "Failed to verify your payment. Please contact support.");
      }
    })();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="border-b border-border py-4 px-6 flex items-center gap-3">
        <div className="p-2 rounded-md bg-primary/15 border border-primary/25">
          <Scroll className="h-5 w-5 text-primary" />
        </div>
        <span className="font-bold text-foreground" style={{ fontFamily: "Playfair Display, serif" }}>
          Session Chronicle
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center px-4">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            {status === "loading" && (
              <>
                <Loader2 className="h-12 w-12 text-primary animate-spin mx-auto mb-4" />
                <h2 className="text-xl font-bold text-foreground mb-2">Verifying your payment...</h2>
                <p className="text-muted-foreground text-sm">Please wait a moment.</p>
              </>
            )}

            {status === "success" && (
              <>
                <div className="inline-flex p-3 rounded-full bg-green-500/15 border border-green-500/25 mb-4">
                  <CheckCircle2 className="h-10 w-10 text-green-400" />
                </div>
                <h2 className="text-2xl font-bold text-foreground mb-2" style={{ fontFamily: "Playfair Display, serif" }}>
                  Welcome, Chronicler!
                </h2>
                <p className="text-muted-foreground text-sm mb-6">
                  Your payment was successful. You now have lifetime access to Session Chronicle.
                  Redirecting you now...
                </p>
                <Button onClick={() => navigate("/")} data-testid="button-start">
                  Start Chronicling
                </Button>
              </>
            )}

            {status === "error" && (
              <>
                <div className="inline-flex p-3 rounded-full bg-destructive/15 border border-destructive/25 mb-4">
                  <AlertCircle className="h-10 w-10 text-destructive" />
                </div>
                <h2 className="text-xl font-bold text-foreground mb-2">Verification Failed</h2>
                <p className="text-sm text-muted-foreground mb-6">{errorMsg}</p>
                <Button variant="outline" onClick={() => navigate("/paywall")} data-testid="button-retry">
                  Back to Paywall
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
