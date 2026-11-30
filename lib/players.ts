import { DEFAULT_PLAYER_PROTOCOL, PLAYERS } from "./constants";

const DISALLOWED_SCHEMES = /^(javascript|data|vbscript):/i;
const PROTOCOL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;

export function isValidPlayerProtocol(playerProtocol: string): boolean {
  return PLAYERS.some((p) => p.id === playerProtocol);
}

export function normalizePlayerProtocol(playerProtocol?: string | null): string {
  if (playerProtocol && isValidPlayerProtocol(playerProtocol)) {
    return playerProtocol;
  }
  return DEFAULT_PLAYER_PROTOCOL;
}

export function isValidCustomTemplate(template: string): boolean {
  const trimmed = template.trim();
  if (!trimmed || !trimmed.includes("{url}")) return false;
  if (DISALLOWED_SCHEMES.test(trimmed)) return false;
  return PROTOCOL_SCHEME_RE.test(trimmed);
}

export function buildPlayerURL(
  playerProtocol: string,
  streamURL: string,
  customTemplate?: string
): string {
  const player = PLAYERS.find((p) => p.id === playerProtocol);

  if (!player) return streamURL;

  // Custom player: use user-provided template
  if (playerProtocol === "custom") {
    if (!customTemplate) return streamURL;
    const encoded = encodeURIComponent(streamURL);
    return customTemplate.replaceAll("{url}", encoded);
  }

  if (!player.urlTemplate) return streamURL;

  // mpv-handler uses base64-encoded URL
  if (playerProtocol === "mpv") {
    const base64 = btoa(streamURL);
    return player.urlTemplate.replaceAll("{base64url}", base64);
  }

  // Most players: encode the full stream URL
  const encoded = encodeURIComponent(streamURL);
  return player.urlTemplate.replaceAll("{url}", encoded);
}

export { PLAYERS };
