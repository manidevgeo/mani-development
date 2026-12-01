import type { Logger } from "pino";
import type { ActivityKind, PrismaClient } from "../generated/prisma/client.js";

type ActivityWriter = Pick<PrismaClient, "activityLog">;

const MAX_MESSAGE_LENGTH = 300;

let errorLogger: Pick<Logger, "error"> | null = null;

/** Where a failed activity entry is reported (set once by createApp). */
export function setActivityErrorLogger(logger: Pick<Logger, "error">) {
  errorLogger = logger;
}

/**
 * Adds an entry to the admin activity feed (docs/DATABASE_DESIGN.md §3.7).
 *
 * Called after a save has already committed, a failure here is only logged: the feed is a
 * convenience, and the admin must not see "error" for a change that was saved. Inside a
 * transaction (no `$transaction` on the client) the error is passed on, so the transaction
 * rolls back as a whole.
 */
export async function recordActivity(
  db: ActivityWriter,
  entry: { kind: ActivityKind; message: string; actorId?: string | null; at?: Date },
): Promise<void> {
  const message =
    entry.message.length > MAX_MESSAGE_LENGTH ? `${entry.message.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : entry.message;
  try {
    await db.activityLog.create({
      data: { kind: entry.kind, message, actorId: entry.actorId ?? null, ...(entry.at ? { createdAt: entry.at } : {}) },
    });
  } catch (error) {
    if (!("$transaction" in db)) throw error;
    errorLogger?.error({ err: error, kind: entry.kind }, "activity entry not recorded");
  }
}
