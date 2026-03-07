import { Switch, Route, useLocation } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Home from "@/pages/home";
import Session from "@/pages/session";
import Paywall from "@/pages/paywall";
import CheckoutSuccess from "@/pages/checkout-success";
import NotFound from "@/pages/not-found";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

// Attach access token to every API request
const origFetch = window.fetch;
window.fetch = async (input, init = {}) => {
  const token = localStorage.getItem("dnd_access_token");
  if (token && typeof input === "string" && input.startsWith("/api/")) {
    init.headers = { ...((init.headers as Record<string, string>) ?? {}), "x-access-token": token };
  }
  return origFetch(input, init);
};

function PaymentGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"checking" | "paid" | "unpaid">("checking");
  const [, navigate] = useLocation();
  const path = window.location.pathname;

  // Don't gate these paths
  const publicPaths = ["/paywall", "/checkout/success"];
  if (publicPaths.some((p) => path.startsWith(p))) {
    return <>{children}</>;
  }

  useEffect(() => {
    const token = localStorage.getItem("dnd_access_token");
    if (!token) {
      setStatus("unpaid");
      navigate("/paywall");
      return;
    }

    fetch(`/api/payment/validate?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.valid) {
          setStatus("paid");
        } else {
          localStorage.removeItem("dnd_access_token");
          setStatus("unpaid");
          navigate("/paywall");
        }
      })
      .catch(() => {
        // If validation fails, allow access (network error shouldn't block user)
        setStatus("paid");
      });
  }, []);

  if (status === "checking") {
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
      <Route path="/paywall" component={Paywall} />
      <Route path="/checkout/success" component={CheckoutSuccess} />
      <Route path="/">
        <PaymentGate>
          <Home />
        </PaymentGate>
      </Route>
      <Route path="/sessions/:id">
        <PaymentGate>
          <Session />
        </PaymentGate>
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
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
