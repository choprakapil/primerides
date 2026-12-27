import fs from "fs";
import path from "path";
import { prisma } from "@/server/db/client";

export type ForensicCategory =
  | "PAYMENT"
  | "DELETION"
  | "CHARGE"
  | "BOOKING"
  | "AUTH"
  | "ERROR"
  | "SYSTEM";

export interface ForensicEventInput {
  category: ForensicCategory;
  action: string;
  severity?: "info" | "warn" | "critical";
  actorType?: "customer" | "admin" | "webhook" | "cron" | "system";
  actorId?: number | null;
  actorLabel?: string;
  entity?: string;
  entityId?: number | string | null;
  bookingCode?: string | null;
  paymentRef?: string | null;
  amount?: number | null;
  ipAddress?: string | null;
  summary: string;
  meta?: Record<string, any>;
}

export interface StoredForensicEvent extends ForensicEventInput {
  id: string;
  ts: string;
}

const LOG_DIR = path.join(process.cwd(), "storage", "logs");
const RETENTION_DAYS = 30;
let lastPruneCheckAt = 0;

function getIstDateStamp(date = new Date()): string {
  // Format YYYY-MM-DD in IST (+05:30)
  const ist = new Date(date.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10);
}

function maskPhone(val: string): string {
  const digits = val.replace(/[^0-9]/g, "");
  if (digits.length < 7) return val;
  return `******${digits.slice(-4)}`;
}

const SENSITIVE_KEYS = new Set([
  "password",
  "newpassword",
  "currentpassword",
  "otp",
  "otphash",
  "token",
  "accesstoken",
  "refreshtoken",
  "secret",
  "razorpay_signature",
  "authorization",
  "fcmtoken",
]);

function maskEmail(raw: string): string {
  const parts = raw.split("@");
  if (parts.length !== 2) return "[REDACTED_EMAIL]";
  const [local, domain] = parts;
  const vis = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${vis}***@${domain}`;
}

function scrubMeta(value: any, depth = 0): any {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 600 ? `${value.slice(0, 600)}…` : value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 25).map((item) => scrubMeta(item, depth + 1));

  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    const lk = k.toLowerCase();
    if (SENSITIVE_KEYS.has(lk)) {
      clean[k] = "[REDACTED]";
    } else if (lk === "phone" && typeof v === "string") {
      clean[k] = maskPhone(v);
    } else if (lk === "phonecandidates" && Array.isArray(v)) {
      clean[k] = v.map((item) => (typeof item === "string" ? maskPhone(item) : scrubMeta(item, depth + 1)));
    } else if ((lk === "email" || lk === "customeremail") && typeof v === "string") {
      clean[k] = maskEmail(v);
    } else {
      clean[k] = scrubMeta(v, depth + 1);
    }
  }
  return clean;
}

async function pruneOldLogFiles(): Promise<void> {
  const now = Date.now();
  if (now - lastPruneCheckAt < 24 * 60 * 60 * 1000) return;
  lastPruneCheckAt = now;

  try {
    const entries = await fs.promises.readdir(LOG_DIR).catch(() => []);
    const cutoff = now - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    for (const file of entries) {
      if (!file.startsWith("events-") || !file.endsWith(".ndjson")) continue;
      const dateStr = file.slice(7, 17);
      const ts = new Date(`${dateStr}T00:00:00Z`).getTime();
      if (!Number.isNaN(ts) && ts < cutoff) {
        await fs.promises.unlink(path.join(LOG_DIR, file)).catch(() => {});
      }
    }
  } catch {
    // Non-fatal background maintenance
  }
}

/**
 * Zero-load non-blocking forensic event logger.
 * Queues an async NDJSON line append after the calling HTTP response can proceed.
 */
export function recordForensicEvent(event: ForensicEventInput): void {
  const payload: StoredForensicEvent = {
    ...event,
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ts: new Date().toISOString(),
    severity: event.severity || "info",
    actorLabel: event.actorLabel ? maskPhone(event.actorLabel) : undefined,
    meta: event.meta ? scrubMeta(event.meta) : undefined,
  };

  setImmediate(async () => {
    try {
      await fs.promises.mkdir(LOG_DIR, { recursive: true });
      const filePath = path.join(LOG_DIR, `events-${getIstDateStamp()}.ndjson`);
      await fs.promises.appendFile(filePath, `${JSON.stringify(payload)}\n`, "utf8");
      void pruneOldLogFiles();
    } catch {
      // Fallback for read-only environments (never throw to caller)
      console.log("[FORENSIC]", JSON.stringify(payload));
    }
  });
}

/**
 * Non-blocking AuditLog DB writer for critical payment captures, refunds, charges & deletions.
 */
export function recordCriticalAuditDb(params: {
  actorId?: number | null;
  actorType?: string;
  action: string;
  entity: string;
  entityId?: number | null;
  beforeState?: any;
  afterState?: any;
  ipAddress?: string | null;
}): void {
  setImmediate(async () => {
    try {
      await prisma.auditLog.create({
        data: {
          actor_id: params.actorId ?? null,
          actor_type: params.actorType || "system",
          action: params.action,
          entity: params.entity,
          entity_id: params.entityId ?? null,
          before_state: params.beforeState ? scrubMeta(params.beforeState) : undefined,
          after_state: params.afterState ? scrubMeta(params.afterState) : undefined,
          ip_address: params.ipAddress || null,
        },
      });
    } catch {
      // Non-fatal fallback: NDJSON log already preserved the event
    }
  });
}

export async function listForensicLogDates(): Promise<string[]> {
  try {
    await fs.promises.mkdir(LOG_DIR, { recursive: true });
    const files = await fs.promises.readdir(LOG_DIR);
    return files
      .filter((f) => f.startsWith("events-") && f.endsWith(".ndjson"))
      .map((f) => f.slice(7, 17))
      .sort((a, b) => b.localeCompare(a));
  } catch {
    return [];
  }
}

export async function readForensicEvents(opts?: {
  date?: string;
  category?: string;
  search?: string;
  limit?: number;
}): Promise<{ events: StoredForensicEvent[]; date: string; availableDates: string[] }> {
  const availableDates = await listForensicLogDates();
  const targetDate =
    opts?.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date)
      ? opts.date
      : availableDates[0] || getIstDateStamp();

  const filePath = path.join(LOG_DIR, `events-${targetDate}.ndjson`);
  let raw = "";
  try {
    const stat = await fs.promises.stat(filePath);
    const maxTailBytes = 2 * 1024 * 1024; // Cap single-read tail to last 2MB to protect memory under heavy load
    if (stat.size > maxTailBytes) {
      const fh = await fs.promises.open(filePath, "r");
      try {
        const startPos = stat.size - maxTailBytes;
        const buf = Buffer.allocUnsafe(maxTailBytes);
        await fh.read(buf, 0, maxTailBytes, startPos);
        const text = buf.toString("utf8");
        const firstNewline = text.indexOf("\n");
        raw = firstNewline >= 0 ? text.slice(firstNewline + 1) : text;
      } finally {
        await fh.close();
      }
    } else {
      raw = await fs.promises.readFile(filePath, "utf8");
    }
  } catch {
    return { events: [], date: targetDate, availableDates };
  }

  const lines = raw.trim().split("\n").filter(Boolean);
  const parsed: StoredForensicEvent[] = [];

  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const evt = JSON.parse(lines[i]) as StoredForensicEvent;
      if (opts?.category && opts.category !== "ALL" && evt.category !== opts.category) {
        continue;
      }
      if (opts?.search?.trim()) {
        const q = opts.search.trim().toLowerCase();
        const hay = JSON.stringify(evt).toLowerCase();
        if (!hay.includes(q)) continue;
      }
      parsed.push(evt);
      if (parsed.length >= (opts?.limit || 200)) break;
    } catch {
      // Skip malformed line
    }
  }

  return { events: parsed, date: targetDate, availableDates };
}

export async function getRawForensicLogFile(date?: string): Promise<{ filename: string; content: string } | null> {
  const targetDate =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getIstDateStamp();
  const filename = `events-${targetDate}.ndjson`;
  const filePath = path.join(LOG_DIR, filename);
  try {
    const content = await fs.promises.readFile(filePath, "utf8");
    return { filename, content };
  } catch {
    return null;
  }
}
