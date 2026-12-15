import type { Metadata } from "next";
import { AdminLangRoot } from "@/components/admin/i18n";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · MANI DEVELOPMENT Admin" },
  robots: { index: false, follow: false },
};

// The admin area deliberately shares nothing with the public site chrome (header, footer, 3D).
// Its texts are in the admin's own language (English, Georgian or Russian: i18n/admin), never in
// a language added for the website, so it stays left to right when the site is in Hebrew or Arabic.
export default function AdminRootLayout({ children }: LayoutProps<"/[lang]/admin">) {
  return <AdminLangRoot className="min-h-dvh bg-paper">{children}</AdminLangRoot>;
}
