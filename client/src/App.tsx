import { Switch, Route, useLocation } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "@/pages/home";
import Session from "@/pages/session";
import Paywall from "@/pages/paywall";
import CheckoutSuccess from "@/pages/checkout-success";
import AuthPage from "@/pages/auth";
import ManageSubscription from "@/pages/manage-subscription";
import Terms from "@/pages/terms";
import NotFound from "@/pages/not-found";
import { CookieConsent } from "@/components/cookie-consent";
import { AuthProvider, useAuth } from "@/hooks/use-app-auth";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";

// Pick up social_token from URL (set after Replit OIDC callback)
(() => {
  const params = new URLSearchParams(window.location.search);
  const socialToken = params.get("social_token");
  if (socialToken) {
    localStorage.setItem("dnd_auth_token", socialToken);
    // Clean token from URL without a page reload
    params.delete("social_token");
    const newSearch = params.toString();
    const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : "");
    window.history.replaceState({}, "", newUrl);
  }
})();

// Attach auth token to every API request
const origFetch = window.fetch;
window.fetch = async (input, init = {}) => {
  const token = localStorage.getItem("dnd_auth_token");
  if (token && typeof input === "string" && input.startsWith("/api/")) {
    init.headers = { ...((init.headers as Record<string, string>) ?? {}), "x-auth-token": token };
  }
  return origFetch(input, init);
};

// ── App Gate (auth + subscription check) ─────────────────────────────────

function AppGate({ children }: { children: React.ReactNode }) {
  const { user, subscription, isLoading } = useAuth();
  const [, navigate] = useLocation();
  const path = window.location.pathname;

  // Public paths that don't need auth or subscription
  const publicPaths = ["/auth", "/paywall", "/checkout/success", "/terms"];
  if (publicPaths.some((p) => path.startsWith(p))) {
    return <>{children}</>;
  }

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    // Account page doesn't require subscription
    if (path === "/account") return;
    // Check subscription for all other paths
    const hasAccess = subscription &&
      (subscription.status === "active" || subscription.status === "trialing");
    if (!hasAccess) {
      navigate("/paywall");
    }
  }, [user, subscription, isLoading, path]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
      </div>
    );
  }

  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/auth" component={AuthPage} />
      <Route path="/terms" component={Terms} />
      <Route path="/paywall" component={Paywall} />
      <Route path="/checkout/success" component={CheckoutSuccess} />
      <Route path="/account">
        <AppGate>
          <ManageSubscription />
        </AppGate>
      </Route>
      <Route path="/">
        <AppGate>
          <Home />
        </AppGate>
      </Route>
      <Route path="/sessions/:id">
        <AppGate>
          <Session />
        </AppGate>
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <Router />
        </AuthProvider>
        <Toaster />
        <CookieConsent />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
