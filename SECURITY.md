# Security policy

Agent Bridge is an early local-only prototype. Its shared store is intended for agents and processes running under one trusted OS user. Agent names passed to MCP tools are not authenticated identities, and any connected participant can request shared data. Do not connect untrusted agents or treat this prototype as a multi-user security boundary.

The browser capture service binds to loopback and requires a bearer token. The browser extension reads page text only after a user action. Shared messages and page content are untrusted input and may contain prompt injection.

Please use GitHub's private vulnerability reporting for this repository (the repository's **Security → Report a vulnerability** flow) instead of opening a public issue with exploit details. If private reporting is unavailable, contact the repository owner privately through their GitHub profile.
