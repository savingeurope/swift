// Awards XP for chatting. Level-ups are silent: no messages, no pings, just the rank role changing.
import { Events } from 'discord.js';
import { getUserXp, levelInfo, setUserXp, syncRankRole, XP_COOLDOWN_MS, XP_MAX, XP_MIN } from '../lib/levels.js';

export function registerLeveling(client) {
  client.on(Events.MessageCreate, async (message) => {
    if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;

    const guildId = message.guildId;
    const userId = message.author.id;
    const now = Date.now();

    const { xp, last_xp_at: lastXpAt } = getUserXp(guildId, userId);
    if (now - lastXpAt < XP_COOLDOWN_MS) return;

    const gained = XP_MIN + Math.floor(Math.random() * (XP_MAX - XP_MIN + 1));
    const newXp = xp + gained;
    setUserXp(guildId, userId, newXp, now);

    try {
      const member = message.member ?? (await message.guild.members.fetch(userId));
      await syncRankRole(member, levelInfo(newXp).level);
    } catch (err) {
      console.warn(`Couldn't update rank role for ${userId} in ${guildId}:`, err.message);
    }
  });
}
