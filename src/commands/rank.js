import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import {
  getImageLevel,
  getServerRank,
  getUserXp,
  levelInfo,
  MAX_LEVEL,
  milestoneFor,
  MILESTONES,
  nextMilestone,
  totalXpForLevel,
} from '../lib/levels.js';

export const data = new SlashCommandBuilder()
  .setName('rank')
  .setDescription("Show your level, or someone else's")
  .addUserOption((o) => o.setName('user').setDescription('Whose rank to show'))
  .setContexts(InteractionContextType.Guild);

function progressBar(current, total, size = 14) {
  const filled = total ? Math.round((current / total) * size) : size;
  return '▰'.repeat(filled) + '▱'.repeat(size - filled);
}

export async function execute(interaction) {
  const user = interaction.options.getUser('user') ?? interaction.user;
  if (user.bot) throw new UserError("Bots don't earn XP.");

  const guildId = interaction.guildId;
  const { xp } = getUserXp(guildId, user.id);
  const { level, xpIntoLevel, xpNeeded } = levelInfo(xp);
  const imageLevel = getImageLevel(guildId);
  const current = milestoneFor(level);
  const next = nextMilestone(level);

  // Rank ladder: reached ranks in bold, the image unlock marked with 🖼️.
  const ladder = MILESTONES.map((m) => {
    const label = `${m}${m === imageLevel ? '🖼️' : ''}`;
    return m <= level ? `**${label}**` : label;
  }).join(' · ');

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setAuthor({ name: user.displayName ?? user.username, iconURL: user.displayAvatarURL() })
    .addFields(
      { name: 'Level', value: `${level}`, inline: true },
      { name: 'Rank', value: current ? `Level ${current}` : 'None yet', inline: true },
      { name: 'Server position', value: xp > 0 ? `#${getServerRank(guildId, xp)}` : 'Unranked', inline: true },
      {
        name: level < MAX_LEVEL ? `Progress to level ${level + 1}` : 'Progress',
        value: level < MAX_LEVEL ? `${progressBar(xpIntoLevel, xpNeeded)} ${xpIntoLevel} / ${xpNeeded} XP` : 'Max level reached',
      },
      {
        name: 'Next rank',
        value: next ? `Level ${next} (${(totalXpForLevel(next) - xp).toLocaleString()} XP to go)` : 'All ranks reached',
        inline: true,
      },
      {
        name: 'Images',
        value: level >= imageLevel ? 'Unlocked' : `Unlocks at level ${imageLevel}`,
        inline: true,
      },
      { name: 'Ranks', value: ladder },
    );

  await interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
}
