"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { ContactLink } from "@/components/contact/ContactLink";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { Dialog } from "@/components/ui/Dialog";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { mapsHref } from "@/lib/contact";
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

/** The reviews' back and next buttons: round, gold-ruled, filled gold on hover. */
const ARROW =
  "grid size-10 place-items-center rounded-full border-[1.5px] border-gold bg-white/75 text-ink shadow-[0_2px_8px_rgb(0_0_0/0.12)] transition-colors hover:border-gold hover:bg-gold hover:text-[#1c1a16] focus-visible:bg-gold focus-visible:text-[#1c1a16]";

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

const ICON = { className: "size-5 shrink-0", fill: "none", stroke: "currentColor", strokeWidth: 1.5, viewBox: "0 0 24 24", "aria-hidden": true } as const;

/** The design's contact card: a dark wash over the terrace photo, the gold-ruled title and the details. */
function ContactCard() {
  const { t } = useTranslation("common");
  const s = useSiteSettings();
  const tel = contactHref("phone", s);
  const mail = contactHref("email", s);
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
      className="p-[1.875rem]"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <h2 className="text-[1rem] leading-[1.15] font-bold">{t("contacts.reviews")}</h2>
        <button
          type="button"
          onClick={() => setWriting(true)}
          aria-haspopup="dialog"
          className="inline-flex min-h-10 items-center gap-2 rounded-full border-[1.5px] border-gold bg-white/75 px-4 text-[0.8125rem] font-semibold text-ink shadow-[0_2px_8px_rgb(0_0_0/0.08)] transition-colors hover:bg-gold hover:text-[#1c1a16] focus-visible:bg-gold focus-visible:text-[#1c1a16]"
        >
          <PenLine aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
          {th("reviews.write")}
        </button>
      </div>
      {r ? (
        <figure className="glass relative min-h-[9.375rem] p-[1.375rem]">
          <RatingStars value={r.rating} />
          {/* Visitors' text as written: line breaks kept, long words wrap. */}
          <blockquote key={r.id} className="rise-in mt-2 mb-3.5 text-[0.875rem] break-words whitespace-pre-line">
            <p>„{r.text}“</p>
          </blockquote>
          <figcaption className="min-w-0">
            <b className="block truncate font-semibold">{r.author}</b>
            <span className="block text-[0.75rem] text-[#bdb8ad]">
              {r.role ? r.role : r.date ? <time dateTime={r.date.iso}>{r.date.text}</time> : t("contacts.client")}
            </span>
          </figcaption>
        </figure>
      ) : (
        <div className="glass grid min-h-[9.375rem] place-items-center p-[1.375rem] text-center">
          <p className="max-w-[26ch] text-[0.875rem] leading-relaxed">{th("reviews.empty")}</p>
        </div>
      )}
      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" onClick={() => step(-1)} aria-label={th("reviews.previous")} className={ARROW}>
            <ChevronLeft aria-hidden className="size-[1.125rem] rtl:-scale-x-100" strokeWidth={1.75} />
          </button>
          <span className="min-w-[3ch] text-center text-[0.875rem] font-medium tabular-nums text-ink">
            <span className="sr-only">{t("contacts.review", { n: i + 1, total: count })}</span>
            <span aria-hidden>
              {i + 1} / {count}
            </span>
          </span>
          <button type="button" onClick={() => step(1)} aria-label={th("reviews.next")} className={ARROW}>
            <ChevronRight aria-hidden className="size-[1.125rem] rtl:-scale-x-100" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <Dialog open={writing} onClose={() => setWriting(false)} title={th("reviews.write")}>
        {/* Mounted only while open, so the spam check starts fresh each time; the draft lives above. */}
        {writing && <ReviewForm values={draft} setValues={setDraft} onSent={() => setDraft(EMPTY_REVIEW)} onClose={() => setWriting(false)} />}
      </Dialog>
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
