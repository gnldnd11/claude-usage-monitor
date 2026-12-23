# Claude Usage Astro

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-room.gif" width="330" alt="Agents tab, recorded from real subagent runs: agents walk into an isometric room and type at the desk while their cards in the Crew roster light up, then earn XP and walk out when they finish" />
</p>

**See which Claude Code subagents are running, right now, without leaving VS Code.** Your session, weekly and context usage sit in the same panel and in the status bar.

Read-only, hook-free, local. Nothing to configure.

> Unofficial community extension. Not affiliated with Anthropic.

## Watch your agents work

Every subagent is a pixel character. It walks in when Claude Code calls it, types while it runs, and walks out with XP when it is done. Parallel calls stand side by side, and a run far past its usual time turns amber.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-crew-card.png" width="300" alt="Hovering a character shows a crew card with its level, XP progress, lifetime tasks, tokens and active time" />
</p>
<p align="center"><sub>Hover a character for its crew card.</sub></p>

## Know your limits before you hit them

Session (5h), Weekly (7d) and Fable (7d), the same numbers as Claude Code's own usage dialog, with reset countdowns. If you are on pace to run out before a reset, the panel says so: `wall ~18h · 4× too fast`. The status bar keeps `5h 54% · wk 46%` in view and turns red near the limit. While Claude Code is answering, Claude types along on a laptop.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/usage-panel.gif" width="330" alt="Usage tab, recorded from this machine's readings: weekly, Fable and context meters, a usage ring, today's tiles, tokens by hour and by day, and Claude typing on a laptop below" />
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-float.gif" width="70" alt="Quiet: Claude floating in a spacesuit" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-coding.gif" width="70" alt="Typing: Claude on a laptop" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-snowball.gif" width="70" alt="Working: Claude rolling a growing snowball" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-dozing.gif" width="70" alt="Burning: Claude dozing off on the laptop" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mascot-stunned.gif" width="70" alt="Spent: Claude flat out" />
</p>
<p align="center"><sub>Claude shows how hard Claude Code is working: quiet, typing, working, burning, spent.</sub></p>

## See where the week went

Press **Details** on the Weekly meter for seven days by project, model, agent and session. When a week ends, Claude hands you a one-page recap of it, hour by hour.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/weekly-details.png" width="300" alt="Weekly details: this PC's share of the account percentage, then tokens and requests, a seven-day bar chart with subagents stacked, and folds for project, model, agent and session" />
</p>

## Earn credits as you work

Every 10K tokens earn a credit, weighted like API prices. Your tokens dig a mine where nothing is wagered, and coins trade on a candle chart that nothing you do can move.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/mine.png" width="290" alt="The mine: a Claude swinging a glowing pickaxe at the rock face, the depth in metres above it and the bag of gems with a Sell button below" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/market-coin.png" width="290" alt="Coin Market: a candle chart for one coin, the position's profit and an amount box" />
</p>

## Play a hand while you wait

Blackjack, High-Low, Slots, Wheel and a weekly Claw machine stocked with astronaut Claudes. Every pay table returns 96 to 97%, counted exactly. Credits cannot be bought and are worth nothing outside the panel, and the settings gear hides all of it.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/blackjack-table.gif" width="290" alt="Blackjack: the cards are dealt, the player stands, the dealer turns the hole card and the win is paid" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/slots-reels.gif" width="290" alt="Slots: the three reels spin and stop one by one" />
</p>
<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/highlow-run.gif" width="290" alt="High-Low: a card is drawn, the player calls higher and the next card lands on top" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/wheel-stopped.gif" width="290" alt="Wheel: the wheel spins and slows to a stop under the pointer" />
</p>

## Make it yours

Give each agent a nickname, a role, a character and a model. The model is written to its `.claude/agents/*.md`.

<p align="center">
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-appearance-human.png" width="250" alt="Per-agent settings with a nickname, role, model dropdown and the human character picker" />
  &nbsp;&nbsp;
  <img src="https://raw.githubusercontent.com/gnldnd11/claude-usage-monitor/main/media/agents-appearance-monster.png" width="250" alt="The same settings sheet showing the monster character picker" />
</p>

- **Rooms.** Pick a room from a thumbnail grid, or fold the Crew into a one-line "now running" strip.
- **Shop.** Which Claude shows at each level of load, and panel themes.

## Also included

- **Context window.** How full the conversation in this workspace is.
- **Today and the last 7 days.** Tokens and requests, a `+N k` after each response, a bar per hour and per day.
- **Burn-rate warning.** When one request spends far more than today's average.
- **Built-in agents.** Explore, Plan and general-purpose show up, labelled as Claude Code's own.
- **Levels from day one.** Your past runs are counted on first launch.
- **One account, several PCs.** Turn on **Share** and every PC on the account that agreed shows its share of the weekly %. Off until you agree. See [privacy](#how-it-works-and-privacy).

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

<sub>Moving pictures are recorded from the real panel: the Agents tab from real subagent runs, the Usage tab from real readings, the games from real engine rounds. Time between steps is shortened.</sub>
