"use client";

import type { TextEditing } from "@/components/live-edit/TextEditing";
import { sectionTexts } from "@/components/sections/texts";
import { Img } from "@/components/ui/Img";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { IMAGES } from "@/data/images";
import { useTranslation } from "@/i18n/client";
import type { RichTextDoc } from "@/lib/api";
import { cx } from "@/lib/format";
import type { ElementStyles } from "@/lib/style";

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
export function AboutSection({ content, elements, ed }: { content?: AboutContent; elements?: ElementStyles; ed?: TextEditing } = {}) {
  const x = sectionTexts(elements, ed);
  const { t } = useTranslation("home");
  const { t: tc } = useTranslation("company");
  const pillars = content ? content.points : tc("pillars", { returnObjects: true });
  const stats = content ? content.stats : tc("stats", { returnObjects: true });
  const image = content ? content.image : { src: IMAGES["site-team"].src, alt: t("about.imageAlt") };
  const eyebrow = content ? content.eyebrow : t("about.eyebrow");
  const link = content ? content.link : { label: t("about.link"), href: "/about" };
  const right = content?.imageSide === "right";
  return (
    <section className="py-[clamp(2.5rem,5vw,3.5rem)]" aria-labelledby="about-title">
      <div className="shell grid max-w-[77.5rem] grid-cols-[minmax(0,1fr)] gap-[1.125rem] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {image && (
          <div {...x.box("frame", { label: "Photo frame", kind: "frame" })} className={cx("relative min-h-[17.5rem] overflow-hidden rounded-[12px] max-lg:aspect-[4/3]", right && "lg:order-2")}>
            <Img marks={x.photo("image")} src={image.src} alt={image.alt} sizes="(min-width: 1240px) 540px, (min-width: 1024px) 45vw, 100vw" />
          </div>
        )}

        <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-[1.125rem] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]", !image && "lg:col-span-2")}>
          <div {...x.box("panel", { label: "Panel" })} className="glass flex flex-col items-start p-7">
            {x.fill("panel", <>
            {(eyebrow || ed) && (
              <p className="text-[0.7rem] font-semibold tracking-[0.2em] text-gold uppercase">
                {x.text("eyebrow", eyebrow, { label: "Small line above the title", placeholder: "Small line above the title (optional)", maxLength: 80 })}
              </p>
            )}
            <h2 id="about-title" className={cx("font-display text-[1.875rem] leading-[1.15] text-balance wrap-anywhere [&:lang(ka)]:text-[1.65rem]", (eyebrow || ed) && "mt-2")}>
              {x.text("title", content ? content.title : t("about.title"), { label: "Title", maxLength: 150 })}
            </h2>
            {ed || content ? (
              (ed || !!content?.doc?.content?.length) && <div className="mt-4">{x.doc("doc", content?.doc, { label: "Text", className: "space-y-3.5 leading-relaxed text-ink-soft" })}</div>
            ) : (
              <p className="mt-4 leading-relaxed text-ink-soft">{t("about.body")}</p>
            )}
            {ed ? (
              <span {...x.box("link", { label: "Button", kind: "button" })} className={buttonClass("outline", "md", "mt-6")}>
                {ed.text("link.label", { label: "Link label", placeholder: "Link label (optional)", maxLength: 60 })}
              </span>
            ) : (
              link && (
                <ButtonLink href={link.href} variant="outline" className="mt-6" {...x.box("link", { label: "Button", kind: "button" })}>
                  {x.text("link.label", link.label, { label: "Link label" })}
                </ButtonLink>
              )
            )}
            </>, { layout: "flex flex-col items-start" })}
          </div>

          {stats.length > 0 && (
            <dl {...x.box("figures", { label: "Figures panel" })} className="glass flex flex-col justify-center gap-1 p-7">
              {x.fill("figures", stats.map((s, i) => (
                // The figure reads first; the label (dt, first in the markup) sits under it.
                <div key={i} className="my-2 flex flex-col border-s border-gold ps-[1.125rem]">
                  <dt className="order-2 text-[0.82rem] text-[#cfcac0]">
                    {x.text(`stats.${i}.label`, s.label, { label: `Figure ${i + 1}: what it counts`, maxLength: 80 })}
                  </dt>
                  <dd className="order-1 font-[Arial,var(--font-arimo),sans-serif] text-[2rem] leading-[1.1] text-white tabular-nums">
                    {x.text(`stats.${i}.value`, s.value, { label: `Figure ${i + 1}: number`, maxLength: 20 })}
                  </dd>
                </div>
              )), { layout: "flex flex-col justify-center gap-1" })}
            </dl>
          )}
        </div>

        {pillars.length > 0 && (
          <ul className="grid gap-[1.125rem] sm:grid-cols-3 lg:col-span-2">
            {pillars.map(({ title, body }, i) => (
              <li key={i} {...x.box(`points.${i}`, { label: "Card" })} className="glass p-7">
                {x.fill(`points.${i}`, <>
                <h3 className="text-[1.15rem] leading-snug font-semibold [&:lang(ka)]:font-normal">
                  {x.text(`points.${i}.title`, title, { label: `Point ${i + 1} title`, maxLength: 120 })}
                </h3>
                <p className="mt-3 text-[0.92rem] leading-relaxed text-ink-soft before:text-[var(--gold-soft)] before:content-['•_']">
                  {x.text(`points.${i}.body`, body, { label: `Point ${i + 1} text`, maxLength: 400, multiline: true })}
                </p>
                </>)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
