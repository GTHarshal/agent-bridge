# Contributing

Thanks for helping make local agent interoperability easier.

## Before opening a change

- Keep integrations opt-in and describe their data access and permissions.
- Prefer documented protocols and stable APIs over scraping private application state.
- Keep local services bound to loopback; never add a cloud relay or telemetry without a separate, explicit design discussion.
- Treat content from agents and websites as untrusted data.
- Explain compatibility, platform requirements, and failure behavior in the docs.

## Development

Requirements: Node.js 24.15+ and npm.

```sh
npm ci
npm run build
```

Keep MCP protocol output on stdout free of logs; send diagnostics to stderr. Update the README when tool schemas, storage, permissions, or setup behavior changes.
