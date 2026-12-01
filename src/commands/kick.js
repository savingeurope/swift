import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import { assertCanModerate, auditReason, notifyUser } from '../lib/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('kick')
  .setDescription('Kick a member from the server')
  .addUserOption((o) => o.setName('user').setDescription('Member to kick').setRequired(true))
  .addStringOption((o) => o.setName('reason').setDescription('Why they are being kicked').setMaxLength(400))
  .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const member = interaction.options.getMember('user');
  const reason = interaction.options.getString('reason') ?? 'No reason given';

  if (!member) throw new UserError('That user is not in this server.');
  assertCanModerate(interaction, member, 'kick');
  if (!member.kickable) throw new UserError("I don't have permission to kick that member.");

  const dmed = await notifyUser(member.user, `You were kicked from **${interaction.guild.name}**.\nReason: ${reason}`);
  await member.kick(auditReason(interaction, reason));

  await interaction.reply(
    `👢 Kicked **${member.user.username}** | ${reason}${dmed ? '' : ' *(could not DM them)*'}`,
  );
}
