import type { Metadata } from "next";
import { LanguagesAdmin } from "@/components/admin/LanguagesAdmin";

export const metadata: Metadata = { title: "Languages" };

export default function Page() {
  return <LanguagesAdmin />;
}
