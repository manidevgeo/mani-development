import type { Metadata } from "next";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { ProjectsSummary } from "@/components/sections/ProjectsExplorer";
import { getLocale, getT } from "@/i18n/server";
import { getPageSeo, getProjects } from "@/lib/public-api";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  return routeMetadata({
    path: "/projects",
    title: t("projects.title"),
    description: t("projects.description"),
    seo: await getPageSeo("projects", locale),
  });
}

// Built from its sections in the database (the project list with its filters, by default); the
// admin edits them in place or in the admin panel. The summary figures beside the heading are live
// data, not text, so they come from here.
export default async function ProjectsPage() {
  // Read on the server (cached), so the figures are in the first HTML.
  const projects = await getProjects(await getLocale());
  return <BuiltInPage slug="projects" aside={<ProjectsSummary initialProjects={projects} />} />;
}
