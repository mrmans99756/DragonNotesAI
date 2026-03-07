import { useState, useCallback } from "react";
import { useLocation, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Scroll, Mail, Eye, EyeOff, Loader2, Shield, RefreshCw, ExternalLink } from "lucide-react";
import { SiGoogle, SiDiscord, SiFacebook, SiApple } from "react-icons/si";

function SiMicrosoft({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 21 21" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M0 0h10v10H0z" fill="#f25022" />
      <path d="M11 0h10v10H11z" fill="#7fba00" />
      <path d="M0 11h10v10H0z" fill="#00a4ef" />
      <path d="M11 11h10v10H11z" fill="#ffb900" />
    </svg>
  );
}
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";

// ── CAPTCHA helper ─────────────────────────────────────────────────────────

type Captcha = { question: string; answer: number };

const OPS = [
  { sym: "+", fn: (a: number, b: number) => a + b },
  { sym: "−", fn: (a: number, b: number) => a - b },
  { sym: "×", fn: (a: number, b: number) => a * b },
];

function generateCaptcha(): Captcha {
  const op = OPS[Math.floor(Math.random() * OPS.length)];
  const a = Math.floor(Math.random() * 9) + 1;
  const b = op.sym === "−"
    ? Math.floor(Math.random() * a) + 1
    : Math.floor(Math.random() * 9) + 1;
  return { question: `${a} ${op.sym} ${b}`, answer: op.fn(a, b) };
}

// ── Schemas ───────────────────────────────────────────────────────────────

const signUpSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string(),
  agreedToTerms: z.boolean().refine((v) => v === true, {
    message: "You must agree to the Terms of Service to continue",
  }),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

const signInSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

const OAUTH_PROVIDERS = [
  { id: "google", label: "Google", Icon: SiGoogle, available: true },
  { id: "discord", label: "Discord", Icon: SiDiscord, available: false },
  { id: "facebook", label: "Facebook", Icon: SiFacebook, available: false },
  { id: "microsoft", label: "Microsoft", Icon: SiMicrosoft, available: false },
  { id: "apple", label: "Apple", Icon: SiApple, available: true },
];

export default function Auth() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState<Captcha>(() => generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState("");
  const [captchaError, setCaptchaError] = useState("");

  const refreshCaptcha = useCallback(() => {
    setCaptcha(generateCaptcha());
    setCaptchaInput("");
    setCaptchaError("");
  }, []);

  const signUpForm = useForm<z.infer<typeof signUpSchema>>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "", agreedToTerms: false },
  });

  const signInForm = useForm<z.infer<typeof signInSchema>>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const handleOAuth = (provider: typeof OAUTH_PROVIDERS[number]) => {
    if (provider.available) {
      window.location.href = "/api/login";
    } else {
      toast({
        title: `${provider.label} sign-in not available`,
        description: "This provider requires additional setup. Please use Google, Apple, or email to sign in.",
      });
    }
  };

  const handleSignUp = async (values: z.infer<typeof signUpSchema>) => {
    const userAnswer = parseInt(captchaInput.trim(), 10);
    if (isNaN(userAnswer) || userAnswer !== captcha.answer) {
      setCaptchaError("Incorrect answer — please try again");
      refreshCaptcha();
      return;
    }
    setCaptchaError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: values.name, email: values.email, password: values.password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      localStorage.setItem("dnd_auth_token", data.token);
      navigate("/paywall");
    } catch (err: any) {
      toast({ title: "Sign up failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (values: z.infer<typeof signInSchema>) => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed");
      localStorage.setItem("dnd_auth_token", data.token);
      navigate("/");
    } catch (err: any) {
      toast({ title: "Sign in failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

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

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-foreground mb-2" style={{ fontFamily: "Playfair Display, serif" }}>
              Welcome, Chronicler
            </h1>
            <p className="text-muted-foreground text-sm">
              Sign in or create an account to get started
            </p>
          </div>

          <Card className="border-border">
            <CardContent className="p-6">
              <Tabs defaultValue="signin">
                <TabsList className="grid grid-cols-2 w-full mb-6">
                  <TabsTrigger value="signin" data-testid="tab-signin">Sign In</TabsTrigger>
                  <TabsTrigger value="signup" data-testid="tab-signup">Sign Up</TabsTrigger>
                </TabsList>

                {/* ── Sign In ─────────────────────────────── */}
                <TabsContent value="signin">
                  <Form {...signInForm}>
                    <form onSubmit={signInForm.handleSubmit(handleSignIn)} className="space-y-4">
                      <FormField
                        control={signInForm.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                              <Input
                                {...field}
                                type="email"
                                placeholder="you@example.com"
                                data-testid="input-signin-email"
                                autoComplete="email"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={signInForm.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Input
                                  {...field}
                                  type={showPassword ? "text" : "password"}
                                  placeholder="••••••••"
                                  data-testid="input-signin-password"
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
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <Button type="submit" className="w-full" disabled={loading} data-testid="button-signin">
                        {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}
                        Sign In
                      </Button>
                    </form>
                  </Form>
                </TabsContent>

                {/* ── Sign Up ─────────────────────────────── */}
                <TabsContent value="signup">
                  <Form {...signUpForm}>
                    <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-4">
                      <FormField
                        control={signUpForm.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="Your name" data-testid="input-signup-name" autoComplete="name" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={signUpForm.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                              <Input {...field} type="email" placeholder="you@example.com" data-testid="input-signup-email" autoComplete="email" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={signUpForm.control}
                        name="password"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Password</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Input
                                  {...field}
                                  type={showPassword ? "text" : "password"}
                                  placeholder="At least 8 characters"
                                  data-testid="input-signup-password"
                                  autoComplete="new-password"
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
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={signUpForm.control}
                        name="confirmPassword"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Confirm Password</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Input
                                  {...field}
                                  type={showConfirm ? "text" : "password"}
                                  placeholder="Repeat your password"
                                  data-testid="input-signup-confirm"
                                  autoComplete="new-password"
                                  className="pr-10"
                                />
                                <button
                                  type="button"
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                  onClick={() => setShowConfirm((v) => !v)}
                                >
                                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {/* CAPTCHA */}
                      <div className="space-y-2" data-testid="captcha-section">
                        <label className="text-sm font-medium text-foreground">
                          Verify you are human
                        </label>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 rounded-md border border-border bg-muted/40 px-4 py-2.5 font-mono text-base font-bold text-foreground tracking-widest select-none">
                            {captcha.question} = ?
                          </div>
                          <button
                            type="button"
                            onClick={refreshCaptcha}
                            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            title="New challenge"
                            data-testid="button-refresh-captcha"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                        </div>
                        <Input
                          type="number"
                          inputMode="numeric"
                          placeholder="Your answer"
                          value={captchaInput}
                          onChange={(e) => {
                            setCaptchaInput(e.target.value);
                            if (captchaError) setCaptchaError("");
                          }}
                          className={captchaError ? "border-destructive focus-visible:ring-destructive" : ""}
                          data-testid="input-captcha"
                        />
                        {captchaError && (
                          <p className="text-xs text-destructive" data-testid="captcha-error">{captchaError}</p>
                        )}
                      </div>

                      {/* Terms of Service */}
                      <FormField
                        control={signUpForm.control}
                        name="agreedToTerms"
                        render={({ field }) => (
                          <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                            <FormControl>
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                data-testid="checkbox-terms"
                              />
                            </FormControl>
                            <div className="space-y-1 leading-none">
                              <FormLabel className="text-sm font-normal cursor-pointer">
                                I agree to the{" "}
                                <Link
                                  href="/terms"
                                  target="_blank"
                                  className="text-primary hover:underline inline-flex items-center gap-0.5"
                                  data-testid="link-terms"
                                >
                                  Terms of Service
                                  <ExternalLink className="h-3 w-3 ml-0.5" />
                                </Link>
                              </FormLabel>
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      <Button type="submit" className="w-full" disabled={loading} data-testid="button-signup">
                        {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}
                        Create Account
                      </Button>
                    </form>
                  </Form>
                </TabsContent>
              </Tabs>

              {/* OAuth divider */}
              <div className="relative my-5">
                <Separator />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
                  or continue with
                </span>
              </div>

              {/* OAuth buttons */}
              <div className="grid grid-cols-5 gap-2">
                {OAUTH_PROVIDERS.map((provider) => (
                  <Button
                    key={provider.id}
                    variant="outline"
                    size="sm"
                    className="flex flex-col h-auto py-2.5 gap-1"
                    onClick={() => handleOAuth(provider)}
                    data-testid={`button-oauth-${provider.id}`}
                    title={`Sign in with ${provider.label}`}
                  >
                    <provider.Icon className="h-4 w-4" />
                    <span className="text-[10px] text-muted-foreground">{provider.label}</span>
                  </Button>
                ))}
              </div>

              <p className="text-center text-xs text-muted-foreground mt-4 flex items-center justify-center gap-1">
                <Shield className="h-3 w-3" />
                Your account is protected with secure encryption
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
