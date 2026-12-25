"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SocialButtons } from "@/components/contact/SocialButtons";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { SiteFill, SiteIcon, SiteText, UiText, useSiteBox } from "@/components/site-edit/SiteEdit";
import { Dialog } from "@/components/ui/Dialog";
import { LogoMarker, MarkerLabel } from "@/components/ui/MapMarker";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { mapsHref } from "@/lib/contact";
import { markerHref } from "@/lib/map-places";
import { cx } from "@/lib/format";
import { contactHref } from "@/lib/public-types";
import { EMPTY_REVIEW, ReviewForm, type ReviewDraft } from "./ReviewForm";

const REVIEW_MS = 7000;

/**
 * One review in the contacts row: a visitor's (approved in Admin › Reviews; it has a date) or one the
 * admin wrote (Admin › Testimonials; it may have a role, like "Homeowner").
 */
export type ContactReview = {
  id: string;
  text: string;
  author: string;
  rating: number;
  role?: string;
  date?: { iso: string; text: string };
};

/** The reviews' back and next buttons: round, gold-ruled, filled gold on hover (on the dark glass). */
const ARROW =
  "grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-gold bg-white/[0.06] text-white transition-colors hover:border-gold hover:bg-gold hover:text-[#1c1a16] focus-visible:bg-gold focus-visible:text-[#1c1a16]";

/** At most this many dots between the back and next buttons. */
const DOTS = 5;

/**
 * Home's closing row (the design's `#contacts`): how to reach the company over a photograph, what
 * clients say (one review at a time, moving on every 7 s) with the button to write one, and the
 * office on a map. The details come from Admin › Settings; anything not filled in is left out.
 */
export function HomeContacts({ reviews }: { reviews: ContactReview[] }) {
  return (
    <section id="contacts" aria-labelledby="contacts-title" className="scroll-mt-[4.375rem]">
      <div className="mx-auto grid max-w-[77.5rem] gap-[1.125rem] px-[5vw] pb-5 min-[1001px]:grid-cols-[1fr_1.25fr_1.2fr]">
        <ContactCard />
        {/* Always shown, even before the first review, so visitors can always write one. */}
        <ReviewsCard reviews={reviews} />
        <MapCard />
      </div>
    </section>
  );
}

/**
 * The contact card: a dark glass panel like the service cards, the gold-ruled title and the details,
 * with the social profiles (Admin › Settings › Social links) as a row of round gold buttons under them.
 */
function ContactCard() {
  const s = useSiteSettings();
  const box = useSiteBox();
  const tel = contactHref("phone", s);
  const mail = contactHref("email", s);
  return (
    <div {...box("box.contacts")} className="glass on-dark flex min-h-[16.25rem] flex-col gap-6 p-[1.875rem] text-white">
      <SiteFill k="box.contacts" layout="flex flex-col gap-6">
      <div className="min-w-0">
        <h2 id="contacts-title" className="mb-5 inline-block border-b border-gold pb-2.5 text-[1.25rem] leading-[1.15] font-bold">
          <UiText id="common:contacts.title" />
        </h2>
        <ul className="grid gap-4">
          {tel && (
            <li className="flex items-center gap-3.5">
              <SiteIcon k="icon.phone" name="contact-phone" className="size-5 shrink-0" />
              <ContactLink channel="phone" href={tel} className="tabular-nums hover:text-[var(--gold-light)]">
                <SiteText k="settings.phone">{s.phone}</SiteText>
              </ContactLink>
            </li>
          )}
          {mail && (
            <li className="flex items-center gap-3.5">
              <SiteIcon k="icon.email" name="contact-email" className="size-5 shrink-0" />
              <ContactLink channel="email" href={mail} className="wrap-anywhere hover:text-[var(--gold-light)]">
                <SiteText k="settings.email">{s.email}</SiteText>
              </ContactLink>
            </li>
          )}
          {s.address && (
            <li className="flex items-center gap-3.5">
              <SiteIcon k="icon.address" name="contact-address" className="size-5 shrink-0" />
              <address className="not-italic"><SiteText k="settings.address">{s.address}</SiteText></address>
            </li>
          )}
        </ul>
      </div>
      <SocialButtons />
      </SiteFill>
    </div>
  );
}

/**
 * The design's reviews: the stars, the quote, who said it; back and next buttons under the card. The
 * "Write a review" button opens the form; what visitors send waits in Admin › Reviews until approved.
 */
function ReviewsCard({ reviews }: { reviews: ContactReview[] }) {
  const { t } = useTranslation("common");
  const { t: th } = useTranslation("home");
  const box = useSiteBox();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [writing, setWriting] = useState(false);
  /** Kept while the dialog is closed, so an accidental Escape or outside click doesn't lose the text. */
  const [draft, setDraft] = useState<ReviewDraft>(EMPTY_REVIEW);
  const count = reviews.length;
  const i = count ? index % count : 0;
  const r = reviews[i] as ContactReview | undefined;
  const step = (by: number) => setIndex((i + by + count) % count);

  useEffect(() => {
    if (reduced || held || writing || count < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((v) => (v + 1) % count);
    }, REVIEW_MS);
    return () => window.clearInterval(id);
  }, [reduced, held, writing, count]);

  return (
    <div
      {...box("box.reviews")}
      className="glass on-dark p-[1.875rem] text-white"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <SiteFill k="box.reviews">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <h2 className="inline-block border-b border-gold pb-2.5 text-[1.25rem] leading-[1.15] font-bold"><UiText id="common:contacts.reviews" /></h2>
        <button
          type="button"
          onClick={() => setWriting(true)}
          aria-haspopup="dialog"
          {...box("box.review-button")}
          className="inline-flex min-h-10 items-center gap-2 rounded-full border-[1.5px] border-gold bg-white/[0.06] px-4 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-gold hover:text-[#1c1a16] focus-visible:bg-gold focus-visible:text-[#1c1a16]"
        >
          <SiteIcon k="icon.write-review" name="pen" className="size-4 shrink-0" strokeWidth={1.75} />
          <UiText id="home:reviews.write" />
        </button>
      </div>
      {r ? (
        <figure {...box("box.review")} className="relative min-h-[9.375rem] rounded-[10px] border border-gold/25 bg-white/[0.05] p-[1.375rem]">
          <SiteFill k="box.review">
          <RatingStars value={r.rating} />
          {/* Visitors' text as written: line breaks kept, long words wrap. */}
          <blockquote key={r.id} className="rise-in mt-2 mb-3.5 text-[0.875rem] break-words whitespace-pre-line">
            <p>„{r.text}“</p>
          </blockquote>
          <figcaption className="min-w-0">
            <b className="block truncate font-semibold">{r.author}</b>
            <span className="block text-[0.75rem] text-[#bdb8ad]">
              {r.role ? r.role : r.date ? <time dateTime={r.date.iso}>{r.date.text}</time> : <UiText id="common:contacts.client" />}
            </span>
          </figcaption>
          </SiteFill>
        </figure>
      ) : (
        <div {...box("box.review")} className="grid min-h-[9.375rem] place-items-center rounded-[10px] border border-gold/25 bg-white/[0.05] p-[1.375rem] text-center">
          <SiteFill k="box.review" row layout="grid place-items-center"><p className="max-w-[26ch] text-[0.875rem] leading-relaxed"><UiText id="home:reviews.empty" /></p></SiteFill>
        </div>
      )}
      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" onClick={() => step(-1)} aria-label={th("reviews.previous")} className={ARROW}>
            <ChevronLeft aria-hidden className="size-[1.125rem] rtl:-scale-x-100" strokeWidth={1.75} />
          </button>
          <ReviewDots index={i} count={count} label={(n) => t("contacts.review", { n, total: count })} onPick={setIndex} />
          <button type="button" onClick={() => step(1)} aria-label={th("reviews.next")} className={ARROW}>
            <ChevronRight aria-hidden className="size-[1.125rem] rtl:-scale-x-100" strokeWidth={1.75} />
          </button>
        </div>
      )}
      </SiteFill>

      <Dialog open={writing} onClose={() => setWriting(false)} title={th("reviews.write")}>
        {/* Mounted only while open, so the spam check starts fresh each time; the draft lives above. */}
        {writing && <ReviewForm values={draft} setValues={setDraft} onSent={() => setDraft(EMPTY_REVIEW)} onClose={() => setWriting(false)} />}
      </Dialog>
    </div>
  );
}

/**
 * Five dots (fewer with fewer reviews) between the back and next buttons, the current one long and
 * gold. With more than five reviews each dot stands for a stretch of them. Read out as "Review 2 of 7".
 */
function ReviewDots({ index, count, label, onPick }: { index: number; count: number; label: (n: number) => string; onPick: (index: number) => void }) {
  const dots = Math.min(count, DOTS);
  // The review a dot jumps to, and the dot the current review falls on.
  const reviewAt = (d: number) => (count <= DOTS ? d : Math.round((d * (count - 1)) / (DOTS - 1)));
  const active = count <= DOTS ? index : Math.round((index * (DOTS - 1)) / (count - 1));
  return (
    <div className="flex items-center">
      <span className="sr-only" aria-live="polite">
        {label(index + 1)}
      </span>
      {Array.from({ length: dots }, (_, d) => (
        <button
          key={d}
          type="button"
          onClick={() => onPick(reviewAt(d))}
          aria-label={label(reviewAt(d) + 1)}
          aria-current={d === active ? "true" : undefined}
          // A 24px target around each small dot.
          className="group grid h-6 w-5 place-items-center"
        >
          <span
            aria-hidden
            className={cx(
              "block h-2 rounded-full transition-[width,background-color] duration-300",
              d === active ? "w-4 bg-gold" : "w-2 bg-white/35 group-hover:bg-white/70",
            )}
          />
        </button>
      ))}
    </div>
  );
}

/** 1–5 gold stars (empty ones dimmed), read out as "4 out of 5 stars". */
function RatingStars({ value }: { value: number }) {
  const { t } = useTranslation("home");
  return (
    <p className="text-[1.125rem] tracking-[3px]" role="img" aria-label={t("reviews.stars", { count: value })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden className={n <= value ? "text-gold" : "text-[#bdb8ad]/45"}>
          ★
        </span>
      ))}
    </p>
  );
}

/** The design's map card: a drawn street plan with the office pin, linking to Google Maps. */
function MapCard() {
  const { t } = useTranslation("common");
  const s = useSiteSettings();
  const siteBox = useSiteBox();
  const href = mapsHref(s) && markerHref(s);
  const body = (
    <SiteFill k="box.map-card">
      <svg aria-hidden viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#fff" strokeWidth={5} className="absolute inset-0 size-full">
        <path d="M0 60h400M0 150h400M80 0v260M210 0v260M320 0v260M0 230L400 20" strokeOpacity={0.8} />
        <path d="M0 200C120 170 220 240 400 180" stroke="#cfdbe0" strokeWidth={22} />
      </svg>
      {/* A little above the middle, so the label has room under the point. */}
      <span className="group absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[60%]">
        <SiteIcon k="icon.map-marker" name="map-marker" className="size-[1.875rem] text-[#B5975B]" own={(props) => <LogoMarker {...props} className="origin-bottom transition-transform group-hover:scale-105 motion-reduce:transition-none" />} />
        <MarkerLabel className="top-full mt-1.5">{s.address.trim() || s.companyName}</MarkerLabel>
      </span>
    </SiteFill>
  );
  const box = "relative block min-h-[13.75rem] overflow-hidden rounded-[12px] bg-[#e7e4dc]";
  return href ? (
    <ContactLink channel="map" href={href} {...siteBox("box.map-card")} className={cx(box, "transition-shadow hover:shadow-[0_8px_28px_rgb(0_0_0/0.28)]")} aria-label={`${t("contacts.map")}: ${s.address} ${t("a11y.opensInNewTab")}`}>
      {body}
    </ContactLink>
  ) : (
    <div role="img" aria-label={t("contacts.map")} {...siteBox("box.map-card")} className={box}>
      {body}
    </div>
  );
}
