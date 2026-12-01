import { UserError } from './errors.js';

/**
 * Throws a UserError if the moderator (or the bot) isn't allowed to act on `target`.
 * `target` is a GuildMember; pass null for users who aren't in the server.
 */
export function assertCanModerate(interaction, target, action) {
  if (!target) return;
  const { guild, user, client } = interaction;

  if (target.id === user.id) throw new UserError(`You can't ${action} yourself.`);
  if (target.id === client.user.id) throw new UserError(`I can't ${action} myself.`);
  if (target.id === guild.ownerId) throw new UserError(`You can't ${action} the server owner.`);

  const moderator = interaction.member;
  if (user.id !== guild.ownerId && moderator.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    throw new UserError(`You can't ${action} someone whose top role is equal to or higher than yours.`);
  }

  const me = guild.members.me;
  if (me.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    throw new UserError(`My top role is too low to ${action} that user. Move my role above theirs.`);
  }
}

/** Best-effort DM to the user before they're actioned. Never throws. */
export async function notifyUser(user, text) {
  try {
    await user.send(text);
    return true;
  } catch {
    return false; // DMs closed or no shared server
  }
}

export function auditReason(interaction, reason) {
  return `${interaction.user.username}: ${reason}`.slice(0, 512);
}
