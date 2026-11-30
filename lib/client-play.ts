import { toast } from "sonner";
import { buildPlayerURL, isValidCustomTemplate } from "@/lib/players";
import { LOCAL_DAEMON_PLAYERS } from "@/lib/constants";
import { playViaDaemon, toastDaemonPlayResult } from "@/lib/daemon";
import { safeParseJson, cleanErrorMessage } from "@/lib/utils";

/** Open a stream URL in a protocol-handler player (or configured custom template). */
export function launchProtocolPlayer(
  playerProtocol: string,
  streamUrl: string,
  customTemplate?: string,
  description = "CDN stream active"
): boolean {
  if (playerProtocol === "custom" && !isValidCustomTemplate(customTemplate ?? "")) {
    toast.error("Custom player is not configured", {
      description: "Add a valid URL template in Settings.",
    });
    return false;
  }

  const playerUrl = buildPlayerURL(playerProtocol, streamUrl, customTemplate);
  const link = document.createElement("a");
  link.href = playerUrl;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  toast.success(`Opening in ${playerProtocol.toUpperCase()}`, {
    description,
  });
  return true;
}

/**
 * Shared playback orchestration used by FileActions, MoviesGrid, TvShowDetail, and ContinueWatchingRow.
 * 1. POST /api/cdn-link → { url, playToken }
 * 2. GET  /api/progress  → resume state
 * 3. POST local daemon (/play) with resume info for daemon players,
 *    otherwise fall back to the protocol-handler path.
 */
export async function launchPlayback(params: {
  torrentId: number;
  fileId: number;
  accountId: number;
  playerProtocol: string;
  customTemplate?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { torrentId, fileId, accountId, playerProtocol, customTemplate } = params;

  // 1. CDN link + play token
  let cdnUrl: string;
  let playToken: string;
  try {
    const res = await fetch("/api/cdn-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        torrent_id: torrentId,
        file_id: fileId,
        account_id: accountId,
      }),
    });
    const { ok, data, error } = await safeParseJson<{ url?: string; playToken?: string; error?: string }>(
      res,
      "Failed to get CDN link"
    );

    if (!ok || !data?.url || !data?.playToken) {
      const message = res.status === 409
        ? "A CDN request is already in progress"
        : error || "Failed to get CDN link";
      toast.error("Playback failed", { description: cleanErrorMessage(message) });
      return { ok: false, error: message };
    }
    cdnUrl = data.url;
    playToken = data.playToken;
  } catch (err: any) {
    const desc = cleanErrorMessage(err?.message || "Network connection error");
    toast.error("Playback failed", { description: desc });
    return { ok: false, error: desc };
  }

  // 2. Resume state (best-effort; defaults to beginning on any failure)
  let startTime = "00:00";
  try {
    const query = new URLSearchParams({
      account_id: String(accountId),
      torrent_id: String(torrentId),
      file_id: String(fileId),
    });
    const res = await fetch(`/api/progress?${query.toString()}`);
    if (res.ok) {
      const { data: progress } = await safeParseJson(res);
      if (progress) {
        const position = Number(progress.position ?? 0);
        const duration = progress.duration == null ? null : Number(progress.duration);
        const completed = Boolean(progress.completed);
        if (
          !completed &&
          position > 0 &&
          duration != null &&
          duration > 0 &&
          position < duration - 10
        ) {
          startTime = String(Math.floor(position));
        }
      }
    }
  } catch {
    // ignore — start from the beginning
  }

  // 3. Launch
  if (LOCAL_DAEMON_PLAYERS.includes(playerProtocol)) {
    const result = await playViaDaemon({
      player: playerProtocol,
      url: cdnUrl,
      startTime,
      torrent_id: torrentId,
      file_id: fileId,
      account_id: accountId,
      token: playToken,
      reportUrl: `${window.location.origin}/api/progress`,
    });
    toastDaemonPlayResult(playerProtocol, result, "CDN stream active");
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  }

  // Protocol handler path (potplayer, infuse, custom, etc.)
  const ok = launchProtocolPlayer(playerProtocol, cdnUrl, customTemplate);
  return ok ? { ok: true } : { ok: false, error: "Custom player is not configured" };
}
