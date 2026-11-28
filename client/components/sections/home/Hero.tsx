"use client";

import { Trans } from "react-i18next";
import { HouseViewer } from "@/components/3d/house/HouseViewer";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { useTranslation } from "@/i18n/client";
import { factColumns } from "@/lib/builtin-layout";
import { cx } from "@/lib/format";

/** The hero's editable texts (Home's hero section in the database). */
export type HeroContent = {
  title: string;
  lead: string;
  primary: { label: string; href: string } | null;
  secondary: { label: string; href: string } | null;
  facts: { label: string; value: string }[];
};

/**
 * Homepage opening: what the company does, the two main actions and three key facts, beside a
 * 3D house that builds itself. A client component so its text always follows the active language
 * (it reads the same translation provider as the header when the language is switched in place).
 * `content`: the texts from the database; without it, the built-in texts.
 * `ed`: in the live editor, the texts are edited in place (the buttons are drawn without their links).
 */
export function Hero({ content, ed }: { content?: HeroContent; ed?: TextEditing } = {}) {
  const { t } = useTranslation("home");
  const { t: tc } = useTranslation("company");
  const { t: th } = useTranslation("house");
  const facts = content ? content.facts : tc("heroFacts", { returnObjects: true });
  const lead = content ? content.lead : t("hero.lead");
  const primary = content ? content.primary : { label: t("hero.primaryCta"), href: "/contact" };
  const secondary = content ? content.secondary : { label: t("hero.secondaryCta"), href: "/projects" };
  return (
    <section className="pt-(--header-h)" aria-labelledby="hero-title">
      <div className="shell grid gap-10 py-[clamp(2rem,6vw,4.5rem)] lg:grid-cols-12 lg:items-center lg:gap-12">
        <div className="lg:col-span-6">
          <h1 id="hero-title" className="t-h1 rise-in">
            {ed ? ed.text("title", { label: "Title", maxLength: 200 }) : content ? content.title : <Trans t={t} i18nKey="hero.title" components={{ em: <span /> }} />}
          </h1>
          <hr className="rule-gold rise-in mt-8 w-24" style={{ "--d": "80ms" } as React.CSSProperties} />
          {(lead || ed) && (
            <p className="t-lead rise-in mt-8 max-w-[34rem] text-ink-soft" style={{ "--d": "120ms" } as React.CSSProperties}>
              {ed ? ed.text("lead", { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true }) : lead}
            </p>
          )}
          {/* On phones the two actions stack at full width instead of two ragged lengths. */}
          {(primary || secondary) && (
            <div className="rise-in mt-8 flex flex-wrap gap-3" style={{ "--d": "180ms" } as React.CSSProperties}>
              {ed ? (
                <>
                  <span className={buttonClass("primary", "lg", "max-sm:w-full")}>
                    {ed.text("primary.label", { label: "Main button label", placeholder: "Main button label (optional)", maxLength: 40, className: "select-text" })}
                  </span>
                  <span className={buttonClass("outline", "lg", "max-sm:w-full")}>
                    {ed.text("secondary.label", { label: "Second button label", placeholder: "Second button label (optional)", maxLength: 40, className: "select-text" })}
                  </span>
                </>
              ) : (
                <>
                  {primary && (
                    <ButtonLink href={primary.href} size="lg" className="max-sm:w-full">
                      {primary.label}
                    </ButtonLink>
                  )}
                  {secondary && (
                    <ButtonLink href={secondary.href} size="lg" variant="outline" className="max-sm:w-full">
                      {secondary.label}
                    </ButtonLink>
                  )}
                </>
              )}
            </div>
          )}
          {facts.length > 0 && (
            <dl className={cx("mt-10 grid gap-x-4 border-t border-line pt-5 sm:gap-x-6", factColumns(facts.length))}>
              {facts.map(({ label, value }, i) => (
                <div key={i}>
                  <dt className="t-meta text-muted">{ed ? ed.text(`facts.${i}.label`, { label: `Fact ${i + 1} label`, maxLength: 60 }) : label}</dt>
                  <dd className="mt-1 text-[0.85rem] leading-snug sm:text-[0.95rem]">{ed ? ed.text(`facts.${i}.value`, { label: `Fact ${i + 1} value`, maxLength: 40 }) : value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <figure className="min-w-0 lg:col-span-6 lg:self-start">
          <HouseViewer className="aspect-[4/3] text-ink/45 [--drawing-bg:var(--paper)] lg:aspect-[6/5] xl:aspect-[5/4]" />
          <figcaption className="t-meta mt-3 text-muted">{th("ui.disclaimer")}</figcaption>
        </figure>
      </div>
    </section>
  );
}
