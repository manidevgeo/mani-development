import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors.js";

/** True when any string in a parsed JSON value contains the NUL character. */
function hasNul(value: unknown, depth = 0): boolean {
  if (typeof value === "string") return value.includes("\u0000");
  if (depth > 32 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((item) => hasNul(item, depth + 1));
  return Object.entries(value).some(([key, item]) => key.includes("\u0000") || hasNul(item, depth + 1));
}

/**
 * PostgreSQL can't store the NUL character in text, so a request carrying one would fail deep in a
 * query and answer 500. Refuse it up front instead: in the address or query (`%00`) or in the body.
 */
export function rejectNul(req: Request, _res: Response, next: NextFunction) {
  if (/%00/i.test(req.originalUrl) || hasNul(req.body)) {
    next(new AppError(400, "BAD_REQUEST", "The request contains a character that is not allowed."));
    return;
  }
  next();
}
