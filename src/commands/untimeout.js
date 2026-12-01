import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import { assertCanModerate, auditReason } from '../lib/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('untimeout')
  .setDescription("Remove a member's timeout")
  .addUserOption((o) => o.setName('user').setDescription('Member to un-timeout').setRequired(true))
  .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(400))
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const member = interaction.options.getMember('user');
  const reason = interaction.options.getString('reason') ?? 'No reason given';

  if (!member) throw new UserError('That user is not in this server.');
  if (!member.isCommunicationDisabled()) throw new UserError(`**${member.user.username}** isn't timed out.`);
  assertCanModerate(interaction, member, 'un-timeout');
  if (!member.moderatable) throw new UserError("I don't have permission to change that member's timeout.");

  await member.timeout(null, auditReason(interaction, reason));
  await interaction.reply(`🔊 Removed timeout from **${member.user.username}**.`);
}
