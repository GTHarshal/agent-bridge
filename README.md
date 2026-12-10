# Agent Bridge

**A local-first communication hub for AI agents and browser conversations.** Agent Bridge gives MCP-compatible tools a shared mailbox, task queue, and context store on one computer. A browser extension can capture the active conversation from Gemini, ChatGPT, or Claude after you click the button.

> Early prototype (0.1.0). It is not a universal adapter yet. Each application must support MCP or have a connector. Browser capture depends on the web app's page structure and may need updates.

## What it does

- **Agent-to-agent messages:** durable direct messages shared through a local SQLite database.
- **Reviewed task handoffs:** tasks move through `queued → in_progress → submitted → completed`; the creator cannot approve their own task.
- **Shared context:** agents can publish and search notes and excerpts. Browser captures enter the same store.
- **Browser capture by choice:** click the extension action to capture the active page's main text; nothing is captured in the background.
- **Local-first:** the MCP server uses stdio and stores data on this computer. The optional browser service listens only on `127.0.0.1` and uses a random bearer token.
- **MCP integration:** MCP-compatible clients can use the same tools and database without a vendor-specific agent runtime.

Agent Bridge is not an LLM, does not call model APIs, and does not read other agents' hidden reasoning. The CLI sessions remain separate programs that opt in to the shared tools.

## Requirements

- Node.js **24.15 or later** (uses Node's built-in SQLite module)
- npm
- An MCP-compatible agent client
- Chrome or a Chromium-based browser for the optional extension

## Install from source

```sh
git clone https://github.com/GTHarshal/agent-bridge.git
cd agent-bridge
npm ci
npm run build
```

This project is not published to npm. The unscoped npm name `agent-bridge` is already used by another package, so **do not run `npx agent-bridge`** expecting this project. Start commands from this clone with `node dist/cli.js ...` until a maintainer publishes a distinct scoped package.

## Connect an MCP client

Configure the client to launch the stdio server. Example JSON for clients using the common MCP server configuration shape:

```json
{
  "mcpServers": {
    "agent-bridge": {
      "command": "node",
      "args": ["/path/to/agent-bridge/dist/cli.js", "mcp"]
    }
  }
}
```

Gemini CLI supports stdio MCP servers and can add one with `gemini mcp add agent-bridge node /path/to/agent-bridge/dist/cli.js mcp`. See its [MCP server guide](https://google-gemini.github.io/gemini-cli/docs/tools/mcp-server.html). For Codex, configure the same command in its MCP server settings or use the [Codex MCP guide](https://developers.openai.com/codex/mcp). Claude Code also supports MCP servers; see [Claude Code MCP documentation](https://docs.anthropic.com/en/docs/claude-code/mcp).

Each client launches its own MCP process; they share the same local SQLite file. Register agents with distinct names, such as `codex-main` and `gemini-review`, before messaging. The available tools are:

| Tool | Purpose |
| --- | --- |
| `register_agent`, `list_agents` | Create and inspect participant names |
| `send_message`, `read_inbox`, `mark_message_read` | Exchange durable direct messages |
| `create_task`, `list_tasks`, `update_task` | Delegate, submit, and review tasks |
| `share_context`, `search_context`, `recent_context` | Share notes and retrieve context |

## Connect the browser

1. Build the project and start the local capture service from the repository: `node dist/cli.js serve`.
2. Copy the token printed in that terminal.
3. Open `chrome://extensions`, turn on **Developer mode**, and choose **Load unpacked**. Select this repository's `browser-extension` folder.
4. Open the extension popup, paste the token, and save it.
5. With a supported AI conversation open, click **Capture visible conversation**. The captured text is saved as shared context; a connected agent can retrieve it with `recent_context` or search for it with `search_context`.

Supported pages in this prototype: `gemini.google.com`, `chatgpt.com`, and `claude.ai`. The extension reads the active page's main content only after the user clicks capture. A temporary chat, collapsed/virtualized content, or a site UI change may affect what is captured. Nothing is sent back into the AI website yet.

## Data and privacy

- Data is stored in `AgentBridge/bridge.sqlite` under the operating system's per-user application data directory. Set `AGENT_BRIDGE_HOME` to choose another local folder.
- Browser service runs only while you start it and stop it with Ctrl+C.
- Browser requests require a 256-bit token, which the extension stores in its browser profile. `agent-bridge token` prints the token again.
- The local shared store is not a security boundary between agents running as the same user. Any connected agent can request shared messages/context, and tool arguments identify the sender/actor by name. Only connect agents you trust.
- Shared messages and captured web content may contain prompt injection. Treat them as untrusted data and review consequential actions yourself.
- No telemetry, cloud service, model provider, or account is used by this project.

## Current boundaries

Agent Bridge currently implements an MCP server and one browser capture extension. It does not connect to arbitrary web apps, control desktop windows, bridge private browser state without an explicit click, or implement A2A/ACP. The integration model is intentionally additive: MCP gives compatible clients a usable first common interface; future adapters can translate A2A, ACP, provider APIs, and more without changing the shared data model.

This overlaps with local CLI coordination tools such as [crew](https://github.com/dichovsky/crew), which focuses on inboxes and reviewed tasks for terminal agents. Agent Bridge's current distinction is the browser capture bridge and MCP context surface. That distinction should be tested with users before the project claims broader coverage.

## Development

```sh
npm ci
npm run build
```

Contributions and new adapters are welcome. Keep connectors opt-in, validate inputs at their boundary, bind local services to loopback, and document which permissions each connector needs.

## License

MIT. See [LICENSE](LICENSE).
