import { randomUUID, randomBytes } from "node:crypto";
import { mkdirSync, chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Agent = { id: string; name: string; description: string; created_at: string };
export type Message = { id: string; sender: string; recipient: string; body: string; thread_id: string | null; created_at: string; read_at: string | null };
export type SharedContext = { id: string; source: string; title: string; content: string; url: string | null; tags: string; created_at: string };
export type Task = { id: string; title: string; description: string; created_by: string; assigned_to: string; reviewer: string; status: "queued" | "in_progress" | "submitted" | "completed"; result: string | null; created_at: string; updated_at: string };

export function dataDirectory(): string {
  if (process.env.AGENT_BRIDGE_HOME) return process.env.AGENT_BRIDGE_HOME;
  if (process.platform === "win32") return join(process.env.LOCALAPPDATA ?? join(process.env.USERPROFILE ?? ".", "AppData", "Local"), "AgentBridge");
  return join(process.env.XDG_DATA_HOME ?? join(process.env.HOME ?? ".", ".local", "share"), "agent-bridge");
}

export function openStore(): DatabaseSync {
  const dir = dataDirectory();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { chmodSync(dir, 0o700); } catch { /* Windows ACLs are managed by the OS. */ }
  const db = new DatabaseSync(join(dir, "bridge.sqlite"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, sender TEXT NOT NULL COLLATE NOCASE, recipient TEXT NOT NULL COLLATE NOCASE,
      body TEXT NOT NULL CHECK(length(body) <= 32768), thread_id TEXT,
      created_at TEXT NOT NULL, read_at TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS messages_inbox ON messages(recipient, read_at, created_at);
    CREATE TABLE IF NOT EXISTS contexts (
      id TEXT PRIMARY KEY, source TEXT NOT NULL, title TEXT NOT NULL,
      content TEXT NOT NULL CHECK(length(content) <= 131072), url TEXT,
      tags TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS contexts_created ON contexts(created_at DESC);
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK(length(title) <= 300),
      description TEXT NOT NULL CHECK(length(description) <= 32768),
      created_by TEXT NOT NULL COLLATE NOCASE, assigned_to TEXT NOT NULL COLLATE NOCASE, reviewer TEXT NOT NULL COLLATE NOCASE,
      status TEXT NOT NULL CHECK(status IN ('queued','in_progress','submitted','completed')),
      result TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS tasks_assignee ON tasks(assigned_to, status, created_at);
  `);
  return db;
}

export function browserToken(): string {
  const file = join(dataDirectory(), "browser-token");
  try { return readFileSync(file, "utf8").trim(); }
  catch {
    const token = randomBytes(32).toString("base64url");
    writeFileSync(file, `${token}\n`, { mode: 0o600, flag: "wx" });
    try { chmodSync(file, 0o600); } catch { /* Windows ACLs are managed by the OS. */ }
    return token;
  }
}

export function registerAgent(db: DatabaseSync, name: string, description = ""): Agent {
  const clean = name.trim();
  if (!clean || clean.length > 80) throw new Error("Agent name must contain 1–80 characters.");
  const now = new Date().toISOString();
  const existing = db.prepare("SELECT * FROM agents WHERE name = ?").get(clean) as Agent | undefined;
  if (existing) {
    db.prepare("UPDATE agents SET description = ? WHERE id = ?").run(description.slice(0, 500), existing.id);
    return db.prepare("SELECT * FROM agents WHERE id = ?").get(existing.id) as Agent;
  }
  const agent = { id: randomUUID(), name: clean, description: description.slice(0, 500), created_at: now };
  db.prepare("INSERT INTO agents (id, name, description, created_at) VALUES (?, ?, ?, ?)").run(agent.id, agent.name, agent.description, now);
  return agent;
}

export function sendMessage(db: DatabaseSync, sender: string, recipient: string, body: string, threadId?: string): Message {
  const text = body.trim();
  if (!text || text.length > 32768) throw new Error("Message must contain 1–32,768 characters.");
  for (const name of [sender, recipient]) {
    if (!(db.prepare("SELECT 1 FROM agents WHERE name = ?").get(name))) throw new Error(`Unknown agent: ${name}. Register it first.`);
  }
  const message: Message = { id: randomUUID(), sender, recipient, body: text, thread_id: threadId?.slice(0, 120) ?? null, created_at: new Date().toISOString(), read_at: null };
  db.prepare("INSERT INTO messages (id, sender, recipient, body, thread_id, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, NULL)").run(message.id, message.sender, message.recipient, message.body, message.thread_id, message.created_at);
  return message;
}

export function publishContext(db: DatabaseSync, source: string, title: string, content: string, url?: string, tags: string[] = []): SharedContext {
  const clean = content.trim();
  if (!clean || clean.length > 131072) throw new Error("Context must contain 1–131,072 characters.");
  const item: SharedContext = { id: randomUUID(), source: source.trim().slice(0, 120) || "unknown", title: title.trim().slice(0, 300) || "Shared context", content: clean, url: url?.slice(0, 2048) ?? null, tags: JSON.stringify(tags.slice(0, 20).map(t => t.slice(0, 60))), created_at: new Date().toISOString() };
  db.prepare("INSERT INTO contexts (id, source, title, content, url, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(item.id, item.source, item.title, item.content, item.url, item.tags, item.created_at);
  return item;
}

export function createTask(db: DatabaseSync, title: string, description: string, createdBy: string, assignedTo: string, reviewer: string): Task {
  if (!title.trim() || title.length > 300) throw new Error("Task title must contain 1–300 characters.");
  if (description.length > 32768) throw new Error("Task description must be at most 32,768 characters.");
  for (const name of [createdBy, assignedTo, reviewer]) if (!db.prepare("SELECT 1 FROM agents WHERE name = ?").get(name)) throw new Error(`Unknown agent: ${name}. Register it first.`);
  if (reviewer.toLowerCase() === assignedTo.toLowerCase()) throw new Error("Choose a reviewer other than the assigned agent.");
  const now = new Date().toISOString();
  const task: Task = { id: randomUUID(), title: title.trim(), description: description.trim(), created_by: createdBy, assigned_to: assignedTo, reviewer, status: "queued", result: null, created_at: now, updated_at: now };
  db.prepare("INSERT INTO tasks (id,title,description,created_by,assigned_to,reviewer,status,result,created_at,updated_at) VALUES (?,?,?,?,?,?,'queued',NULL,?,?)").run(task.id, task.title, task.description, createdBy, assignedTo, reviewer, now, now);
  return task;
}

export function transitionTask(db: DatabaseSync, taskId: string, actor: string, status: Task["status"], result?: string): Task {
  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as Task | undefined;
  if (!task) throw new Error("Task not found.");
  if (!db.prepare("SELECT 1 FROM agents WHERE name = ?").get(actor)) throw new Error(`Unknown agent: ${actor}. Register it first.`);
  const transitions: Record<Task["status"], Task["status"][]> = { queued: ["in_progress"], in_progress: ["submitted"], submitted: ["in_progress", "completed"], completed: [] };
  if (!transitions[task.status].includes(status)) throw new Error(`Invalid task transition: ${task.status} → ${status}.`);
  if ((status === "in_progress" || status === "submitted") && task.assigned_to.toLowerCase() !== actor.toLowerCase()) throw new Error("Only the assigned agent can claim or submit this task.");
  if (status === "completed" && task.reviewer.toLowerCase() !== actor.toLowerCase()) throw new Error("Only the designated reviewer can complete this task.");
  const nextResult = result === undefined ? task.result : result.slice(0, 32768);
  const now = new Date().toISOString();
  db.prepare("UPDATE tasks SET status = ?, result = ?, updated_at = ? WHERE id = ?").run(status, nextResult, now, taskId);
  return db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as Task;
}
