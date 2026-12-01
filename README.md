# swift

An all-in-one Discord bot built with discord.js.

## Commands

| Command | What it does |
| --- | --- |
| `/convert image` | GIF or image to PNG (first frame) |
| `/convert gif` | Image to GIF |
| `/convert caption` | Meme caption above an image or GIF, optional GIF output |
| `/convert speechbubble` | Speech bubble on top of an image or GIF (cutout or white, tail left or right), optional GIF output |
| `/kick` | Kick a member |
| `/ban` | Ban a user, optionally deleting their recent messages |
| `/softban` | Ban and unban to wipe 1–7 days of messages |
| `/timeout` / `/untimeout` | Time out a member (`10m`, `2h`, `1d12h`, max 28d) |
| `/purge` | Delete up to 500 messages, optionally filtered by user, bots or text |
| `/rank` | Show a member's level, progress, rank and whether images are unlocked |
| `/levels setup` | Create the rank roles and choose which rank unlocks images |
| `/levels set` | Set a member's level manually |

Mod commands check role order, DM the user before acting, and put the moderator's name in the audit log.

## Leveling

- Members earn 15–25 XP for chatting, at most once a minute, so spamming doesn't help.
- Level-ups are silent: no announcement channel, no pings. The member's rank role just changes.
- Levels go from 0 to 100, but rank roles exist only at **1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100**. Members hold only their current rank role.
- Every rank role at or above the image level (default **Level 5**, about an hour of active chatting) has **Attach Files** and **Embed Links**. For that to matter, @everyone must not have those permissions. `/levels setup restrict_everyone:True` removes them for you.
- Data is stored in `data/swift.db` (SQLite).

## Setup

1. Install [Node.js](https://nodejs.org) 22.13 or newer (LTS recommended).
2. Create an application at <https://discord.com/developers/applications>, add a bot, and copy its token and the application ID.
3. Invite the bot with the `bot` and `applications.commands` scopes and these permissions: Kick Members, Ban Members, Moderate Members, Manage Roles, Manage Messages, Read Message History, Send Messages, Attach Files, Embed Links. Then drag the bot's role above the rank roles (and above anyone it should be able to moderate).
4. Configure and run:

```powershell
npm install
Copy-Item .env.example .env   # then fill in DISCORD_TOKEN, CLIENT_ID and optionally GUILD_ID
npm run deploy                # register slash commands (re-run after changing commands)
npm start
```

Set `GUILD_ID` to your test server while developing so command changes show up instantly.

## Adding a command

Create a file in `src/commands/` that exports `data` (a `SlashCommandBuilder`) and `execute(interaction)`. It's picked up automatically. Throw `UserError` from `src/lib/errors.js` to show a friendly error message to the user.
