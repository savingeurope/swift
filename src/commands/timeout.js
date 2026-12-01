import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder, time, TimestampStyles } from 'discord.js';
import { formatDuration, parseDuration } from '../lib/duration.js';
import { UserError } from '../lib/errors.js';
import { assertCanModerate, auditReason, notifyUser } from '../lib/moderation.js';

const MAX_TIMEOUT = 28 * 86_400_000; // Discord's limit

export const data = new SlashCommandBuilder()
  .setName('timeout')
  .setDescription('Time out a member so they cannot talk or react')
  .addUserOption((o) => o.setName('user').setDescription('Member to time out').setRequired(true))
  .addStringOption((o) =>
    o.setName('duration').setDescription('e.g. 10m, 2h, 1d12h (max 28d)').setRequired(true).setMaxLength(20),
  )
  .addStringOption((o) => o.setName('reason').setDescription('Why they are being timed out').setMaxLength(400))
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const member = interaction.options.getMember('user');
  const input = interaction.options.getString('duration');
  const reason = interaction.options.getString('reason') ?? 'No reason given';

  const ms = parseDuration(input);
  if (!ms) throw new UserError(`"${input}" isn't a valid duration. Try something like \`10m\`, \`2h\` or \`1d12h\`.`);
  if (ms > MAX_TIMEOUT) throw new UserError('Timeouts can be at most 28 days.');

  if (!member) throw new UserError('That user is not in this server.');
  assertCanModerate(interaction, member, 'time out');
  if (!member.moderatable) throw new UserError("I don't have permission to time out that member.");

  await member.timeout(ms, auditReason(interaction, reason));
  const until = new Date(Date.now() + ms);
  await notifyUser(
    member.user,
    `You were timed out in **${interaction.guild.name}** for ${formatDuration(ms)}.\nReason: ${reason}`,
  );

  await interaction.reply(
    `🔇 Timed out **${member.user.username}** for ${formatDuration(ms)} (ends ${time(until, TimestampStyles.RelativeTime)}) | ${reason}`,
  );
}
