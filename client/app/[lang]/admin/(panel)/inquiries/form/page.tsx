import type { Metadata } from "next";

import { RequestFormAdmin } from "@/components/admin/RequestFormAdmin";

export const metadata: Metadata = { title: "Request form" };

export default function Page() {
  return <RequestFormAdmin />;
}
