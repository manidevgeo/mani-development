"use client";

import { useEffect, useState } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { mapsHref } from "@/lib/contact";
import { cx } from "@/lib/format";
import { contactHref, type PublicTestimonial } from "@/lib/public-types";

const REVIEW_MS = 7000;

/**
 * Home's closing row (the design's `#contacts`): how to reach the company over a photograph, what
 * clients say (one review at a time, moving on every 7 s), and the office on a map. The details come
 * from Admin › Settings and the reviews from Admin › Testimonials; anything not filled in is left out.
 */
export function HomeContacts({ reviews }: { reviews: PublicTestimonial[] }) {
  return (
    <section id="contacts" aria-labelledby="contacts-title" className="scroll-mt-[4.375rem]">
      <div className="mx-auto grid max-w-[77.5rem] gap-[1.125rem] px-[5vw] pb-5 min-[1001px]:grid-cols-[1fr_1.25fr_1.2fr]">
        <ContactCard />
        {reviews.length > 0 && <ReviewsCard reviews={reviews} />}
        <MapCard />
      </div>
    </section>
  );
}

const ICON = { className: "size-5 shrink-0", fill: "none", stroke: "currentColor", strokeWidth: 1.5, viewBox: "0 0 24 24", "aria-hidden": true } as const;

/** The design's contact card: a dark wash over the terrace photo, the gold-ruled title and the details. */
function ContactCard() {
  const { t } = useTranslation("common");
  const s = useSiteSettings();
  const tel = contactHref("phone", s);
  const mail = contactHref("email", s);
  const socials = [
    { label: "Facebook", short: "f", href: s.facebookUrl },
    { label: "LinkedIn", short: "in", href: s.linkedinUrl },
    { label: "Instagram", short: "ig", href: s.instagramUrl },
  ].filter((x) => /^https?:\/\//i.test(x.href));
  return (
    <div className="on-dark min-h-[16.25rem] rounded-[12px] bg-[linear-gradient(#000a,#000d),url(/images/mockup-terrace.jpg)] bg-cover bg-center p-[1.875rem] text-white">
      <h2 id="contacts-title" className="mb-5 inline-block border-b border-gold pb-2.5 text-[1.25rem] leading-[1.15] font-bold">
        {t("contacts.title")}
      </h2>
      <ul className="grid gap-4">
        {tel && (
          <li className="flex items-center gap-3.5">
            <svg {...ICON}>
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
            </svg>
            <ContactLink channel="phone" href={tel} className="tabular-nums hover:text-[var(--gold-light)]">
              {s.phone}
            </ContactLink>
          </li>
        )}
        {mail && (
          <li className="flex items-center gap-3.5">
            <svg {...ICON}>
              <path d="M3 5h18v14H3zM3 6l9 7 9-7" />
            </svg>
            <ContactLink channel="email" href={mail} className="wrap-anywhere hover:text-[var(--gold-light)]">
              {s.email}
            </ContactLink>
          </li>
        )}
        {s.address && (
          <li className="flex items-center gap-3.5">
            <svg {...ICON}>
              <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            <address className="not-italic">{s.address}</address>
          </li>
        )}
      </ul>
      {socials.length > 0 && (
        <ul className="mt-5 flex gap-2.5" aria-label={t("footer.follow")}>
          {socials.map((x) => (
            <li key={x.label}>
              <a
                href={x.href}
                target="_blank"
                rel="noopener noreferrer"
                title={x.label}
                className="relative grid size-[1.625rem] place-items-center rounded-full border border-white text-[0.6875rem] font-bold transition-colors before:absolute before:-inset-2.5 hover:border-gold hover:bg-gold hover:text-[#1c1a16]"
              >
                <span aria-hidden>{x.short}</span>
                <span className="sr-only">
                  {x.label} {t("a11y.opensInNewTab")}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The design's reviews: five gold stars, the quote, who said it; dots under the card. */
function ReviewsCard({ reviews }: { reviews: PublicTestimonial[] }) {
  const { t } = useTranslation("common");
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const i = index % reviews.length;
  const r = reviews[i];

  useEffect(() => {
    if (reduced || held || reviews.length < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((v) => (v + 1) % reviews.length);
    }, REVIEW_MS);
    return () => window.clearInterval(id);
  }, [reduced, held, reviews.length]);

  return (
    <div
      className="p-[1.875rem]"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <h2 className="mb-4 text-[1rem] leading-[1.15] font-bold">{t("contacts.reviews")}</h2>
      <figure className="glass relative min-h-[9.375rem] p-[1.375rem]">
        <p className="text-[1.125rem] tracking-[3px] text-gold" role="img" aria-label={t("contacts.stars")}>
          <span aria-hidden>★★★★★</span>
        </p>
        <blockquote key={r.id} className="rise-in mt-2 mb-3.5 text-[0.875rem]">
          <p>„{r.quote}“</p>
        </blockquote>
        <figcaption>
          <b className="font-semibold">{r.author}</b>
          <span className="block text-[0.75rem] text-[#bdb8ad]">{r.role || t("contacts.client")}</span>
        </figcaption>
      </figure>
      {reviews.length > 1 && (
        <ol className="mt-1.5 flex justify-center gap-0">
          {reviews.map((item, n) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setIndex(n)}
                aria-label={t("contacts.review", { n: n + 1, total: reviews.length })}
                aria-current={n === i ? "true" : undefined}
                className="grid size-6 place-items-center"
              >
                <span className={cx("size-[0.4375rem] rounded-full transition-colors", n === i ? "bg-gold" : "bg-[#c9c3b6]")} />
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The design's map card: a drawn street plan with the office pin, linking to Google Maps. */
function MapCard() {
  const { t } = useTranslation("common");
  const s = useSiteSettings();
  const href = mapsHref(s);
  const body = (
    <>
      <svg aria-hidden viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#fff" strokeWidth={5} className="absolute inset-0 size-full">
        <path d="M0 60h400M0 150h400M80 0v260M210 0v260M320 0v260M0 230L400 20" strokeOpacity={0.8} />
        <path d="M0 200C120 170 220 240 400 180" stroke="#cfdbe0" strokeWidth={22} />
      </svg>
      <span className="absolute top-[30%] start-[42%] flex items-center gap-2 text-[0.8125rem] text-[#12110f]">
        <svg aria-hidden viewBox="0 0 24 24" className="size-[1.875rem]">
          <path d="M12 22s8-7 8-12a8 8 0 0 0-16 0c0 5 8 12 8 12z" fill="#B5975B" />
          <circle cx="12" cy="10" r="3" fill="#fff" />
        </svg>
        <span lang="en">
          <b className="block text-[0.9375rem]">MANI</b>Development
        </span>
      </span>
    </>
  );
  const box = "relative block min-h-[13.75rem] overflow-hidden rounded-[12px] bg-[#e7e4dc]";
  return href ? (
    <ContactLink channel="map" href={href} className={cx(box, "transition-shadow hover:shadow-[0_8px_28px_rgb(0_0_0/0.28)]")} aria-label={`${t("contacts.map")}: ${s.address} ${t("a11y.opensInNewTab")}`}>
      {body}
    </ContactLink>
  ) : (
    <div role="img" aria-label={t("contacts.map")} className={box}>
      {body}
    </div>
  );
}
