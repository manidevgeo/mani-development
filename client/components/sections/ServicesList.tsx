import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { buttonClass } from "@/components/ui/Button";
import { getT } from "@/i18n/server";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getServices } from "@/lib/public-api";
import { REQUEST_HREF } from "@/lib/request";

/**
 * Every service in the design's dark glass cards (the Services page): the gold line icon, the name,
 * its line and its points, and the button that asks for a call about it (the request form opens with
 * the service chosen). Driven by the admin's services list.
 */
export async function ServicesList() {
  const { t, locale } = await getT("services");
  const { t: tc } = await getT("common");
  // Anchor ids are the services' slugs, so /services#… links work in every language.
  const services = await getServices(locale);

  if (!services.length) {
    return <p className="shell py-24 text-center text-muted">{t("list.empty")}</p>;
  }

  return (
    <section className="mx-auto max-w-[77.5rem] px-[5vw] pt-[1.125rem] pb-[4.375rem]" aria-label={t("list.label")}>
      <ul className="grid gap-[1.125rem] min-[701px]:grid-cols-2 min-[1001px]:grid-cols-3">
        {services.map((s, i) => (
          <li key={s.id} id={s.slug} className="glass flex scroll-mt-[calc(var(--header-h)+1.5rem)] flex-col p-[1.625rem]">
            <ServiceIcon slug={s.slug} index={i} />
            <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">{s.title}</h2>
            <p className="mt-2 text-[#bdb8ad]">{s.summary}</p>
            {s.description && s.description !== s.summary && <p className="mt-2 text-[0.92rem] text-[#cfcac0]">{s.description}</p>}
            {s.features.length > 0 && (
              <ul className="mt-3.5 list-disc ps-[1.125rem] text-[#e6e2d8] marker:text-gold">
                {s.features.map((f, fi) => (
                  <li key={`${fi}-${f}`} className="my-2">
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto pt-5">
              <Link href={REQUEST_HREF} data-service={s.slug} className={buttonClass("accent", "md", "gap-3 max-sm:w-full")}>
                {tc("request.open")} <span aria-hidden className="inline-block rtl:-scale-x-100">→</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
