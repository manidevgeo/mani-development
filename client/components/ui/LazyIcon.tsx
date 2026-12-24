"use client";

import dynamic from "next/dynamic";
import { Suspense, type ComponentProps } from "react";

const MoreIcon = dynamic(() => import("./more-icons"));

/**
 * The icons in more-icons.tsx, drawn by the server like any other and loaded only where one is shown.
 * Each waits by itself, holding its place: otherwise everything around it would (the edit page would
 * start again and lose what isn't saved).
 */
export function LazyIcon({ name, otherwise, ...place }: ComponentProps<typeof MoreIcon>) {
  return (
    <Suspense fallback={<svg aria-hidden viewBox="0 0 24 24" {...place} />}>
      <MoreIcon name={name} otherwise={otherwise} {...place} />
    </Suspense>
  );
}
