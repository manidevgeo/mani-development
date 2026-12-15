import type { Metadata } from "next";

import { EmailNotificationsAdmin } from "@/components/admin/EmailNotificationsAdmin";

export const metadata: Metadata = { title: "Email notifications" };

export default function Page() {
  return <EmailNotificationsAdmin />;
}
