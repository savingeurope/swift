import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import { assertCanModerate, auditReason, notifyUser } from '../lib/moderation.js';

export const data = new SlashCommandBuilder()
  .setName('ban')
  .setDescription('Ban a user (works even if they already left)')
  .addUserOption((o) => o.setName('user').setDescription('User to ban').setRequired(true))
  .addStringOption((o) => o.setName('reason').setDescription('Why they are being banned').setMaxLength(400))
  .addIntegerOption((o) =>
    o
      .setName('delete_messages')
      .setDescription('Delete their recent messages')
      .addChoices(
        { name: "Don't delete any", value: 0 },
        { name: 'Last hour', value: 3_600 },
        { name: 'Last 24 hours', value: 86_400 },
        { name: 'Last 7 days', value: 604_800 },
      ),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const user = interaction.options.getUser('user');
  const member = interaction.options.getMember('user');
  const reason = interaction.options.getString('reason') ?? 'No reason given';
  const deleteMessageSeconds = interaction.options.getInteger('delete_messages') ?? 0;

  assertCanModerate(interaction, member, 'ban');
  if (member && !member.bannable) throw new UserError("I don't have permission to ban that member.");

  const dmed = member
    ? await notifyUser(user, `You were banned from **${interaction.guild.name}**.\nReason: ${reason}`)
    : false;
  await interaction.guild.members.ban(user, { reason: auditReason(interaction, reason), deleteMessageSeconds });

  await interaction.reply(
    `🔨 Banned **${user.username}** | ${reason}${member && !dmed ? ' *(could not DM them)*' : ''}`,
  );
}
