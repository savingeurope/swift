import { PermissionFlagsBits } from 'discord.js';
import { db } from './db.js';

/** Levels that have a rank role. Everything in between is just a number. */
export const MILESTONES = [1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
export const MAX_LEVEL = 100;
export const DEFAULT_IMAGE_LEVEL = 5;

/** Permissions granted by every rank role at or above the server's image level. */
export const IMAGE_PERMS = [PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];

export const XP_COOLDOWN_MS = 60_000; // one XP award per user per minute
export const XP_MIN = 15;
export const XP_MAX = 25;

// ---------- math ----------

/** XP needed to go from `level` to `level + 1`. */
export const xpToNext = (level) => 5 * level * level + 50 * level + 100;

/** Total XP needed to reach `level` from zero. */
export function totalXpForLevel(level) {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpToNext(l);
  return total;
}

/** { level, xpIntoLevel, xpNeeded } for a total XP amount. xpNeeded is 0 at max level. */
export function levelInfo(totalXp) {
  let level = 0;
  let xp = totalXp;
  while (level < MAX_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level);
    level++;
  }
  return { level, xpIntoLevel: xp, xpNeeded: level < MAX_LEVEL ? xpToNext(level) : 0 };
}

/** Highest milestone at or below `level`, or null below level 1. */
export const milestoneFor = (level) => MILESTONES.findLast((m) => m <= level) ?? null;
export const nextMilestone = (level) => MILESTONES.find((m) => m > level) ?? null;

// ---------- storage ----------

const stmts = {
  getUser: db.prepare('SELECT xp, last_xp_at FROM levels WHERE guild_id = ? AND user_id = ?'),
  setUser: db.prepare(`
    INSERT INTO levels (guild_id, user_id, xp, last_xp_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET xp = excluded.xp, last_xp_at = excluded.last_xp_at`),
  rankOf: db.prepare('SELECT COUNT(*) + 1 AS rank FROM levels WHERE guild_id = ? AND xp > ?'),
  getSettings: db.prepare('SELECT image_level FROM level_settings WHERE guild_id = ?'),
  setSettings: db.prepare(`
    INSERT INTO level_settings (guild_id, image_level) VALUES (?, ?)
    ON CONFLICT (guild_id) DO UPDATE SET image_level = excluded.image_level`),
  getRoles: db.prepare('SELECT level, role_id FROM level_roles WHERE guild_id = ?'),
  setRole: db.prepare(`
    INSERT INTO level_roles (guild_id, level, role_id) VALUES (?, ?, ?)
    ON CONFLICT (guild_id, level) DO UPDATE SET role_id = excluded.role_id`),
};

export const getUserXp = (guildId, userId) => stmts.getUser.get(guildId, userId) ?? { xp: 0, last_xp_at: 0 };
export const setUserXp = (guildId, userId, xp, lastXpAt) => stmts.setUser.run(guildId, userId, xp, lastXpAt);
export const getServerRank = (guildId, xp) => stmts.rankOf.get(guildId, xp).rank;

export const getImageLevel = (guildId) => stmts.getSettings.get(guildId)?.image_level ?? DEFAULT_IMAGE_LEVEL;
export const setImageLevel = (guildId, level) => stmts.setSettings.run(guildId, level);

/** Map of milestone level -> role ID for a server. Empty if /levels setup hasn't run. */
export const getRankRoles = (guildId) =>
  new Map(stmts.getRoles.all(guildId).map((r) => [r.level, r.role_id]));
export const setRankRole = (guildId, level, roleId) => stmts.setRole.run(guildId, level, roleId);

// ---------- roles ----------

/**
 * Gives the member the rank role for their level and removes any other rank roles,
 * so they only ever hold one. Makes no API calls if they already have the right role.
 */
export async function syncRankRole(member, level) {
  const roles = getRankRoles(member.guild.id);
  if (roles.size === 0) return;

  const milestone = milestoneFor(level);
  const targetId = milestone ? roles.get(milestone) : null;
  const target = targetId ? member.guild.roles.cache.get(targetId) : null;

  const toRemove = [...roles.values()].filter((id) => id !== targetId && member.roles.cache.has(id));
  if (toRemove.length) await member.roles.remove(toRemove, 'Level rank changed');
  if (target && !member.roles.cache.has(target.id)) await member.roles.add(target, `Reached level ${level}`);
}
