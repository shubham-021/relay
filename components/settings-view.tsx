"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { Sidebar } from "@/components/sidebar";
import { PlayerSelector } from "@/components/player-selector";
import { ThemeAccentCard } from "@/components/theme-accent-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  LogOut,
  Info,
  Save,
  Loader2,
  Check,
  Copy,
  Key,
} from "lucide-react";
import { clearLibraryCache } from "@/lib/library-cache";
import { useFileStore } from "@/lib/store";
import { safeParseJson } from "@/lib/utils";

interface SettingsViewProps {
  username: string;
  initialPlayerProtocol: string;
  initialCustomTemplate: string;
  mcpApiKey: string;
}

export function SettingsView({
  username,
  initialPlayerProtocol,
  initialCustomTemplate,
  mcpApiKey,
}: SettingsViewProps) {
  const router = useRouter();
  const [playerProtocol, setPlayerProtocol] = useState(initialPlayerProtocol);
  const [customTemplate, setCustomTemplate] = useState(initialCustomTemplate);
  const [isSaving, setIsSaving] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/auth/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerProtocol, customTemplate }),
      });
      const { ok, error } = await safeParseJson(
        res,
        "Failed to save settings"
      );

      if (!ok) {
        toast.error("Failed to save settings", {
          description: error || "Unable to persist settings",
        });
        return;
      }

      // Clean up legacy localStorage keys so DB remains the single source of truth.
      localStorage.removeItem("relay-player-protocol");
      localStorage.removeItem("relay-custom-template");

      router.refresh();
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await clearLibraryCache();
      useFileStore.getState().clearCache();

      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Logged out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Logout failed");
    }
  };

  const handleCopyMcpKey = () => {
    navigator.clipboard.writeText(mcpApiKey);
    setMcpCopied(true);
    toast.success("API key copied to clipboard");
    setTimeout(() => setMcpCopied(false), 2000);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar username={username} />
      <main className="flex-1 overflow-auto">
        <div className="max-w-2xl mx-auto p-6 space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
            <p className="text-muted-foreground mt-1">
              Configure your Relay preferences
            </p>
          </div>

          <Separator />

          {/* Player Configuration */}
          <PlayerSelector
            value={playerProtocol}
            onChange={setPlayerProtocol}
            customTemplate={customTemplate}
            onCustomTemplateChange={setCustomTemplate}
          />

          <div className="flex justify-end">
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="gap-2"
              id="save-settings"
            >
              {isSaving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {isSaving ? "Saving..." : "Save preferences"}
            </Button>
          </div>

          <Separator />

          {/* Theme Accent */}
          <ThemeAccentCard />

          {/* MCP API Key */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Key size={18} className="text-primary" />
                MCP Integration
              </CardTitle>
              <CardDescription>
                Connect AI assistants to your Relay library via the Model Context Protocol
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {mcpApiKey ? (
                <>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={mcpApiKey}
                      className="font-mono text-xs"
                    />
                    <motion.div whileTap={{ scale: 0.9 }}>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={handleCopyMcpKey}
                        className="shrink-0 cursor-pointer"
                      >
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={mcpCopied ? "check" : "copy"}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.15 }}
                          >
                            {mcpCopied ? (
                              <Check size={14} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </motion.span>
                        </AnimatePresence>
                      </Button>
                    </motion.div>
                  </div>
                  <motion.p
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1, duration: 0.3 }}
                    className="text-xs text-muted-foreground"
                  >
                    Hover the key to reveal. Use as a Bearer token with endpoint{" "}
                    <code className="bg-muted px-1 rounded">/api/mcp</code>
                  </motion.p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Loading...</p>
              )}
            </CardContent>
          </Card>

          <Separator />

          {/* Account */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Account</CardTitle>
              <CardDescription>
                Manage your TorBox connection
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button
                variant="destructive"
                onClick={handleLogout}
                className="gap-2"
                id="settings-logout"
              >
                <LogOut size={16} />
                Disconnect &amp; Logout
              </Button>
            </CardContent>
          </Card>

          {/* About */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Info size={18} />
                About
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>
                <strong className="text-foreground">Relay</strong> — Self-hosted TorBox file manager
              </p>
              <p>
                Browse, stream, and download files from your TorBox cloud storage directly.
              </p>
              <p className="text-xs">
                Credentials are stored in an encrypted cookie and never leave your server.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
