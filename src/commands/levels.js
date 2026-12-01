import { InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { UserError } from '../lib/errors.js';
import {
  DEFAULT_IMAGE_LEVEL,
  getImageLevel,
  getRankRoles,
  getUserXp,
  IMAGE_PERMS,
  MAX_LEVEL,
  MILESTONES,
  setImageLevel,
  setRankRole,
  setUserXp,
  syncRankRole,
  totalXpForLevel,
} from '../lib/levels.js';

export const data = new SlashCommandBuilder()
  .setName('levels')
  .setDescription('Manage the leveling system')
  .addSubcommand((s) =>
    s
      .setName('setup')
      .setDescription('Create or update the rank roles (safe to run again)')
      .addIntegerOption((o) =>
        o
          .setName('image_level')
          .setDescription(`Rank that unlocks sending images (default ${DEFAULT_IMAGE_LEVEL})`)
          .addChoices(...MILESTONES.map((m) => ({ name: `Level ${m}`, value: m }))),
      )
      .addBooleanOption((o) =>
        o
          .setName('restrict_everyone')
          .setDescription('Also remove Attach Files and Embed Links from @everyone so the unlock means something'),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName('set')
      .setDescription("Set a member's level")
      .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
      .addIntegerOption((o) =>
        o.setName('level').setDescription(`Level (0-${MAX_LEVEL})`).setRequired(true).setMinValue(0).setMaxValue(MAX_LEVEL),
      ),
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
  .setContexts(InteractionContextType.Guild);

export async function execute(interaction) {
  const sub = interaction.options.getSubcommand();
  if (sub === 'setup') return setup(interaction);
  if (sub === 'set') return setLevel(interaction);
}

async function setup(interaction) {
  const { guild } = interaction;
  const me = guild.members.me;
  const imageLevel = interaction.options.getInteger('image_level') ?? getImageLevel(guild.id);
  const restrictEveryone = interaction.options.getBoolean('restrict_everyone') ?? false;

  if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
    throw new UserError('I need the **Manage Roles** permission.');
  }
  if (!me.permissions.has(IMAGE_PERMS)) {
    throw new UserError('I need **Attach Files** and **Embed Links** myself before I can give them to rank roles.');
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const existing = getRankRoles(guild.id);
  let created = 0;
  let updated = 0;
  const problems = [];

  // Highest first: new roles go to the bottom, so this leaves Level 1 lowest and Level 100 highest.
  for (const level of [...MILESTONES].reverse()) {
    const permissions = level >= imageLevel ? IMAGE_PERMS : [];
    const role = existing.has(level) ? guild.roles.cache.get(existing.get(level)) : null;

    if (!role) {
      const newRole = await guild.roles.create({
        name: `Level ${level}`,
        permissions,
        reason: 'Leveling setup',
      });
      setRankRole(guild.id, level, newRole.id);
      created++;
    } else if (!role.editable) {
      problems.push(`**${role.name}** is above my top role, so I can't edit or assign it.`);
    } else if (!role.permissions.equals(permissions)) {
      await role.setPermissions(permissions, 'Leveling setup: image unlock level changed');
      updated++;
    }
  }
  setImageLevel(guild.id, imageLevel);

  const everyone = guild.roles.everyone;
  if (restrictEveryone && everyone.permissions.any(IMAGE_PERMS)) {
    await everyone.setPermissions(everyone.permissions.remove(IMAGE_PERMS), 'Leveling setup: images unlock with rank');
  }

  const lines = [
    `✅ Rank roles ready (${created} created, ${updated} updated). Images unlock at **Level ${imageLevel}**.`,
    'Members level up silently by chatting and get their rank role automatically.',
  ];
  if (!restrictEveryone && everyone.permissions.any(IMAGE_PERMS)) {
    lines.push(
      '⚠️ @everyone can already send images, so the unlock does nothing yet. Run this again with `restrict_everyone: True`, or remove **Attach Files** and **Embed Links** from @everyone yourself.',
    );
  }
  lines.push(
    "ℹ️ Channel permission overrides that allow images for @everyone or other roles will still let people post them. Check channels where that's set.",
  );
  lines.push(...problems.map((p) => `⚠️ ${p}`));

  await interaction.editReply(lines.join('\n'));
}

async function setLevel(interaction) {
  const member = interaction.options.getMember('user');
  const level = interaction.options.getInteger('level');
  if (!member) throw new UserError('That user is not in this server.');
  if (member.user.bot) throw new UserError("Bots don't earn XP.");

  const { last_xp_at: lastXpAt } = getUserXp(interaction.guildId, member.id);
  setUserXp(interaction.guildId, member.id, totalXpForLevel(level), lastXpAt);

  let note = '';
  try {
    await syncRankRole(member, level);
  } catch {
    note = "\n⚠️ I couldn't update their rank role. Check that my role is above the rank roles.";
  }

  await interaction.reply({
    content: `Set **${member.user.username}** to level ${level}.${note}`,
    flags: MessageFlags.Ephemeral,
  });
}
