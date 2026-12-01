// SQLite storage using Node's built-in driver (Node 22.13+), so there's nothing extra to install.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'swift.db'));

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS levels (
    guild_id   TEXT    NOT NULL,
    user_id    TEXT    NOT NULL,
    xp         INTEGER NOT NULL DEFAULT 0,
    last_xp_at INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS level_settings (
    guild_id    TEXT    PRIMARY KEY,
    image_level INTEGER NOT NULL DEFAULT 5
  );

  CREATE TABLE IF NOT EXISTS level_roles (
    guild_id TEXT    NOT NULL,
    level    INTEGER NOT NULL,
    role_id  TEXT    NOT NULL,
    PRIMARY KEY (guild_id, level)
  );
`);
