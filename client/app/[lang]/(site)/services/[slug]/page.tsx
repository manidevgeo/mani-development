import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableService } from "@/components/live-edit/EditableService";
import { ServiceDetail } from "@/components/sections/ServiceDetail";
import { Unavailable } from "@/components/sections/Unavailable";
import { JsonLd } from "@/components/seo/JsonLd";
import { getLocale, getT } from "@/i18n/server";
import { getService, getServices, getSettings } from "@/lib/public-api";
import { breadcrumbJsonLd, serviceJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";
import { serviceMetaDescription } from "@/lib/service-page";

/**
 * Every visible service has its own page, made from its texts in Admin › Services: one added there
 * gets its page (and its sitemap entry) at once, with nothing to deploy. The services of build time
 * are prerendered and newer ones render on first visit.
 * Unknown, hidden or renamed slugs never reach this page: proxy.ts answers them with a 404 or a 308.
 */
export async function generateStaticParams() {
  const services = await getServices("ka");
  // Cache Components needs at least one; the placeholder is not a valid slug, so it renders not-found.
  return services.length ? services.map((s) => ({ slug: s.slug })) : [{ slug: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/services/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const service = await getService(slug, await getLocale());
  if (!service) {
    const { t } = await getT("meta");
    return { title: t("services.title"), robots: { index: false } };
  }
  return routeMetadata({ path: `/services/${slug}`, title: service.title, description: serviceMetaDescription(service) });
}

export default function ServicePage({ params }: PageProps<"/[lang]/services/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[80dvh]" aria-busy="true" />}>
      {params.then(({ slug }) => (
        <ServiceContent slug={slug} />
      ))}
    </Suspense>
  );
}

async function ServiceContent({ slug }: { slug: string }) {
  const locale = await getLocale();
  const [service, services, settings, { t }] = await Promise.all([
    getService(slug, locale),
    getServices(locale),
    getSettings(locale),
    getT("common"),
  ]);
  if (service === null) notFound();
  if (service === undefined) return <Unavailable />;
  return (
    <>
      <JsonLd
        data={[
          serviceJsonLd(service, settings, locale),
          breadcrumbJsonLd(
            [
              { name: t("nav.home"), path: "/" },
              { name: t("nav.services"), path: "/services" },
              { name: service.title, path: `/services/${service.slug}` },
            ],
            locale,
          ),
        ]}
      />
      <ServiceDetail service={service} services={services} settings={settings} />
      <EditableService id={service.id} slug={service.slug} />
    </>
  );
}
