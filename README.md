# zammad-cli

TypeScript CLI for [Zammad](https://zammad.org) helpdesk, built with Bun.

## Install

```bash
bun install -g github:cestoliv/zammad-cli
```

## Authentication

**Interactive login:**

```bash
zammad auth login
```

**Environment variables:**

```bash
export ZAMMAD_URL=https://support.example.com
export ZAMMAD_TOKEN=your-api-token
```

Environment variables take precedence over stored config.

## Commands

| Command | Description |
|---|---|
| `zammad auth login` | Configure credentials interactively |
| `zammad auth status` | Show current auth status |
| `zammad auth logout` | Remove stored credentials |
| `zammad tickets create` | Create a ticket for a customer (`--title`, `-c`, `-t email`, `-i`) |
| `zammad tickets list` | List tickets (`-s open`, `-p 2`, `-n 10`) |
| `zammad tickets search <query>` | Search with Elasticsearch syntax |
| `zammad tickets show <id>` | Show ticket details and conversation, with each article's attachments |
| `zammad tickets attachment <ticket> <article> <attachment> -o <path>` | Download an attachment to a file |
| `zammad tickets reply <id> [msg]` | Reply to a ticket |
| `zammad tickets close <id>` | Close a ticket |
| `zammad open` | Shortcut: list open tickets |
| `zammad new` | Shortcut: list new tickets |
| `zammad interactive` | Interactive ticket browser |

## Agent skill

This project includes an [Agent Skill](https://agentskills.io) at `SKILL.md` that lets AI agents manage tickets directly. Compatible with Claude Code, Cursor, Gemini CLI, VS Code, and [other tools](https://agentskills.io/home).

## Usage

**List open tickets:**

```bash
zammad tickets list -s open
```

**Search tickets:**

```bash
zammad tickets search 'title:"Server migration*" AND (state.name:open OR state.name:new)'
```

**Create a ticket for a customer:**

```bash
zammad tickets create \
  --title "[Exercise Request] Toe To Bar" \
  -c customer@example.com \
  -t email \
  $'Bonjour,\nNous avons bien reçu votre demande.'
```

The customer is created when the email is unknown to Zammad. Defaults: group
`Users`, state `open`, first article a public note from the agent. `-t email`
sends the first article to the customer by email. `-i` makes it an internal
note, and nothing is sent. Override the rest with `-g`, `-s`, and `--subject`.
`--json` prints the created ticket as JSON.

**Reply by email:**

```bash
zammad tickets reply 42 "The update has been deployed." -t email -s "Re: Server migration"
```

The `--to` recipient is auto-filled from the ticket's customer. Override with `--to user@example.com`.

**Add an internal note:**

```bash
zammad tickets reply 42 "Waiting on infra team" -i
```

**Download an attachment:**

`tickets show` lists each article's attachments as `[<id>] <filename>  <size>  <MIME type>`.
To save one, pass the ticket ID, the article ID and the attachment ID:

```bash
zammad tickets show 189
#   Attachments:
#     [496] 1000018079.png  232 KB  image/png   (under article #614)
zammad tickets attachment 189 614 496 -o /tmp/shot.png
```

## Development

```bash
bun run dev -- tickets list       # run without building
bun test                          # run tests
bun run lint                      # lint with biome
```
