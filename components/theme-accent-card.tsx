"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Palette, Check, Plus } from "lucide-react";
import {
  ACCENT_PRESETS,
  ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT,
  getStoredAccent,
  storeAccent,
  applyAccent,
  normalizeHex,
  createAccentPickerScheduler,
  type AccentPickerScheduler,
} from "@/lib/accent";

const ACCENT_EVENT = "relay-accent-changed";
const ACCENT_COMMIT_DELAY_MS = 300;
const ACCENT_TOAST_ID = "theme-accent-updated";

function subscribeAccent(onStoreChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === ACCENT_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(ACCENT_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(ACCENT_EVENT, onStoreChange);
  };
}

export function ThemeAccentCard() {
  const accentHex = useSyncExternalStore(
    subscribeAccent,
    getStoredAccent,
    () => DEFAULT_ACCENT
  );
  const [customHexDraft, setCustomHexDraft] = useState<string | null>(null);
  const customHex = customHexDraft ?? accentHex;

  const colorInputRef = useRef<HTMLInputElement>(null);
  const schedulerRef = useRef<AccentPickerScheduler | null>(null);
  const unmountingRef = useRef(false);

  useEffect(() => {
    unmountingRef.current = false;
    const scheduler = createAccentPickerScheduler({
      delayMs: ACCENT_COMMIT_DELAY_MS,
      onPreview: (hex) => {
        applyAccent(hex);
        setCustomHexDraft(hex);
      },
      onCommit: (hex) => {
        const alreadyStored = hex === getStoredAccent();
        applyAccent(hex);
        storeAccent(hex);
        setCustomHexDraft(null);
        window.dispatchEvent(new Event(ACCENT_EVENT));
        if (!alreadyStored && !unmountingRef.current) {
          toast.success("Theme accent updated", { id: ACCENT_TOAST_ID });
        }
      },
    });
    schedulerRef.current = scheduler;

    const flushOnPageHide = () => scheduler.flush();
    window.addEventListener("pagehide", flushOnPageHide);

    return () => {
      window.removeEventListener("pagehide", flushOnPageHide);
      unmountingRef.current = true;
      scheduler.flush();
      schedulerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (
      !schedulerRef.current?.isPicking() &&
      colorInputRef.current &&
      colorInputRef.current.value.toLowerCase() !== accentHex
    ) {
      colorInputRef.current.value = accentHex;
    }
  }, [accentHex]);

  const handleSetAccent = (hex: string) => {
    const normalized = normalizeHex(hex);
    if (!normalized) {
      toast.error("Invalid hex color", { id: ACCENT_TOAST_ID });
      return;
    }
    schedulerRef.current?.cancel();
    applyAccent(normalized);
    storeAccent(normalized);
    setCustomHexDraft(null);
    window.dispatchEvent(new Event(ACCENT_EVENT));
    toast.success("Theme accent updated", { id: ACCENT_TOAST_ID });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Palette size={18} className="text-primary" />
          Theme Accent
        </CardTitle>
        <CardDescription>
          Pick the accent color used across the app
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {ACCENT_PRESETS.map((preset) => {
            const active = accentHex === preset.hex;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                onClick={() => handleSetAccent(preset.hex)}
                className={`relative w-9 h-9 rounded-full transition-all duration-200 cursor-pointer ${
                  active
                    ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110"
                    : "ring-1 ring-border/60 hover:scale-110"
                }`}
                style={{ backgroundColor: preset.hex }}
                aria-label={`Set accent to ${preset.label}`}
              >
                {active && (
                  <Check
                    size={16}
                    className="absolute inset-0 m-auto text-white drop-shadow"
                  />
                )}
              </button>
            );
          })}

          {/* Custom color circle */}
          <label
            className={`relative inline-flex items-center justify-center w-9 h-9 shrink-0 overflow-hidden rounded-full cursor-pointer transition-all duration-200 ${
              !ACCENT_PRESETS.some((p) => p.hex === accentHex)
                ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110"
                : "ring-1 ring-border/60 hover:scale-110"
            }`}
            style={{
              background:
                "conic-gradient(#ef4444, #f59e0b, #22c55e, #3b82f6, #8b5cf6, #ec4899, #ef4444)",
            }}
            title="Custom color"
          >
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-background/30">
              <Plus size={14} className="text-foreground" />
            </span>
            <input
              ref={colorInputRef}
              type="color"
              defaultValue={DEFAULT_ACCENT}
              onChange={(e) => schedulerRef.current?.onInput(e.target.value)}
              onBlur={() => schedulerRef.current?.flush()}
              className="absolute inset-0 w-full h-full rounded-full opacity-0 cursor-pointer"
              aria-label="Pick custom accent color"
            />
          </label>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="custom-accent-hex"
              className="text-xs text-muted-foreground"
            >
              Custom hex
            </label>
            <Input
              id="custom-accent-hex"
              placeholder="#8b5cf6"
              value={customHex}
              onChange={(e) => setCustomHexDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSetAccent(customHex);
                }
              }}
              className="font-mono"
            />
          </div>
          <Button
            type="button"
            onClick={() => handleSetAccent(customHex)}
            className="gap-1.5 cursor-pointer"
          >
            <Check size={14} />
            Set
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
