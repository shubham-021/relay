import { toast } from "sonner";
import { safeParseJson, cleanErrorMessage } from "@/lib/utils";

export const DAEMON_URL = "http://localhost:9070";

export type DaemonPlayResult =
  | { ok: true }
  | { ok: false; reachable: boolean; error: string };

/**
 * POST to the local Aemond daemon's /play endpoint.
 * Distinguishes "daemon unreachable" from "daemon reached but the player
 * failed to launch" (e.g. the selected player isn't installed), and only
 * reports success when the daemon explicitly confirms the launch.
 */
export async function playViaDaemon(body: Record<string, unknown>): Promise<DaemonPlayResult> {
  let res: Response;
  try {
    res = await fetch(`${DAEMON_URL}/play`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      reachable: false,
      error: "Ensure Relay Aemond is running on port 9070 on your machine.",
    };
  }

  const { ok, data, error } = await safeParseJson<{ status?: string; error?: string }>(
    res,
    "Daemon returned error status"
  );
  if (ok && data?.status === "launched") return { ok: true };

  return {
    ok: false,
    reachable: true,
    error: cleanErrorMessage(error || data?.error || "Daemon did not confirm the player launched"),
  };
}

/** Show the success/failure toast for a daemon launch of `player`. */
export function toastDaemonPlayResult(player: string, result: DaemonPlayResult, successDescription?: string) {
  const name = player.toUpperCase();
  if (result.ok) {
    toast.success(`Launched ${name} via Local Daemon`, { description: successDescription });
  } else if (!result.reachable) {
    toast.error("Local daemon connection failed", { description: result.error });
  } else {
    toast.error(`Failed to launch ${name}`, { description: result.error });
  }
}
