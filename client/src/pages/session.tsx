import { useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Scroll, FileText, FileType, FileDown,
  Sparkles, ChevronDown, ChevronUp, Loader2, AlertCircle,
  CheckCircle2, Mic, Brain, BookOpen, Download,
  Swords, Users, MapPin, Star, Coins, Shield, Lock,
} from "lucide-react";
import type { Session, SessionStatus, AIModel } from "@shared/schema";
import { PREMIUM_MODELS } from "@shared/schema";

type FreeStatus = { tier: "free" | "paid" };

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_STEPS: { status: SessionStatus[]; label: string; icon: typeof Mic }[] = [
  { status: ["uploaded", "transcribing", "transcribed", "generating_notes", "complete", "error"], label: "Uploaded", icon: FileDown },
  { status: ["transcribing", "transcribed", "generating_notes", "complete"], label: "Transcribing", icon: Mic },
  { status: ["transcribed", "generating_notes", "complete"], label: "Transcribed", icon: FileText },
  { status: ["generating_notes", "complete"], label: "Generating Notes", icon: Brain },
  { status: ["complete"], label: "Complete", icon: CheckCircle2 },
];

function StatusTimeline({ status }: { status: SessionStatus }) {
  return (
    <div className="flex items-center gap-0 flex-wrap" data-testid="status-timeline">
      {STATUS_STEPS.map((step, i) => {
        const active = step.status.includes(status);
        const isCurrentlyProcessing = (
          (step.label === "Transcribing" && status === "transcribing") ||
          (step.label === "Generating Notes" && status === "generating_notes")
        );
        const Icon = step.icon;

        return (
          <div key={step.label} className="flex items-center">
            <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              active
                ? "bg-primary/15 text-primary border border-primary/25"
                : "bg-muted/50 text-muted-foreground border border-transparent"
            }`}>
              {isCurrentlyProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Icon className="h-3.5 w-3.5" />
              )}
              {step.label}
            </div>
            {i < STATUS_STEPS.length - 1 && (
              <div className={`h-px w-4 mx-0.5 ${active && STATUS_STEPS[i + 1].status.includes(status) ? "bg-primary/40" : "bg-border"}`} />
            )}
          </div>
        );
      })}

      {status === "error" && (
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-destructive/15 text-destructive border border-destructive/25 ml-2">
          <AlertCircle className="h-3.5 w-3.5" />
          Error
        </div>
      )}
    </div>
  );
}

function NotesView({ notes }: { notes: string }) {
  const sections = notes.split(/^(#{1,2} .+)$/m).filter(Boolean);

  const rendered: { heading?: string; content?: string }[] = [];
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i].trim();
    if (s.startsWith("# ") || s.startsWith("## ")) {
      rendered.push({ heading: s.replace(/^#{1,2}\s+/, "") });
    } else if (rendered.length > 0 && !rendered[rendered.length - 1].content) {
      rendered[rendered.length - 1].content = s;
    } else {
      rendered.push({ content: s });
    }
  }

  const sectionIcons: Record<string, typeof Swords> = {
    "party": Users,
    "combat": Swords,
    "npc": Users,
    "location": MapPin,
    "treasure": Coins,
    "lore": BookOpen,
    "event": Star,
    "hook": Shield,
    "summary": Scroll,
  };

  function getIcon(heading: string) {
    const h = heading.toLowerCase();
    for (const [key, Icon] of Object.entries(sectionIcons)) {
      if (h.includes(key)) return Icon;
    }
    return Scroll;
  }

  return (
    <div className="space-y-5" data-testid="notes-content">
      {rendered.map((section, i) => {
        if (!section.heading && !section.content) return null;

        const Icon = section.heading ? getIcon(section.heading) : Scroll;
        const isTitle = section.heading && !rendered.slice(0, i).some(s => s.heading);

        if (isTitle) {
          return (
            <div key={i} className="pb-2 border-b border-border">
              <h2 className="text-2xl font-bold text-foreground" style={{ fontFamily: "Playfair Display, serif" }}>
                {section.heading}
              </h2>
              {section.content && (
                <p className="text-muted-foreground mt-1 text-sm">{section.content}</p>
              )}
            </div>
          );
        }

        return (
          <div key={i} className="space-y-2">
            {section.heading && (
              <div className="flex items-center gap-2">
                <div className="p-1 rounded bg-primary/10">
                  <Icon className="h-3.5 w-3.5 text-primary" />
                </div>
                <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">
                  {section.heading}
                </h3>
              </div>
            )}
            {section.content && (
              <div className="pl-1 space-y-1">
                {section.content.split("\n").map((line, li) => {
                  const trimmed = line.trim();
                  if (!trimmed) return <div key={li} className="h-1" />;
                  const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("* ") || trimmed.startsWith("• ");
                  const text = isBullet ? trimmed.replace(/^[\-\*•]\s+/, "") : trimmed;

                  if (isBullet) {
                    return (
                      <div key={li} className="flex items-start gap-2 text-sm text-foreground/90">
                        <span className="mt-1.5 w-1 h-1 rounded-full bg-primary shrink-0" />
                        <span>{text}</span>
                      </div>
                    );
                  }
                  return (
                    <p key={li} className="text-sm text-foreground/90 leading-relaxed">{text}</p>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function Session() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [showTranscription, setShowTranscription] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AIModel>("claude-sonnet-4-6");
  const [isGenerating, setIsGenerating] = useState(false);

  const { data: session, isLoading } = useQuery<Omit<Session, "filePath">>({
    queryKey: ["/api/sessions", id],
    refetchInterval: (query) => {
      const data = query.state.data as any;
      if (!data) return 3000;
      return (data.status === "transcribing" || data.status === "generating_notes") ? 2000 : false;
    },
  });

  const { data: freeStatus } = useQuery<FreeStatus>({
    queryKey: ["/api/free-status"],
  });

  const isPaid = freeStatus?.tier === "paid";

  const handleGenerateNotes = async () => {
    if (!session) return;
    setIsGenerating(true);
    try {
      await apiRequest("POST", `/api/sessions/${id}/generate-notes`, { model: selectedModel });
      queryClient.invalidateQueries({ queryKey: ["/api/sessions", id] });
      toast({ title: "Note generation started!", description: "This may take a moment..." });
    } catch (err: any) {
      try {
        const jsonStart = err?.message?.indexOf("{");
        if (jsonStart !== -1) {
          const parsed = JSON.parse(err.message.slice(jsonStart));
          if (parsed?.code === "PREMIUM_MODEL_REQUIRED") {
            navigate("/paywall?reason=limit");
            return;
          }
        }
      } catch {}
      toast({ title: "Failed to start note generation", description: err.message, variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = (format: "txt" | "pdf" | "docx") => {
    window.open(`/api/sessions/${id}/download/${format}`, "_blank");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto mb-3" />
          <p className="text-lg font-semibold">Session not found</p>
          <Link href="/">
            <Button variant="outline" className="mt-4">Back to Home</Button>
          </Link>
        </div>
      </div>
    );
  }

  const canGenerateNotes = session.status === "transcribed";
  const isProcessing = session.status === "transcribing" || session.status === "generating_notes";
  const hasNotes = session.status === "complete" && session.notes;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card/50">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <Link href="/">
            <Button size="icon" variant="ghost" data-testid="button-back">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-foreground truncate" style={{ fontFamily: "Playfair Display, serif" }}
              data-testid="text-session-title">
              {session.title}
            </h1>
            <p className="text-xs text-muted-foreground">
              {session.fileName} · {formatBytes(session.fileSize)} · {formatDate(session.createdAt)}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">

        {/* Status Timeline */}
        <Card>
          <CardContent className="py-4">
            <StatusTimeline status={session.status} />
            {session.status === "error" && session.errorMessage && (
              <div className="mt-3 flex items-start gap-2 p-3 rounded-md bg-destructive/10 border border-destructive/20">
                <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                <p className="text-sm text-destructive">{session.errorMessage}</p>
              </div>
            )}
            {isProcessing && (
              <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                {session.status === "transcribing"
                  ? "Transcribing your recording... This may take a while for longer files."
                  : "Generating your D&D notes with AI..."}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Transcription */}
        {session.transcription && (
          <Card>
            <CardHeader className="py-3 px-4">
              <button
                onClick={() => setShowTranscription(!showTranscription)}
                className="flex items-center justify-between w-full text-left"
                data-testid="button-toggle-transcription"
              >
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Mic className="h-4 w-4 text-primary" />
                  Transcription
                  <Badge variant="secondary" className="text-xs">{Math.round(session.transcription.length / 5)} words est.</Badge>
                </CardTitle>
                {showTranscription ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </CardHeader>
            {showTranscription && (
              <CardContent className="pt-0 pb-4 px-4">
                <Separator className="mb-3" />
                <div
                  className="text-sm text-foreground/80 leading-relaxed max-h-64 overflow-y-auto font-mono text-xs bg-muted/30 rounded-md p-3 border border-border"
                  data-testid="text-transcription"
                >
                  {session.transcription}
                </div>
              </CardContent>
            )}
          </Card>
        )}

        {/* Generate Notes */}
        {(canGenerateNotes || isGenerating) && (
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="py-5 px-5">
              <div className="flex items-start gap-4">
                <div className="p-2 rounded-md bg-primary/15 border border-primary/25 shrink-0">
                  <Sparkles className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-foreground mb-1">Generate Session Notes</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Choose your AI model to transform the transcription into structured D&D session notes.
                  </p>

                  {/* Model Selector */}
                  <div className="flex flex-wrap gap-2 mb-4">
                    {([
                      { value: "claude-sonnet-4-6", label: "Claude Sonnet", desc: "Balanced & detailed", premium: false },
                      { value: "gpt-4o", label: "GPT-4", desc: "Creative & thorough", premium: false },
                      { value: "gpt-5.4", label: "GPT-5.4", desc: "Newest · Most powerful", premium: true },
                      { value: "claude-opus-4-6", label: "Claude Opus", desc: "Most powerful Claude", premium: true },
                    ] as { value: AIModel; label: string; desc: string; premium: boolean }[]).map((m) => {
                      const locked = m.premium && !isPaid;
                      return (
                        <button
                          key={m.value}
                          data-testid={`button-model-${m.value}`}
                          onClick={() => {
                            if (locked) {
                              navigate("/paywall");
                            } else {
                              setSelectedModel(m.value);
                            }
                          }}
                          title={locked ? `Upgrade to access ${m.label}` : undefined}
                          className={`relative px-3 py-2 rounded-md border text-sm text-left transition-all ${
                            locked
                              ? "border-border bg-card opacity-50 cursor-pointer"
                              : selectedModel === m.value
                              ? "border-primary bg-primary/10 text-foreground"
                              : "border-border bg-card text-muted-foreground hover-elevate"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium">{m.label}</span>
                            {m.premium && (
                              <Badge className="text-[10px] px-1 py-0 h-4 bg-amber-500/20 text-amber-400 border-amber-500/30">
                                Pro
                              </Badge>
                            )}
                            {locked && <Lock className="h-3 w-3 text-muted-foreground" />}
                          </div>
                          <div className="text-xs opacity-70">{m.desc}</div>
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    onClick={handleGenerateNotes}
                    disabled={isGenerating}
                    data-testid="button-generate-notes"
                  >
                    {isGenerating ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Starting...</>
                    ) : (
                      <><Sparkles className="h-4 w-4 mr-2" />Generate Notes</>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* AI generating in progress */}
        {session.status === "generating_notes" && !session.notes && (
          <Card className="border-purple-500/20 bg-purple-500/5">
            <CardContent className="py-5 px-5">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 text-primary animate-spin shrink-0" />
                <div>
                  <p className="font-medium text-foreground">Crafting your session chronicle...</p>
                  <p className="text-sm text-muted-foreground">
                    The AI is reading your transcription and organizing it into detailed D&D notes.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Notes Display */}
        {hasNotes && session.notes && (
          <Card>
            <CardHeader className="py-4 px-5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <CardTitle className="text-base flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  Session Notes
                  {session.model && (
                    <Badge variant="outline" className="text-xs font-normal">
                      {session.model === "gpt-4o" ? "GPT-4" : session.model === "gpt-5.4" ? "GPT-5.4" : session.model === "claude-opus-4-6" ? "Claude Opus" : "Claude Sonnet"}
                    </Badge>
                  )}
                </CardTitle>
                {/* Download Buttons */}
                <div className="flex flex-wrap gap-2" data-testid="download-buttons">
                  {([
                    { format: "txt" as const, label: "TXT", icon: FileText, desc: "Plain text" },
                    { format: "pdf" as const, label: "PDF", icon: FileType, desc: "Formatted document" },
                    { format: "docx" as const, label: "DOCX", icon: FileDown, desc: "Word document" },
                  ]).map(({ format, label, icon: Icon, desc }) => (
                    <Button
                      key={format}
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownload(format)}
                      data-testid={`button-download-${format}`}
                      className="flex items-center gap-1.5"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="py-5 px-5">
              <NotesView notes={session.notes} />
            </CardContent>
          </Card>
        )}

      </div>
    </div>
  );
}
