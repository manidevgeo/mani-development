import type { Metadata } from "next";
import { AcceptInviteForm } from "@/components/admin/AcceptInviteForm";

// The invitation token travels in the address fragment, so keep it out of the Referer header too.
export const metadata: Metadata = { title: "Accept invitation", referrer: "no-referrer" };

export default function AcceptInvitePage() {
  return <AcceptInviteForm />;
}
