import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { registerLeveling } from './features/leveling.js';
import { loadCommands } from './loader.js';
import { UserError } from './lib/errors.js';

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// GuildMessages is only used to count messages for XP. Message text isn't needed, so no privileged intents.
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
const commands = await loadCommands();
registerLeveling(client);

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.username} with ${commands.size} commands.`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (err) {
    const friendly = err instanceof UserError;
    if (!friendly) console.error(`/${interaction.commandName} failed:`, err);

    const reply = {
      content: friendly ? `❌ ${err.message}` : '❌ Something went wrong running that command.',
      flags: MessageFlags.Ephemeral,
    };
    try {
      if (interaction.deferred && !interaction.replied) {
        // A deferred public reply can't become ephemeral, so edit it instead.
        await interaction.editReply({ content: reply.content, files: [] });
      } else if (interaction.replied) {
        await interaction.followUp(reply);
      } else {
        await interaction.reply(reply);
      }
    } catch {
      // Interaction expired or channel gone; nothing else to do.
    }
  }
});

await client.login(process.env.DISCORD_TOKEN);
