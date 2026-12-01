import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const commandsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'commands');

/** Imports every file in src/commands that exports `data` and `execute`. */
export async function loadCommands() {
  const commands = new Map();
  const files = readdirSync(commandsDir).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(commandsDir, file)).href);
    if (!mod.data || typeof mod.execute !== 'function') {
      console.warn(`Skipping ${file}: it must export "data" and "execute".`);
      continue;
    }
    commands.set(mod.data.name, mod);
  }
  return commands;
}
