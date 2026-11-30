import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DEFAULT_PLAYER_PROTOCOL } from "../lib/constants";
import {
  buildPlayerURL,
  isValidCustomTemplate,
  isValidPlayerProtocol,
  normalizePlayerProtocol,
} from "../lib/players";
import {
  ensureUserSettingsColumns,
  readUserPlayerSettings,
  writeUserPlayerSettings,
} from "../lib/user-settings";

let db: Database;
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "player-settings-test-"));
  db = new Database(join(dir, "test.sqlite"));
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function createLegacyUsersTable(database: Database) {
  database.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO users (username, password) VALUES ('alice', 'hash-a'), ('bob', 'hash-b');
  `);
}

describe("user player settings persistence & migration", () => {
  test("ensureUserSettingsColumns migrates legacy users table idempotently to mpv default", () => {
    createLegacyUsersTable(db);

    expect(DEFAULT_PLAYER_PROTOCOL).toBe("mpv");
    expect(ensureUserSettingsColumns(db)).toBe(true);
    expect(ensureUserSettingsColumns(db)).toBe(false);

    const alice = readUserPlayerSettings(db, 1);
    const bob = readUserPlayerSettings(db, 2);
    expect(alice).toEqual({
      playerProtocol: "mpv",
      customTemplate: "",
    });
    expect(bob).toEqual({
      playerProtocol: "mpv",
      customTemplate: "",
    });
  });

  test("persists player choice per user across simulated re-login", () => {
    createLegacyUsersTable(db);
    ensureUserSettingsColumns(db);

    expect(
      writeUserPlayerSettings(db, 1, {
        playerProtocol: "vlc",
        customTemplate: "",
      })
    ).toBe(true);

    // Bob's preference remains at the mpv default independently of Alice's
    expect(readUserPlayerSettings(db, 1)).toEqual({
      playerProtocol: "vlc",
      customTemplate: "",
    });
    expect(readUserPlayerSettings(db, 2)).toEqual({
      playerProtocol: "mpv",
      customTemplate: "",
    });
  });

  test("persists custom template and preserves it when customTemplate is omitted", () => {
    createLegacyUsersTable(db);
    ensureUserSettingsColumns(db);

    expect(
      writeUserPlayerSettings(db, 1, {
        playerProtocol: "custom",
        customTemplate: "  iina://weblink?url={url}  ",
      })
    ).toBe(true);
    expect(readUserPlayerSettings(db, 1)).toEqual({
      playerProtocol: "custom",
      customTemplate: "iina://weblink?url={url}",
    });

    // Updating only playerProtocol leaves stored customTemplate intact
    expect(
      writeUserPlayerSettings(db, 1, { playerProtocol: "iina" })
    ).toBe(true);
    expect(readUserPlayerSettings(db, 1)).toEqual({
      playerProtocol: "iina",
      customTemplate: "iina://weblink?url={url}",
    });
  });

  test("rejects unknown players and missing users", () => {
    createLegacyUsersTable(db);
    ensureUserSettingsColumns(db);

    expect(
      writeUserPlayerSettings(db, 1, { playerProtocol: "nonexistent" })
    ).toBe(false);
    expect(
      writeUserPlayerSettings(db, 999, { playerProtocol: "mpv" })
    ).toBe(false);
    expect(readUserPlayerSettings(db, 999)).toBeNull();

    // Corrupt DB value still normalizes cleanly on read
    db.query("UPDATE users SET player_protocol = 'broken' WHERE id = 1").run();
    expect(readUserPlayerSettings(db, 1)?.playerProtocol).toBe(
      DEFAULT_PLAYER_PROTOCOL
    );
  });
});

describe("player validation and URL building", () => {
  test("validates and normalizes player protocols", () => {
    expect(isValidPlayerProtocol("mpv")).toBe(true);
    expect(isValidPlayerProtocol("vlc")).toBe(true);
    expect(isValidPlayerProtocol("custom")).toBe(true);
    expect(isValidPlayerProtocol("unknown")).toBe(false);

    expect(normalizePlayerProtocol("iina")).toBe("iina");
    expect(normalizePlayerProtocol("unknown")).toBe(DEFAULT_PLAYER_PROTOCOL);
    expect(normalizePlayerProtocol(null)).toBe(DEFAULT_PLAYER_PROTOCOL);
  });

  test("validates custom URL templates and rejects dangerous schemes", () => {
    expect(isValidCustomTemplate("potplayer://{url}")).toBe(true);
    expect(isValidCustomTemplate("my-player://open?u={url}")).toBe(true);
    expect(isValidCustomTemplate("")).toBe(false);
    expect(isValidCustomTemplate("potplayer://no-placeholder")).toBe(false);
    expect(isValidCustomTemplate("not-a-scheme/{url}")).toBe(false);
    expect(isValidCustomTemplate("javascript:alert({url})")).toBe(false);
    expect(isValidCustomTemplate("data:text/html,{url}")).toBe(false);
    expect(isValidCustomTemplate("vbscript:{url}")).toBe(false);
  });

  test("buildPlayerURL substitutes encoded URL for custom templates", () => {
    const stream = "https://cdn.example.com/movie.mkv?token=a&b=1";
    expect(buildPlayerURL("custom", stream, "mpv://{url}")).toBe(
      `mpv://${encodeURIComponent(stream)}`
    );
    expect(buildPlayerURL("custom", stream, "")).toBe(stream);
  });
});
