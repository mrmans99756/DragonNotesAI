import { useState, useRef, useCallback, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-app-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Scroll, Upload, FileAudio, FileVideo, Clock, ChevronRight,
  Trash2, Swords, BookOpen, Sparkles, AlertCircle, User, LogOut, CreditCard, Crown, Timer, Files, X,
} from "lucide-react";
import type { Session, SessionStatus } from "@shared/schema";
import { supportedFormats, MAX_FILE_SIZE, MAX_FILES_PER_SESSION } from "@shared/schema";

type FreeStatus = {
  tier: "free" | "paid";
  canUpload?: boolean;
  nextAvailableAt?: string | null;
  limits?: { maxSizeBytes: number; maxDurationSeconds: number; cooldownHours: number };
};

function useCooldownTimer(nextAvailableAt: string | null | undefined) {
  const [remaining, setRemaining] = useState<string | null>(null);

  useEffect(() => {
    if (!nextAvailableAt) { setRemaining(null); return; }
    const update = () => {
      const diff = new Date(nextAvailableAt).getTime() - Date.now();
      if (diff <= 0) { setRemaining(null); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setRemaining(`${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [nextAvailableAt]);

  return remaining;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_LABELS: Record<SessionStatus, string> = {
  uploaded: "Queued",
  transcribing: "Transcribing...",
  transcribed: "Ready for Notes",
  generating_notes: "Generating Notes...",
  complete: "Complete",
  error: "Error",
};

const STATUS_COLORS: Record<SessionStatus, string> = {
  uploaded: "bg-muted text-muted-foreground",
  transcribing: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  transcribed: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  generating_notes: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  complete: "bg-green-500/20 text-green-400 border-green-500/30",
  error: "bg-destructive/20 text-destructive border-destructive/30",
};

const videoExts = ["mp4", "mov", "mkv", "wmv", "webm"];

const FREE_LIMIT_CODES = ["FREE_SIZE_EXCEEDED", "FREE_COOLDOWN_ACTIVE", "FREE_DURATION_EXCEEDED"];

export default function Home() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const [, navigate] = useLocation();
  const [dragOver, setDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingName, setUploadingName] = useState<string>("");
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: sessions = [], isLoading } = useQuery<Omit<Session, "filePath">[]>({
    queryKey: ["/api/sessions"],
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 3000;
      const hasActive = (data as any[]).some(
        (s: any) => s.status === "transcribing" || s.status === "generating_notes"
      );
      return hasActive ? 2000 : false;
    },
  });

  const { data: freeStatus } = useQuery<FreeStatus>({
    queryKey: ["/api/free-status"],
    refetchInterval: 60000,
  });

  const isPaid = freeStatus?.tier === "paid";

  const cooldownDisplay = useCooldownTimer(
    freeStatus?.tier === "free" ? freeStatus.nextAvailableAt : undefined
  );

  const handleFile = useCallback(async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!supportedFormats.includes(ext as any)) {
      toast({
        title: "Unsupported format",
        description: `Allowed: ${supportedFormats.join(", ")}`,
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: "File too large",
        description: "Maximum file size is 2GB.",
        variant: "destructive",
      });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", file.name.replace(/\.[^/.]+$/, ""));

    setUploadingName(file.name);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/sessions/upload");
    const authToken = localStorage.getItem("dnd_auth_token");
    if (authToken) xhr.setRequestHeader("x-auth-token", authToken);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      setUploadProgress(null);
      setUploadingName("");
      if (xhr.status === 201) {
        toast({ title: "Upload successful!", description: "Transcription has started." });
        queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
        queryClient.invalidateQueries({ queryKey: ["/api/free-status"] });
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          if (FREE_LIMIT_CODES.includes(err.code)) {
            navigate("/paywall?reason=limit");
            return;
          }
          toast({ title: "Upload failed", description: err.error, variant: "destructive" });
        } catch {
          toast({ title: "Upload failed", variant: "destructive" });
        }
      }
    };

    xhr.onerror = () => {
      setUploadProgress(null);
      setUploadingName("");
      toast({ title: "Upload failed", description: "Network error occurred.", variant: "destructive" });
    };

    xhr.send(formData);
  }, [toast, queryClient, navigate]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    if (files.length === 1) { handleFile(files[0]); return; }
    if (!isPaid) {
      toast({
        title: "Multiple files require a paid account",
        description: "Upgrade to upload up to 3 recordings at once.",
        variant: "destructive",
      });
      return;
    }
    if (files.length > MAX_FILES_PER_SESSION) {
      toast({ title: `Maximum ${MAX_FILES_PER_SESSION} files`, description: `Please select up to ${MAX_FILES_PER_SESSION} recordings.`, variant: "destructive" });
      return;
    }
    const valid = files.every(f => {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      return supportedFormats.includes(ext as any) && f.size <= MAX_FILE_SIZE;
    });
    if (!valid) {
      toast({ title: "Invalid file(s)", description: "Check file formats and sizes (max 2GB each).", variant: "destructive" });
      return;
    }
    setPendingFiles(files);
  }, [handleFile, isPaid, toast]);

  const handleMultiUpload = useCallback(async (mode: "same" | "separate") => {
    if (!pendingFiles) return;
    const files = pendingFiles;
    setPendingFiles(null);

    const formData = new FormData();
    files.forEach(f => formData.append("files", f));
    formData.append("sessionMode", mode);
    if (mode === "same") {
      formData.append("title", files.map(f => f.name.replace(/\.[^/.]+$/, "")).join(" + "));
    }

    const label = `${files.length} recording${files.length > 1 ? "s" : ""}`;
    setUploadingName(label);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/sessions/upload-multi");
    const authToken = localStorage.getItem("dnd_auth_token");
    if (authToken) xhr.setRequestHeader("x-auth-token", authToken);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
    };

    xhr.onload = () => {
      setUploadProgress(null);
      setUploadingName("");
      if (xhr.status === 201) {
        const result = JSON.parse(xhr.responseText);
        if (result.mode === "same") {
          toast({ title: "Uploads complete!", description: "All recordings are being transcribed together." });
        } else {
          toast({ title: `${files.length} sessions created!`, description: "Each recording is being transcribed separately." });
        }
        queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          if (err.code === "PAID_REQUIRED" || FREE_LIMIT_CODES.includes(err.code)) {
            navigate("/paywall?reason=limit");
            return;
          }
          toast({ title: "Upload failed", description: err.error, variant: "destructive" });
        } catch {
          toast({ title: "Upload failed", variant: "destructive" });
        }
      }
    };

    xhr.onerror = () => {
      setUploadProgress(null);
      setUploadingName("");
      toast({ title: "Upload failed", description: "Network error occurred.", variant: "destructive" });
    };

    xhr.send(formData);
  }, [pendingFiles, toast, queryClient, navigate]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const authToken = localStorage.getItem("dnd_auth_token");
      await fetch(`/api/sessions/${id}`, {
        method: "DELETE",
        headers: authToken ? { "x-auth-token": authToken } : {},
      });
      queryClient.invalidateQueries({ queryKey: ["/api/sessions"] });
      toast({ title: "Session deleted" });
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  };

  const audioExts = supportedFormats.filter(f => !videoExts.includes(f));

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Header */}
      <div className="relative border-b border-border overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-purple-900/10 pointer-events-none" />
        <div className="relative max-w-4xl mx-auto px-6 py-14">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-md bg-primary/15 border border-primary/25">
                <Scroll className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground" style={{ fontFamily: "Playfair Display, serif" }}>
                  Session Chronicle
                </h1>
                <p className="text-sm text-muted-foreground">D&D Recording Transcriber & Note Generator</p>
              </div>
            </div>
            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2" data-testid="button-user-menu">
                    <User className="h-4 w-4" />
                    <span className="hidden sm:inline text-sm">{user.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <div className="px-2 py-1.5">
                    <p className="text-xs font-medium text-foreground truncate">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/account" data-testid="link-account">
                      <CreditCard className="h-4 w-4 mr-2" />
                      Manage Subscription
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={logout}
                    className="text-destructive focus:text-destructive"
                    data-testid="button-logout"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <p className="text-muted-foreground max-w-xl leading-relaxed">
            Upload your Dungeons & Dragons session recordings. We'll transcribe the audio and use AI to
            generate detailed, structured session notes you can download and keep.
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">

        {/* Free tier banner */}
        {freeStatus?.tier === "free" && (
          <div
            data-testid="banner-free-tier"
            className="rounded-md border border-amber-500/30 bg-amber-500/8 px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="flex items-center gap-2 flex-1">
              <Crown className="h-4 w-4 text-amber-400 shrink-0" />
              <div className="text-sm">
                <span className="font-semibold text-amber-300">Free Account</span>
                <span className="text-muted-foreground ml-2">
                  1 upload per 48 hours · 50MB max · 2-hour recording max
                </span>
                {cooldownDisplay && (
                  <span className="ml-3 inline-flex items-center gap-1 text-amber-400 font-mono text-xs">
                    <Timer className="h-3 w-3" data-testid="icon-cooldown-timer" />
                    <span data-testid="text-cooldown">{cooldownDisplay}</span>
                  </span>
                )}
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10 shrink-0 text-xs"
              onClick={() => navigate("/paywall")}
              data-testid="button-upgrade"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Upgrade to Pro
            </Button>
          </div>
        )}

        {/* Upload Zone */}
        <div>
          <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" />
            Upload Recording
          </h2>
          <div
            data-testid="upload-dropzone"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`
              relative border-2 border-dashed rounded-md cursor-pointer transition-all duration-200
              ${dragOver
                ? "border-primary bg-primary/8 scale-[1.01]"
                : "border-border bg-card hover-elevate"
              }
              ${uploadProgress !== null ? "pointer-events-none opacity-80" : ""}
            `}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={supportedFormats.map(f => `.${f}`).join(",")}
              multiple={isPaid}
              className="hidden"
              data-testid="input-file"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length === 0) { e.target.value = ""; return; }
                if (files.length === 1) { handleFile(files[0]); }
                else if (!isPaid) {
                  toast({ title: "Multiple files require a paid account", description: "Upgrade to upload up to 3 recordings at once.", variant: "destructive" });
                } else if (files.length > MAX_FILES_PER_SESSION) {
                  toast({ title: `Maximum ${MAX_FILES_PER_SESSION} files`, variant: "destructive" });
                } else {
                  const valid = files.every(f => {
                    const ext = f.name.split(".").pop()?.toLowerCase() || "";
                    return supportedFormats.includes(ext as any) && f.size <= MAX_FILE_SIZE;
                  });
                  if (!valid) {
                    toast({ title: "Invalid file(s)", description: "Check formats and sizes (max 2GB each).", variant: "destructive" });
                  } else {
                    setPendingFiles(files);
                  }
                }
                e.target.value = "";
              }}
            />

            <div className="px-8 py-12 text-center">
              {uploadProgress !== null ? (
                <div className="space-y-4">
                  <div className="flex justify-center">
                    <div className="p-3 rounded-full bg-primary/15">
                      <Upload className="h-8 w-8 text-primary animate-bounce" />
                    </div>
                  </div>
                  <div>
                    <p className="font-medium text-foreground mb-1">Uploading {uploadingName}</p>
                    <p className="text-sm text-muted-foreground mb-3">{uploadProgress}% complete</p>
                    <Progress value={uploadProgress} className="max-w-xs mx-auto h-2" />
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex justify-center mb-4">
                    <div className="p-4 rounded-full bg-card border border-border">
                      <div className="flex gap-2">
                        <FileVideo className="h-7 w-7 text-muted-foreground" />
                        <FileAudio className="h-7 w-7 text-primary" />
                      </div>
                    </div>
                  </div>
                  <p className="text-lg font-medium text-foreground mb-1">
                    {isPaid ? "Drop up to 3 recordings here" : "Drop your recording here"}
                  </p>
                  <p className="text-sm text-muted-foreground mb-4">
                    {isPaid
                      ? `or click to browse — up to ${MAX_FILES_PER_SESSION} files, 2GB each`
                      : "or click to browse — up to 50MB"}
                  </p>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <div className="text-xs text-muted-foreground border border-border rounded px-2 py-0.5 bg-muted/50">
                      Video: {videoExts.join(", ")}
                    </div>
                    <div className="text-xs text-muted-foreground border border-border rounded px-2 py-0.5 bg-muted/50">
                      Audio: {audioExts.join(", ")}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Feature pills */}
        <div className="flex flex-wrap gap-3">
          {[
            { icon: Swords, label: "Combat Notes" },
            { icon: BookOpen, label: "Story Recap" },
            { icon: Sparkles, label: isPaid ? "GPT-5.4 or Claude" : "GPT-4 or Claude" },
            ...(isPaid ? [{ icon: Files, label: "Up to 3 recordings" }] : []),
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground border border-border rounded-full px-3 py-1 bg-card">
              <Icon className="h-3.5 w-3.5 text-primary" />
              {label}
            </div>
          ))}
        </div>

        {/* Sessions List */}
        <div>
          <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Past Sessions
            {sessions.length > 0 && (
              <span className="text-sm font-normal text-muted-foreground">({sessions.length})</span>
            )}
          </h2>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-20 rounded-md bg-card animate-pulse border border-border" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Scroll className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-muted-foreground font-medium">No sessions yet</p>
                <p className="text-sm text-muted-foreground/60 mt-1">Upload a recording above to begin</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {sessions.map((session) => (
                <Link key={session.id} href={`/sessions/${session.id}`}>
                  <div
                    data-testid={`session-card-${session.id}`}
                    className="group flex items-center gap-4 px-4 py-3.5 rounded-md bg-card border border-card-border hover-elevate cursor-pointer transition-colors"
                  >
                    {/* File type icon */}
                    <div className="shrink-0 p-2 rounded-md bg-muted border border-border">
                      {videoExts.includes(session.fileName.split(".").pop()?.toLowerCase() || "") ? (
                        <FileVideo className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <FileAudio className="h-5 w-5 text-primary" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-foreground truncate" data-testid={`text-session-title-${session.id}`}>
                          {session.title}
                        </span>
                        <Badge
                          variant="outline"
                          className={`text-xs shrink-0 ${STATUS_COLORS[session.status]}`}
                          data-testid={`status-session-${session.id}`}
                        >
                          {session.status === "transcribing" || session.status === "generating_notes" ? (
                            <span className="flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                              {STATUS_LABELS[session.status]}
                            </span>
                          ) : STATUS_LABELS[session.status]}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground flex-wrap">
                        <span>{session.fileName}</span>
                        <span>·</span>
                        <span>{formatBytes(session.fileSize)}</span>
                        <span>·</span>
                        <span>{formatDate(session.createdAt)}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="icon"
                        variant="ghost"
                        data-testid={`button-delete-${session.id}`}
                        onClick={(e) => handleDelete(session.id, e)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-file session mode dialog */}
      {pendingFiles && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          data-testid="dialog-session-mode"
          onClick={(e) => { if (e.target === e.currentTarget) setPendingFiles(null); }}
        >
          <div className="bg-card border border-border rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Files className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground text-lg">Multiple Recordings</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  You've selected <span className="font-medium text-foreground">{pendingFiles.length} recordings</span>. How should they be processed?
                </p>
              </div>
              <button
                data-testid="button-close-dialog"
                onClick={() => setPendingFiles(null)}
                className="text-muted-foreground hover:text-foreground transition-colors shrink-0 mt-0.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-xs text-muted-foreground bg-muted/40 rounded px-3 py-2 space-y-0.5">
              {pendingFiles.map((f, i) => (
                <div key={i} className="flex items-center gap-1.5" data-testid={`text-pending-file-${i}`}>
                  <FileAudio className="h-3 w-3 shrink-0" />
                  <span className="truncate">{f.name}</span>
                  <span className="ml-auto shrink-0 opacity-60">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                data-testid="button-mode-same"
                onClick={() => handleMultiUpload("same")}
                className="flex flex-col items-center gap-2 p-4 rounded-md border border-border bg-card hover:border-primary hover:bg-primary/5 transition-all text-left group"
              >
                <Scroll className="h-6 w-6 text-muted-foreground group-hover:text-primary transition-colors" />
                <div>
                  <p className="font-medium text-sm text-foreground text-center">Same Session</p>
                  <p className="text-xs text-muted-foreground text-center mt-0.5">
                    Combine into one transcript
                  </p>
                </div>
              </button>
              <button
                data-testid="button-mode-separate"
                onClick={() => handleMultiUpload("separate")}
                className="flex flex-col items-center gap-2 p-4 rounded-md border border-border bg-card hover:border-primary hover:bg-primary/5 transition-all text-left group"
              >
                <Files className="h-6 w-6 text-muted-foreground group-hover:text-primary transition-colors" />
                <div>
                  <p className="font-medium text-sm text-foreground text-center">Separate Sessions</p>
                  <p className="text-xs text-muted-foreground text-center mt-0.5">
                    One session per recording
                  </p>
                </div>
              </button>
            </div>

            <p className="text-xs text-muted-foreground text-center">
              All recordings will be transcribed using Whisper AI
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
