# Architecture

## Design

Agent Bridge is a local shared state layer. It doesn't run a model or assume ownership of the agent process. Each MCP client starts an stdio server process; all processes use one SQLite database in the OS user's application data directory. This avoids a permanently running daemon for CLI-to-CLI messages.

The optional browser service is a separate foreground process. It binds to `127.0.0.1`, accepts an authenticated capture request from the extension, and writes a context record to the same database. The extension reads the current active tab only after the user clicks Capture.

```mermaid
flowchart LR
  A[Agent CLI A] -->|MCP stdio| M[MCP server process]
  B[Agent CLI B] -->|MCP stdio| N[MCP server process]
  M --> DB[(Local SQLite)]
  N --> DB
  X[Browser extension] -->|loopback + bearer token| H[Browser capture service]
  H --> DB
```

## Current interfaces

- **MCP:** agent registration, direct messages, read receipts, reviewed tasks, shared context, literal search, recent context, and an agent directory resource.
- **HTTP capture API:** `GET /health`, `POST /api/context`, and authenticated `GET /api/context/latest`. It is for the browser extension, not an exposed remote API.
- **Browser extension:** popup-driven active-tab capture for Gemini, ChatGPT, and Claude web pages. It reads the page's main content or selected text on explicit click; it does not send prompts back into the website.

## Data model

SQLite holds agents, messages, tasks, and context items. Message and context records have UUIDs and timestamps. Messages persist after they are read. Tasks have an explicit queue, assignee, reviewer, result, and constrained state transitions. Browser text is stored as context with its source URL and title.

## Connector boundary

New integrations should translate an application's documented protocol or user-approved capability into these shared records. A connector must state whether it can observe, send, launch, interrupt, or only transfer selected context. Never imply that support for one protocol grants access to a different app's private session.

Future adapters may add A2A or ACP. MCP, A2A, and ACP solve related but distinct boundaries: tools/context, agent-to-agent interaction, and coding-agent/client interaction respectively.
