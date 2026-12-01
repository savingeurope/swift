import { InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';

const MAX = 500;
const FOURTEEN_DAYS = 14 * 86_400_000;
const MAX_SCAN_BATCHES = 30; // stop after scanning 3000 messages when filtering

export const data = new SlashCommandBuilder()
  .setName('purge')
  .setDescription(`Bulk delete up to ${MAX} recent messages in this channel`)
  .addIntegerOption((o) =>
    o.setName('count').setDescription(`How many messages to delete (1-${MAX})`).setRequired(true).setMinValue(1).setMaxValue(MAX),
  )
  .addUserOption((o) => o.setName('user').setDescription('Only delete messages from this user'))
  .addBooleanOption((o) => o.setName('bots_only').setDescription('Only delete messages from bots'))
  .addStringOption((o) => o.setName('contains').setDescription('Only delete messages containing this text').setMaxLength(100))
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const count = interaction.options.getInteger('count');
  const user = interaction.options.getUser('user');
  const botsOnly = interaction.options.getBoolean('bots_only') ?? false;
  const contains = interaction.options.getString('contains')?.toLowerCase();

  const channel = interaction.channel ?? (await interaction.client.channels.fetch(interaction.channelId));
  if (!channel || typeof channel.bulkDelete !== 'function') {
    throw new UserError("Messages can't be purged in this channel.");
  }
  const perms = channel.permissionsFor(interaction.guild.members.me);
  if (!perms?.has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory])) {
    throw new UserError('I need **Manage Messages** and **Read Message History** in this channel.');
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const matches = (m) =>
    !m.pinned &&
    (!user || m.author.id === user.id) &&
    (!botsOnly || m.author.bot) &&
    (!contains || m.content.toLowerCase().includes(contains));

  let deleted = 0;
  let hitOldMessages = false;
  let before;

  for (let batch = 0; batch < MAX_SCAN_BATCHES && deleted < count; batch++) {
    const messages = await channel.messages.fetch({ limit: 100, before });
    if (messages.size === 0) break;
    before = messages.last().id;

    const cutoff = Date.now() - FOURTEEN_DAYS + 60_000; // 1 minute safety margin
    const recent = [...messages.values()].filter((m) => m.createdTimestamp > cutoff);
    if (recent.length < messages.size) hitOldMessages = true;

    const toDelete = recent.filter(matches).slice(0, count - deleted);
    if (toDelete.length === 1) {
      await toDelete[0].delete();
      deleted += 1;
    } else if (toDelete.length > 1) {
      const result = await channel.bulkDelete(toDelete.map((m) => m.id), true);
      deleted += result.size;
    }

    // Everything after this batch is even older, and bulk delete can't touch it.
    if (hitOldMessages) break;
  }

  let reply = `🗑️ Deleted **${deleted}** message${deleted === 1 ? '' : 's'}.`;
  if (deleted < count && hitOldMessages) {
    reply += '\nStopped at messages older than 14 days. Discord does not allow bulk deleting those.';
  } else if (deleted < count) {
    reply += '\nNo more matching messages found.';
  }
  await interaction.editReply(reply);
}
