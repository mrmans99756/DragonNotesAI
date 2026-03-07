import { createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type SubscriptionInfo = {
  plan: string;
  status: string;
  currentPeriodEnd?: string;
  trialEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
} | null;

type AuthContextType = {
  user: { id: string; email: string; name: string } | null;
  subscription: SubscriptionInfo;
  isLoading: boolean;
  logout: () => void;
};

export const AuthContext = createContext<AuthContextType>({
  user: null,
  subscription: null,
  isLoading: true,
  logout: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ user: AuthContextType["user"]; subscription: SubscriptionInfo }>({
    queryKey: ["/api/auth/me"],
    retry: false,
    staleTime: 30_000,
  });

  const logout = () => {
    fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("dnd_auth_token");
    qc.clear();
    window.location.href = "/auth";
  };

  return (
    <AuthContext.Provider value={{
      user: data?.user ?? null,
      subscription: data?.subscription ?? null,
      isLoading,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
