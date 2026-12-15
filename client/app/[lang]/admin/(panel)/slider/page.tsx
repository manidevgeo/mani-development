import type { Metadata } from "next";
import { SlidesAdmin } from "@/components/admin/SlidesAdmin";

export const metadata: Metadata = { title: "Slides" };

export default function Page() {
  return <SlidesAdmin />;
}
