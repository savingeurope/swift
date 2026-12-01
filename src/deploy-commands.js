// Registers slash commands with Discord. Run with `npm run deploy` after adding or changing a command.
import { REST, Routes } from 'discord.js';
import { loadCommands } from './loader.js';

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error('DISCORD_TOKEN and CLIENT_ID must be set in .env');
  process.exit(1);
}

const commands = await loadCommands();
const body = [...commands.values()].map((c) => c.data.toJSON());

const rest = new REST().setToken(DISCORD_TOKEN);
const route = GUILD_ID
  ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
  : Routes.applicationCommands(CLIENT_ID);

await rest.put(route, { body });
console.log(`Registered ${body.length} commands ${GUILD_ID ? `in server ${GUILD_ID}` : 'globally'}.`);
