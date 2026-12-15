/* Facebook, Instagram, LinkedIn and Behance line icons, drawn on Lucide's 24px grid and stroke (Lucide has no brand icons). */
import type { ReactNode } from "react";
import type { SocialNetwork } from "@/lib/public-types";

type IconProps = { className?: string; strokeWidth?: number };

function Icon({ className = "size-5", strokeWidth = 1.5, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

const PATHS: Record<SocialNetwork, ReactNode> = {
  facebook: <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />,
  instagram: (
    <>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </>
  ),
  linkedin: (
    <>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </>
  ),
  behance: (
    <>
      <path d="M2.5 6h4.75a2.75 2.75 0 0 1 0 5.5H2.5zM2.5 11.5h5.25a3.25 3.25 0 0 1 0 6.5H2.5z" />
      <path d="M14.5 14.25h7a3.5 3.5 0 1 0-1.03 2.48" />
      <path d="M15.5 8h5" />
    </>
  ),
};

export function SocialIcon({ network, ...props }: IconProps & { network: SocialNetwork }) {
  return <Icon {...props}>{PATHS[network]}</Icon>;
}
