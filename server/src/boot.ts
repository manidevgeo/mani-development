import type { Logger } from "pino";
import type { PrismaClient } from "./generated/prisma/client.js";
import { systemClock, type Clock } from "./lib/clock.js";
import { reconcileVersions } from "./modules/pages/versions.js";

/** The longest the boot steps may hold up the start, so the host's health check is never missed. */
export const BOOT_STEPS_LIMIT_MS = 10_000;

/**
 * Work done once at each start, before the server takes requests. Today: make sure every page's
 * current state is in its history (docs/DATABASE_DESIGN.md §3.13). Never throws and never takes
 * longer than the limit; anything that goes wrong is logged at error level and the server starts.
 */
export async function runBootSteps({
  prisma,
  logger,
  clock = systemClock,
  limitMs = BOOT_STEPS_LIMIT_MS,
}: {
  prisma: PrismaClient;
  logger: Logger;
  clock?: Clock;
  limitMs?: number;
}): Promise<void> {
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), limitMs);
  });
  const work = reconcileVersions({ prisma, logger, clock, deadline: started + limitMs }).then(
    (added) => {
      if (added > 0) logger.info({ added }, "page history: starting entries added");
      return "done" as const;
    },
    (err: unknown) => {
      logger.error({ err }, "page history check failed");
      return "failed" as const;
    },
  );
  try {
    if ((await Promise.race([work, limit])) === "timeout") {
      logger.error({ limitMs }, "page history check is taking too long; starting without waiting for it");
    }
  } finally {
    clearTimeout(timer);
  }
}
