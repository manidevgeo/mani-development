import type { Metadata } from "next";

import { ContactFormAdmin } from "@/components/admin/ContactFormAdmin";

export const metadata: Metadata = { title: "Contact form" };

export default function Page() {
  return <ContactFormAdmin />;
}
