import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { ButtonArrow, SiteBox, SiteBoxLink, SiteOrdered, SiteText, UiText } from "@/components/site-edit/SiteEdit";
import { buttonClass } from "@/components/ui/Button";
import { getT } from "@/i18n/server";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getServices } from "@/lib/public-api";
import { REQUEST_HREF } from "@/lib/request";

/**
 * Every service in the design's dark glass cards (the Services page): the gold line icon, the name,
 * its line and its points, and the button that asks for a call about it (the request form opens with
 * the service chosen). The rest of the card leads to the service's own page, which has its full
 * description. Driven by the admin's services list.
 */
export async function ServicesList() {
  const { t, locale } = await getT("services");
  // Anchor ids are the services' slugs, so /services#… links work in every language.
  const services = await getServices(locale);

  if (!services.length) {
    return <p className="shell py-24 text-center text-muted">{t("list.empty")}</p>;
  }

  return (
    <section className="mx-auto max-w-[77.5rem] px-[5vw] pt-[1.125rem] pb-[4.375rem]" aria-label={t("list.label")}>
      <ul className="grid gap-[1.125rem] min-[701px]:grid-cols-2 min-[1001px]:grid-cols-3">
        <SiteOrdered kind="service" items={services.map((s, i) => ({ id: s.id, card: (
          <SiteBox as="li" k={`service.${s.id}.card`} id={s.slug} layout="flex flex-col" className="glass glass-hover group relative flex scroll-mt-[calc(var(--header-h)+1.5rem)] flex-col p-[1.625rem]">
            <ServiceIcon id={s.id} slug={s.slug} index={i} />
            <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">
              {/* One link per card, stretched over it; the request button sits above. */}
              <Link href={`/services/${s.slug}`} className="transition-colors group-hover:text-[var(--gold-soft)] after:absolute after:inset-0 after:rounded-[12px]">
                <SiteText k={`service.${s.id}.title`}>{s.title}</SiteText>
              </Link>
            </h2>
            <p className="mt-2 text-[#bdb8ad]"><SiteText k={`service.${s.id}.summary`} multiline>{s.summary}</SiteText></p>
            {s.features.length > 0 && (
              <ul className="mt-3.5 list-disc ps-[1.125rem] text-[#e6e2d8] marker:text-gold">
                {s.features.map((f, fi) => (
                  <li key={`${fi}-${f}`} className="my-2">
                    <SiteText k={`service.${s.id}.features.${fi}`}>{f}</SiteText>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto pt-5">
              <SiteBoxLink k="box.request-button" href={REQUEST_HREF} data-service={s.slug} className={buttonClass("accent", "md", "z-10 gap-3 max-sm:w-full")}>
                <UiText id="common:request.open" /> <ButtonArrow />
              </SiteBoxLink>
            </div>
          </SiteBox>
        ) }))} />
      </ul>
    </section>
  );
}
