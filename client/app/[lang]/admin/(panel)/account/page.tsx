import type { Metadata } from "next";

import { AccountAdmin } from "@/components/admin/AccountAdmin";

export const metadata: Metadata = { title: "Your account" };

export default function Page() {
  return <AccountAdmin />;
}
