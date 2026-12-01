import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import { assertCanModerate, auditReason, notifyUser } from '../lib/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('softban')
  .setDescription('Ban and instantly unban a user to wipe their recent messages')
  .addUserOption((o) => o.setName('user').setDescription('User to softban').setRequired(true))
  .addIntegerOption((o) =>
    o
      .setName('delete_days')
      .setDescription('How many days of messages to delete (default 1)')
      .setMinValue(1)
      .setMaxValue(7),
  )
  .addStringOption((o) => o.setName('reason').setDescription('Why they are being softbanned').setMaxLength(400))
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const member = interaction.options.getMember('user');
  const days = interaction.options.getInteger('delete_days') ?? 1;
  const reason = interaction.options.getString('reason') ?? 'No reason given';

  assertCanModerate(interaction, member, 'softban');
  if (member && !member.bannable) throw new UserError("I don't have permission to ban that member.");

  const dmed = member
    ? await notifyUser(
        user,
        `You were removed from **${interaction.guild.name}** and your recent messages were deleted. You can rejoin.\nReason: ${reason}`,
      )
    : false;

  const audit = auditReason(interaction, `softban: ${reason}`);
  await interaction.guild.members.ban(user, { reason: audit, deleteMessageSeconds: days * 86_400 });

  try {
    await interaction.guild.members.unban(user, audit);
  } catch (err) {
    console.error('Softban unban failed:', err);
    throw new UserError(`Banned **${user.username}**, but unbanning failed. Unban them manually.`);
  }

  await interaction.reply(
    `🧹 Softbanned **${user.username}** (deleted ${days}d of messages) | ${reason}${member && !dmed ? ' *(could not DM them)*' : ''}`,
  );
}
