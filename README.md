# Claude Usage Astro

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-room.gif" width="330" alt="Agents tab, recorded from real subagent runs: agents walk into an isometric room and type at the desk while their cards in the Crew roster light up, then earn XP and walk out when they finish" />
</p>

**See which Claude Code subagents are running, right now, without leaving VS Code.** Your session, weekly and context usage sit in the same panel and in the status bar.

Read-only, hook-free, local. Nothing to configure.

> Unofficial community extension. Not affiliated with Anthropic.

## Why Claude Usage Astro

- **Agents you can see.** Every subagent is a pixel character that walks into the room when it is invoked.
- **Live limits.** Session, weekly and Fable usage, the same numbers as Claude Code's own usage dialog.
- **Where your tokens went.** Today by hour, the last seven days, and the week by project, model, agent and session.
- **Nothing to set up.** Reads what Claude Code already writes to disk. No hooks, no API key, no extra requests.
- **Something to spend them on.** Tokens earn credits for a mine, a coin market and a few card and machine games.

## Agents

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-room.png" width="290" alt="The room at rest, with the full Crew roster showing every agent and its level" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-running.png" width="290" alt="A different room theme with the roster folded into a compact now-running strip" />
</p>

- **Who is running.** A character in the room, not a log line. Parallel calls stand side by side.
- **What it cost.** Tokens, tool calls and duration of every finished run.
- **Stuck or not.** A run far past its usual time turns amber.
- **Levels.** Finished work earns XP. Your past runs are counted on first launch.
- **Rooms.** Pick a room from a thumbnail grid. Fold the Crew into a one-line "now running" strip.
- **Built-ins too.** Explore, Plan and general-purpose show up, labelled as Claude Code's own.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-crew-card.png" width="300" alt="Hovering a character shows a crew card with its level, XP progress, lifetime tasks, tokens and active time" />
</p>
<p align="center"><sub>Hover a character for its crew card.</sub></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-appearance-human.png" width="250" alt="Per-agent settings with a nickname, role, model dropdown and the human character picker" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-appearance-monster.png" width="250" alt="The same settings sheet showing the monster character picker" />
</p>
<p align="center"><sub>Give each agent a nickname, a role, a character and a model. The model is written to its <code>.claude/agents/*.md</code>.</sub></p>

## Usage panel

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/usage-panel.png" width="330" alt="Usage panel with weekly, Fable and context meters, a usage ring, Claude mascot and today's stat tiles" />
</p>

- **Session (5h), Weekly (7d), Fable (7d).** Live, with reset countdowns.
- **Context window.** How full the conversation in this workspace is.
- **Today.** Tokens and requests, with a `+N k` after each response, and a bar per hour.
- **Last 7 days.** One bar per day.
- **Limit forecast.** When a limit will run out before it resets: `wall ~18h · 4× too fast`.
- **Burn-rate warning.** When one request spends far more than today's average.
- **Status bar.** `5h 54% · wk 46%`, red near the limit.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-idle.gif" width="76" alt="idle Claude" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-working.gif" width="76" alt="working Claude" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-despair.gif" width="76" alt="despairing Claude" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-stunned.gif" width="76" alt="stunned Claude" />
</p>
<p align="center"><sub>Claude reads your session usage: calm, heads-down, unravelling, flat-out.</sub></p>

## Weekly details and recap

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/weekly-details.png" width="300" alt="Weekly details: this PC's share of the account percentage, then tokens and requests, a seven-day bar chart with subagents stacked, and folds for project, model, agent and session" />
</p>

- **Details.** Press it on the Weekly meter: seven days by project, model, agent and session.
- **Weekly Recap.** When a week ends, Claude hands you a one-page recap of it, hour by hour.
- **One account, several PCs.** Turn on **Share** and every PC on the account that agreed shows its share of the weekly %. Off until you agree. See [privacy](#how-it-works-and-privacy).

## Credits, the mine and games

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mine.png" width="290" alt="The mine: a Claude swinging a glowing pickaxe at the rock face, the depth in metres above it and the bag of gems with a Sell button below" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/market-coin.png" width="290" alt="Coin Market: a candle chart for one coin, the position's profit and an amount box" />
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/blackjack-table.png" width="290" alt="Blackjack: a Claude dealer, a pixel player and cards on dark green felt" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/slots-reels.png" width="290" alt="Slots: three reels stopped with the paying line lit" />
</p>

- **Credits.** One per 10K tokens, weighted like API prices. Past sessions count once on first run.
- **The mine.** Your tokens dig it. Nothing is wagered. Sell the gems you find.
- **Coin Market.** Coins on a candle chart. Nothing you do moves a price.
- **Games.** Blackjack, High-Low, Slots and Wheel. Every pay table returns 96 to 97%, counted exactly.
- **Shop.** Which Claude shows at each level of load, and panel themes (Forest, Deep Field).
- **Just for fun.** Credits cannot be bought and are worth nothing outside the panel. Hide it all from the settings gear.

## How it works and privacy

- **Local.** Everything is read from Claude Code's folder: `~/.claude`, or `CLAUDE_CONFIG_DIR`, or the `claudeUsage.configDir` setting.
- **Agents, tokens, context.** Parsed from your local transcripts, only what was appended since the last read.
- **Limits.** Taken from Claude Code's own usage check in the same process, so no extra requests. If that goes quiet, the extension asks `api.anthropic.com/api/oauth/usage` itself.
- **Your token** goes only to `api.anthropic.com`.
- **No telemetry.** No server of ours, unless you turn on sharing.
- **Sharing (off until you agree).** Asked once per Claude account, and never if VS Code telemetry is off. Every 5 minutes it sends `saegimai.up.railway.app` your display name, plan type, the account's weekly %, and this PC's tokens and API-price equivalent per model. The server keeps one snapshot an hour for the week. Never prompts, files, project names, session titles or tokens. Adding your figures to a published aggregate is asked separately. Stop any time under Weekly > Details or with `claudeUsage.team.share`.
- **Open code.** Plain JavaScript with no build step, so the `.vsix` is the repo.

The usage endpoint and the transcript format are undocumented and may change. If they do, some numbers may stop updating until the extension is updated.

## Getting started

1. Install.
2. Open the **Explorer** sidebar. The **Claude Usage** panel has **Usage** and **Agents** tabs.
3. Optional: drag the panel to the right side bar or the bottom panel.

Agents appear for any `.claude/agents/*.md` in the workspace or in `~/.claude/agents/`.

## Requirements

- Claude Code (CLI or VS Code extension), signed in with a Claude account.
- macOS, Linux or Windows.

## License

Code: MIT. See [LICENSE](LICENSE).

The pixel art is licensed third-party artwork and is **not** covered by MIT. It is for use within this extension only. See the notice in [LICENSE](LICENSE).
