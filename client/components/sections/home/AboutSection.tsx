"use client";

import { RichText } from "@/components/RichText";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { Img } from "@/components/ui/Img";
import { TextLink, textLinkClass } from "@/components/ui/Button";
import { IMAGES } from "@/data/images";
import { useTranslation } from "@/i18n/client";
import type { RichTextDoc } from "@/lib/api";
import { cx } from "@/lib/format";

/** The editable texts and photo (a feature section with the "teaser" look, in the database). */
export type AboutContent = {
  image: { src: string; alt: string } | null;
  imageSide: "left" | "right";
  eyebrow: string;
  title: string;
  doc: RichTextDoc;
  points: { title: string; body: string }[];
  stats: { value: string; label: string }[];
  link: { label: string; href: string } | null;
};

/**
 * Who the company is: one statement, three differentiators and the key numbers. A client
 * component so its text follows the active language when it is switched in place.
 * `content`: the texts from the database; without it, the built-in texts.
 * `ed`: in the live editor, the texts are edited in place (the link is drawn without its address).
 */
export function AboutSection({ content, ed }: { content?: AboutContent; ed?: TextEditing } = {}) {
  const { t } = useTranslation("home");
  const { t: tc } = useTranslation("company");
  const pillars = content ? content.points : tc("pillars", { returnObjects: true });
  const stats = content ? content.stats : tc("stats", { returnObjects: true });
  const image = content ? content.image : { src: IMAGES["site-team"].src, alt: t("about.imageAlt") };
  const eyebrow = content ? content.eyebrow : t("about.eyebrow");
  const link = content ? content.link : { label: t("about.link"), href: "/about" };
  const right = content?.imageSide === "right";
  return (
    <section className="py-[clamp(4rem,9vw,7rem)]" aria-labelledby="about-title">
      <div className="shell grid gap-10 lg:grid-cols-12 lg:gap-12">
        {image && (
          <div className={cx("relative aspect-[4/3] overflow-hidden lg:col-span-5 lg:aspect-auto", right && "lg:order-2")}>
            <Img
              src={image.src}
              alt={image.alt}
              sizes="(min-width: 1024px) 40vw, 100vw"
            />
          </div>
        )}

        <div className="lg:col-span-7">
          {(eyebrow || ed) && (
            <p className="t-eyebrow text-muted">
              {ed ? ed.text("eyebrow", { label: "Small line above the title", placeholder: "Small line above the title (optional)", maxLength: 80 }) : eyebrow}
            </p>
          )}
          <h2 id="about-title" className={cx("t-h2", (eyebrow || ed) && "mt-4", "max-w-[20ch]")}>
            {ed ? ed.text("title", { label: "Title", maxLength: 150 }) : content ? content.title : t("about.title")}
          </h2>
          {ed ? (
            <div className="mt-5">{ed.doc("doc", { label: "Text", className: "max-w-2xl space-y-4 leading-relaxed text-ink-soft" })}</div>
          ) : content ? (
            content.doc?.content?.length ? <RichText doc={content.doc} className="mt-5 max-w-2xl space-y-4 leading-relaxed text-ink-soft" /> : null
          ) : (
            <p className="mt-5 max-w-2xl leading-relaxed text-ink-soft">
              {t("about.body")}
            </p>
          )}

          {pillars.length > 0 && (
            <ul className="mt-10 grid gap-6 border-t border-line pt-6 sm:grid-cols-3">
              {pillars.map(({ title, body }, i) => (
                <li key={i}>
                  <h3 className="t-h3">{ed ? ed.text(`points.${i}.title`, { label: `Point ${i + 1} title`, maxLength: 120 }) : title}</h3>
                  <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-soft">
                    {ed ? ed.text(`points.${i}.body`, { label: `Point ${i + 1} text`, maxLength: 400, multiline: true }) : body}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {stats.length > 0 && (
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-6 sm:grid-cols-4">
              {stats.map((s, i) => (
                <div key={i}>
                  <dt className="t-meta text-muted">{ed ? ed.text(`stats.${i}.label`, { label: `Figure ${i + 1}: what it counts`, maxLength: 80 }) : s.label}</dt>
                  <dd className="t-figure mt-3">
                    {ed ? ed.text(`stats.${i}.value`, { label: `Figure ${i + 1}: number`, maxLength: 20 }) : s.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {ed ? (
            <span className={textLinkClass("mt-10")}>{ed.text("link.label", { label: "Link label", placeholder: "Link label (optional)", maxLength: 60 })}</span>
          ) : (
            link && (
              <TextLink href={link.href} className="mt-10">
                {link.label}
              </TextLink>
            )
          )}
        </div>
      </div>
    </section>
  );
}
