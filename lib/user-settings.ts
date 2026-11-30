import { DEFAULT_PLAYER_PROTOCOL } from "./constants";
import { isValidPlayerProtocol, normalizePlayerProtocol } from "./players";

export interface UserPlayerSettings {
  playerProtocol: string;
  customTemplate: string;
}

export interface SqliteStatement {
  run(...args: (string | number | bigint | boolean | Uint8Array | null)[]): unknown;
  all(...args: (string | number | bigint | boolean | Uint8Array | null)[]): unknown[];
  get(...args: (string | number | bigint | boolean | Uint8Array | null)[]): unknown;
}

export interface SqliteLike {
  query(sql: string): SqliteStatement;
}

interface UserSettingsRow {
  player_protocol: string | null;
  custom_player_template: string | null;
}

/** Idempotently adds player preference columns to existing users tables. */
export function ensureUserSettingsColumns(database: SqliteLike): boolean {
  const columns = (
    database.query("PRAGMA table_info(users)").all() as { name: string }[]
  ).map((c) => c.name);

  let migrated = false;
  if (!columns.includes("player_protocol")) {
    database
      .query(
        `ALTER TABLE users ADD COLUMN player_protocol TEXT NOT NULL DEFAULT '${DEFAULT_PLAYER_PROTOCOL}'`
      )
      .run();
    migrated = true;
  }
  if (!columns.includes("custom_player_template")) {
    database
      .query("ALTER TABLE users ADD COLUMN custom_player_template TEXT")
      .run();
    migrated = true;
  }
  return migrated;
}

/** Reads a user's persisted player settings, normalizing unknown values to the default. */
export function readUserPlayerSettings(
  database: SqliteLike,
  userId: number
): UserPlayerSettings | null {
  const row = database
    .query(
      "SELECT player_protocol, custom_player_template FROM users WHERE id = ?"
    )
    .get(userId) as UserSettingsRow | null | undefined;

  if (!row) return null;

  return {
    playerProtocol: normalizePlayerProtocol(row.player_protocol),
    customTemplate: row.custom_player_template ?? "",
  };
}

/** Persists a user's player preference (and optional custom URL template) to SQLite. */
export function writeUserPlayerSettings(
  database: SqliteLike,
  userId: number,
  settings: { playerProtocol: string; customTemplate?: string | null }
): boolean {
  if (!isValidPlayerProtocol(settings.playerProtocol)) {
    return false;
  }

  if (settings.customTemplate !== undefined) {
    const normalizedTemplate = settings.customTemplate?.trim() || null;
    const result = database
      .query(
        "UPDATE users SET player_protocol = ?, custom_player_template = ? WHERE id = ?"
      )
      .run(settings.playerProtocol, normalizedTemplate, userId) as
      | { changes?: number }
      | undefined;
    return (result?.changes ?? 0) > 0;
  }

  const result = database
    .query("UPDATE users SET player_protocol = ? WHERE id = ?")
    .run(settings.playerProtocol, userId) as { changes?: number } | undefined;
  return (result?.changes ?? 0) > 0;
}
