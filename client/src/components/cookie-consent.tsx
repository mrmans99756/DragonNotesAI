import { useState, useEffect } from "react";
import { Link } from "wouter";
import { Cookie, X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "dnd_cookie_consent";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      const timer = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, "accepted");
    setVisible(false);
  };

  const decline = () => {
    localStorage.setItem(STORAGE_KEY, "declined");
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 p-4 animate-in slide-in-from-bottom-4 duration-500"
      role="dialog"
      aria-label="Cookie consent"
      data-testid="cookie-consent-banner"
    >
      <div className="max-w-4xl mx-auto bg-card border border-border rounded-lg shadow-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <Cookie className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-foreground">This site uses cookies</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              We use cookies to keep you signed in and improve your experience. By continuing, you agree to our{" "}
              <Link href="/terms" className="underline text-primary hover:text-primary/80">
                Terms of Service
              </Link>
              {" "}and use of cookies.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={decline}
            className="flex-1 sm:flex-none"
            data-testid="button-cookie-decline"
          >
            <X className="h-3.5 w-3.5 mr-1.5" />
            Decline
          </Button>
          <Button
            size="sm"
            onClick={accept}
            className="flex-1 sm:flex-none"
            data-testid="button-cookie-accept"
          >
            <Check className="h-3.5 w-3.5 mr-1.5" />
            Accept All
          </Button>
        </div>
      </div>
    </div>
  );
}
