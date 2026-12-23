import { ArrowLeft, Check, Phone } from "lucide-react";
import type { CSSProperties } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SectionHead } from "@/components/sections/SectionHead";
import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { buttonClass } from "@/components/ui/Button";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getT } from "@/i18n/server";
import { formatPhone } from "@/lib/contact";
import { contactHref, type PublicService, type PublicSettings } from "@/lib/public-types";
import { REQUEST_HREF } from "@/lib/request";
import { otherServices, serviceParagraphs } from "@/lib/service-page";

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/**
 * One service's own page: the title on the concrete, a dark glass panel with its line, description
 * and points, beside it the invitation to ask for a call (the request form opens with the service
 * chosen), then links to other services. Rendered on the server; it adds no script of its own.
 */
export async function ServiceDetail({ service: s, services, settings }: { service: PublicService; services: PublicService[]; settings: PublicSettings }) {
  const { t } = await getT("services");
  const { t: tc } = await getT("common");
  const paragraphs = serviceParagraphs(s);
  const others = otherServices(services, s.id);
  // A service with no icon word in its address takes the icon of its place in the list, as on its card.
  // (A service added a moment ago may not be in the cached list yet.)
  const place = (id: string) => Math.max(0, services.findIndex((x) => x.id === id));
  const phone = contactHref("phone", settings);

  return (
    <div className="mx-auto max-w-[77.5rem] px-[5vw] pt-[calc(var(--header-h)+env(safe-area-inset-top)+clamp(1.5rem,4vw,3rem))] pb-[4.375rem]">
      <article>
        <Link href="/services" className="-my-2.5 inline-flex items-center gap-2 py-2.5 text-[0.9rem] text-ink-soft transition-colors hover:text-ink">
          <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" /> {t("detail.back")}
        </Link>
        <h1 className="t-h1 rise-in mt-5 wrap-anywhere">{s.title}</h1>

        <div className="mt-[1.625rem] grid items-start gap-[1.125rem] min-[1001px]:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="glass rise-in p-6 min-[521px]:p-8" style={delay(80)}>
            <ServiceIcon slug={s.slug} index={place(s.id)} className="min-[521px]:size-12" />
            <p className="mt-5 max-w-[42rem] text-[clamp(1.125rem,1rem+0.6vw,1.375rem)] leading-[1.45] font-semibold wrap-anywhere text-white">{s.summary}</p>
            {paragraphs.map((p, i) => (
              <p key={i} className="mt-4 max-w-[42rem] leading-[1.7] wrap-anywhere text-ink-soft">
                {p}
              </p>
            ))}
            {s.features.length > 0 && (
              <section className="mt-7 border-t border-line pt-6" aria-labelledby="included-title">
                <h2 id="included-title" className="t-h3">
                  {t("detail.included")}
                </h2>
                <ul className="mt-4 grid gap-x-8 gap-y-3 min-[641px]:grid-cols-2">
                  {s.features.map((f, i) => (
                    <li key={i} className="flex gap-3 text-ink-soft">
                      <Check aria-hidden className="mt-[0.2em] size-4.5 shrink-0 text-gold" />
                      <span className="min-w-0 wrap-anywhere">{f}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="glass rise-in p-6 min-[521px]:p-8 min-[1001px]:sticky min-[1001px]:top-[calc(var(--header-h)+1.125rem)]" style={delay(160)}>
            <h2 className="t-h3">{t("detail.ctaTitle")}</h2>
            <p className="mt-2 text-muted">{t("detail.ctaBody")}</p>
            <Link href={REQUEST_HREF} data-service={s.slug} className={buttonClass("accent", "lg", "mt-5 w-full")}>
              {tc("request.open")}
            </Link>
            {phone && (
              <ContactLink channel="phone" href={phone} className="mt-2 flex min-h-11 items-center justify-center gap-2 text-accent-fg transition-colors hover:text-white">
                <Phone aria-hidden className="size-4" /> {formatPhone(settings.phone)}
              </ContactLink>
            )}
          </aside>
        </div>
      </article>

      {others.length > 0 && (
        <section className="mt-[4.375rem]" aria-labelledby="others-title">
          {/* The same dark, blurred panel as the head of Home's services (ServicesOverview). */}
          <div className="services-head on-dark mb-[1.125rem] rounded-[12px] border border-[rgb(181_151_91/0.3)] bg-[rgb(40_40_38/0.62)] px-[1.375rem] pt-1 pb-[1.125rem] text-white backdrop-blur-[8px]">
            <SectionHead titleId="others-title" title={t("detail.others")} link={{ label: t("detail.back"), href: "/services" }} rule={false} linkSize="lg" />
          </div>
          <ul className="grid gap-[1.125rem] min-[641px]:grid-cols-2 min-[1001px]:grid-cols-3">
            {others.map((o, i) => (
              // Three in a row on wide screens; on tablets the third takes the whole second row.
              <li key={o.id} className={i === 2 ? "min-[641px]:max-[1000px]:col-span-2" : undefined}>
                <Link href={`/services/${o.slug}`} className="glass glass-hover group flex h-full items-start gap-4 p-6">
                  <ServiceIcon slug={o.slug} index={place(o.id)} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-[1.25] font-bold wrap-anywhere">{o.title}</span>
                    <span className="mt-1.5 block text-[0.875rem] leading-[1.5] text-muted">{o.summary}</span>
                  </span>
                  <span aria-hidden className="text-gold transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
