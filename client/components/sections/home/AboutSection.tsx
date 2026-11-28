"use client";

import { RichText } from "@/components/RichText";
import { Img } from "@/components/ui/Img";
import { TextLink } from "@/components/ui/Button";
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
 */
export function AboutSection({ content }: { content?: AboutContent } = {}) {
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
          {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
          <h2 id="about-title" className={cx("t-h2", eyebrow && "mt-4", "max-w-[20ch]")}>
            {content ? content.title : t("about.title")}
          </h2>
          {content ? (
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
                  <h3 className="t-h3">{title}</h3>
                  <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-soft">{body}</p>
                </li>
              ))}
            </ul>
          )}

          {stats.length > 0 && (
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-6 sm:grid-cols-4">
              {stats.map((s, i) => (
                <div key={i}>
                  <dt className="t-meta text-muted">{s.label}</dt>
                  <dd className="t-figure mt-3">
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {link && (
            <TextLink href={link.href} className="mt-10">
              {link.label}
            </TextLink>
          )}
        </div>
      </div>
    </section>
  );
}
