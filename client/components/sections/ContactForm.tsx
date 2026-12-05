"use client";

import Script from "next/script";
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CircleCheck, CirclePause, TriangleAlert } from "lucide-react";
import { Trans } from "react-i18next";
import type { TFunction } from "i18next";
import { Button } from "@/components/ui/Button";
import { ChoiceGroup, ChoiceOption, SingleCheckbox } from "@/components/ui/Choice";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { TURNSTILE_SCRIPT_SRC, useTurnstile } from "@/hooks/useTurnstile";
import { useLocale, useTranslation } from "@/i18n/client";
import { track } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import type { PublicContactField, PublicContactSettings } from "@/lib/public-types";
import { cx } from "@/lib/format";

/**
 * The contact form (POST /api/public/inquiries, API_CONTRACTS §5). Its fields are the admin's
 * (Admin › Inquiries › Contact form): the five built-in ones (name, email, phone, subject, message)
 * fill the inquiry's own columns; any others are sent as `answers` by field key. Without fields from
 * the API it shows the original form, worded by the translation files. Its settings may pause it
 * and reword its button, note and thank-you; empty wording keeps the translation files' text.
 */

type Value = string | string[] | boolean;
type Values = Record<string, Value>;
/** Fields with a problem; the message is worked out from the field's type. */
type Errors = Record<string, true>;

const BUILT_IN = new Set(["name", "email", "phone", "subject", "message"]);
/** The original subject choices; their labels are in contact:form.topics. */
const TOPICS = ["house", "apartment", "business", "renovation", "other"] as const;
/** The extra subject choice offered when the visitor arrives from a project page. */
const PROJECT_CHOICE = "__project";
/** The name the admin preview thanks when nothing was typed. */
const SAMPLE_NAME: Record<string, string> = { ka: "ნინო", en: "Nino", ru: "Нино" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NUMBER_RE = /^-?\d{1,15}([.,]\d{1,6})?$/;
const badPhone = (v: string) => v.replace(/\D/g, "").length < 7 || /[^\d\s+()-]/.test(v);
const MAX_LENGTH: Partial<Record<PublicContactField["type"], number>> = { text: 200, textarea: 2000, phone: 40, number: 30 };

/** The form as it was before it could be edited, in the visitor's language. */
function defaultFields(t: TFunction<"contact">): PublicContactField[] {
  const base = { placeholder: "", help: "", options: [] };
  return [
    { ...base, key: "name", type: "text", label: t("form.name"), required: true, width: "half" },
    { ...base, key: "email", type: "email", label: t("form.email"), required: true, width: "half" },
    { ...base, key: "phone", type: "phone", label: t("form.phone"), required: false, width: "half" },
    {
      ...base,
      key: "subject",
      type: "select",
      label: t("form.subject"),
      placeholder: t("form.subjectChoose"),
      required: true,
      width: "half",
      options: TOPICS.map((id) => ({ id, label: t(`form.topics.${id}`) })),
    },
    { ...base, key: "message", type: "textarea", label: t("form.message"), placeholder: t("form.messagePlaceholder"), required: true, width: "full" },
  ];
}

const emptyValue = (f: PublicContactField): Value => (f.type === "checkboxes" ? [] : f.type === "checkbox" ? false : "");
const initialValues = (fields: PublicContactField[]): Values => Object.fromEntries(fields.filter((f) => f.type !== "section").map((f) => [f.key, emptyValue(f)]));
const asText = (v: Value | undefined) => (typeof v === "string" ? v : "");

/** Which visible fields have a problem (the same rules as the API, contact-form.ts). */
export function validateContact(fields: PublicContactField[], values: Values): Errors {
  const e: Errors = {};
  for (const f of fields) {
    if (f.type === "section") continue;
    const v = values[f.key];
    const text = asText(v).trim();
    if (f.key === "name") {
      if (text.length < 2) e.name = true;
    } else if (f.key === "email") {
      if (!EMAIL_RE.test(text)) e.email = true;
    } else if (f.key === "message") {
      if (f.required ? text.length < 20 : false) e.message = true;
    } else if (f.key === "subject" && f.required && text.length < (f.type === "select" ? 1 : 3)) {
      e.subject = true;
    } else if (f.type === "checkbox") {
      if (f.required && v !== true) e[f.key] = true;
    } else if (f.type === "checkboxes") {
      if (f.required && !(Array.isArray(v) && v.length)) e[f.key] = true;
    } else if (!text) {
      if (f.required) e[f.key] = true;
    } else if (f.type === "phone" && badPhone(text)) e[f.key] = true;
    else if (f.type === "number" && !NUMBER_RE.test(text)) e[f.key] = true;
  }
  return e;
}

type Failure = "failed" | "rateLimited" | "spam" | "verify";

type Props = {
  /** The admin's fields; absent → the original form. */
  fields?: PublicContactField[];
  /** The admin's settings; absent → taking messages, in the translation files' words. */
  settings?: PublicContactSettings;
  /**
   * Admin preview: nothing is sent. `onSubmit` runs once the form would have been sent; the admin
   * shows the thank-you by setting `sent`, and `onAgain` runs on its "send another" button.
   */
  preview?: { onSubmit: () => void; sent?: boolean; onAgain?: () => void };
};

export function ContactForm({ fields: given, settings, preview }: Props) {
  const { t } = useTranslation("contact");
  const locale = useLocale();
  const toast = useToast();
  const fields = useMemo(() => given ?? defaultFields(t), [given, t]);
  const [values, setValues] = useState<Values>(() => initialValues(fields));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  /** Fields the server rejected; cleared when the visitor edits them. */
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "closed" | Failure>("idle");
  const [website, setWebsite] = useState(""); // honeypot: people never see or fill it
  /** The chosen subject option (a dropdown subject); the label is what is sent. */
  const [subjectChoice, setSubjectChoice] = useState("");
  /** Subject prefilled by a project page link, offered as the first choice. */
  const [projectSubject, setProjectSubject] = useState("");
  const form = useRef<HTMLFormElement>(null);

  const turnstile = useTurnstile(locale);
  const turnstileOn = turnstile.enabled && !preview;
  const subjectField = fields.find((f) => f.key === "subject");

  // Prefill the subject when arriving from a project page (?subject=...).
  useEffect(() => {
    if (preview) return;
    const subject = new URLSearchParams(window.location.search).get("subject");
    if (!subject) return;
    const text = subject.slice(0, 120);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of browser-only state after hydration
    setProjectSubject(text);
    setSubjectChoice(PROJECT_CHOICE);
    setValues((v) => ({ ...v, subject: text }));
  }, [preview]);

  const errors = { ...validateContact(fields, values), ...serverErrors };

  function message(f: PublicContactField): string {
    const text = asText(values[f.key]).trim();
    if (f.key === "name") return t("validation.name");
    if (f.key === "email") return t("validation.email");
    if (f.key === "message" && text.length < 20 && f.required) return t("validation.message", { length: text.length });
    if (f.type === "phone" && text) return t("validation.phone");
    if (f.type === "number" && text) return t("validation.number");
    if (f.type === "date" && text) return t("validation.date");
    if (f.type === "select" || f.type === "radio") return t("validation.choose");
    if (f.type === "checkboxes") return t("validation.chooseOne");
    if (f.type === "checkbox") return t("validation.tick");
    if (!text && f.required) return t("validation.required");
    return t("validation.invalid");
  }
  const show = (f: PublicContactField) => ((touched[f.key] || serverErrors[f.key]) && errors[f.key] ? message(f) : undefined);
  const hint = (f: PublicContactField) => [f.help, !f.required && f.type !== "checkbox" ? t("form.optional") : ""].filter(Boolean).join(" · ") || undefined;

  const update = (key: string, value: Value) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (serverErrors[key]) {
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };
  const touch = (key: string) => setTouched((x) => ({ ...x, [key]: true }));
  const bind = (key: string) => ({
    name: key,
    value: asText(values[key]),
    onChange: (e: { target: { value: string } }) => update(key, e.target.value),
    onBlur: () => touch(key),
  });

  /** Brings the whole field (label included) into view below the fixed header, then focuses it. */
  const focusField = (key: string) => {
    const control = form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(key)}"]`);
    if (!control) return;
    (control.closest("fieldset, div") ?? control).scrollIntoView({ block: "nearest" });
    control.focus({ preventScroll: true });
  };

  function fail(kind: Failure) {
    setStatus(kind);
    if (kind === "failed") toast({ tone: "error", title: t("toast.failedTitle"), body: t("toast.failedBody") });
  }

  const visibleKeys = fields.filter((f) => f.type !== "section").map((f) => f.key);
  const shown = (key: string) => visibleKeys.includes(key);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (status === "sending") return;
    setTouched(Object.fromEntries(visibleKeys.map((k) => [k, true])));
    const first = visibleKeys.find((k) => errors[k]);
    if (first) {
      focusField(first);
      return;
    }
    if (preview) {
      preview.onSubmit();
      return;
    }
    if (turnstileOn && !turnstile.token) {
      setStatus("verify");
      return;
    }
    setStatus("sending");
    const answers = Object.fromEntries(
      fields
        .filter((f) => !BUILT_IN.has(f.key) && f.type !== "section")
        .map((f) => {
          const v = values[f.key] ?? emptyValue(f);
          return [f.key, typeof v === "string" ? v.trim() : v];
        }),
    );
    try {
      await api<{ received: true }>("/api/public/inquiries", {
        method: "POST",
        body: {
          name: asText(values.name).trim(),
          email: asText(values.email).trim(),
          ...(shown("phone") && asText(values.phone).trim() ? { phone: asText(values.phone).trim() } : {}),
          ...(shown("subject") ? { subject: asText(values.subject).trim() } : {}),
          ...(shown("message") ? { message: asText(values.message).trim() } : {}),
          answers,
          locale,
          website,
          ...(turnstile.token ? { turnstileToken: turnstile.token } : {}),
        },
      });
    } catch (error) {
      // A Turnstile token works once: get a fresh one for the next attempt.
      turnstile.reset();
      if (error instanceof ApiError && error.status === 400 && Object.keys(error.fieldErrors).length) {
        const rejected: Errors = {};
        for (const k of visibleKeys) if (error.fieldErrors[k]?.length) rejected[k] = true;
        if (Object.keys(rejected).length) {
          setServerErrors(rejected);
          setStatus("idle");
          focusField(visibleKeys.find((k) => rejected[k])!);
          return;
        }
      }
      // Paused after this page was made: show the notice instead of the form.
      if (error instanceof ApiError && error.code === "FORM_CLOSED") return setStatus("closed");
      if (error instanceof ApiError && error.status === 429) return fail("rateLimited");
      if (error instanceof ApiError && error.status === 403) return fail("spam");
      return fail("failed");
    }
    setStatus("sent");
    track("generate_lead");
    toast({ tone: "success", title: t("toast.savedTitle"), body: t("toast.savedBody") });
  }

  if (status === "closed" || (settings && !settings.accepting)) {
    return (
      <div className="flex flex-col items-start border border-line bg-card p-8 sm:p-10" role="status">
        <CirclePause aria-hidden className="size-9 text-muted" strokeWidth={1.4} />
        <h3 className="t-h3 mt-6">{t("closed.title")}</h3>
        <p className="mt-3 max-w-md leading-relaxed whitespace-pre-line text-ink-soft">{settings?.closedMessage || t("closed.body")}</p>
      </div>
    );
  }

  if (status === "sent" || preview?.sent) {
    const subject = shown("subject") ? asText(values.subject).trim() : "";
    const name = asText(values.name).trim().split(" ")[0] || (preview ? (SAMPLE_NAME[locale] ?? "") : "");
    const own = (text: string) => text.replaceAll("{name}", name);
    return (
      <div className="flex flex-col items-start border border-line bg-card p-8 sm:p-10" role="status">
        <CircleCheck aria-hidden className="size-9 text-ok" strokeWidth={1.4} />
        <h2 className="t-h3 mt-6">{settings?.successTitle ? own(settings.successTitle) : t("success.title", { name })}</h2>
        {settings?.successBody ? (
          // The admin's own thank-you replaces both default paragraphs.
          <p className="mt-3 max-w-md leading-relaxed whitespace-pre-line text-ink-soft">{own(settings.successBody)}</p>
        ) : (
          <>
            <p className="mt-3 max-w-md leading-relaxed text-ink-soft">
              {subject ? (
                <Trans t={t} i18nKey="success.body" values={{ subject }} components={{ strong: <strong className="font-medium text-ink" /> }} />
              ) : (
                t("success.bodyPlain")
              )}
            </p>
            <p className="mt-4 max-w-md text-[0.9rem] text-muted">{t("success.note")}</p>
          </>
        )}
        <Button
          variant="outline"
          className="mt-8"
          onClick={() => {
            setValues(initialValues(fields));
            setSubjectChoice("");
            setTouched({});
            setServerErrors({});
            setStatus("idle");
            preview?.onAgain?.();
          }}
        >
          {t("success.again")}
        </Button>
      </div>
    );
  }

  const sending = status === "sending";
  const problem = status === "failed" || status === "rateLimited" || status === "spam" || status === "verify" ? status : null;
  const span = (f: PublicContactField) => (f.width === "full" || f.type === "section" ? "sm:col-span-2" : undefined);

  function control(f: PublicContactField) {
    const common = { label: f.label, required: f.required, error: show(f), hint: hint(f), className: span(f) };
    switch (f.type) {
      case "section":
        return (
          <div className="border-t border-line pt-8 first:border-0 first:pt-0 sm:col-span-2">
            <h3 className="t-h3">{f.label}</h3>
            {f.help && <p className="mt-2 max-w-xl text-[0.92rem] leading-relaxed text-muted">{f.help}</p>}
          </div>
        );
      case "textarea":
        return (
          <Field {...common}>
            {(a) => <Textarea {...a} {...bind(f.key)} rows={f.key === "message" ? 6 : 4} disabled={sending} maxLength={f.key === "message" ? 5000 : MAX_LENGTH.textarea} placeholder={f.placeholder || undefined} />}
          </Field>
        );
      case "select":
        if (f.key === "subject") {
          return (
            <Field {...common}>
              {(a) => (
                <Select
                  {...a}
                  name="subject"
                  value={subjectChoice}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSubjectChoice(id);
                    update("subject", id === PROJECT_CHOICE ? projectSubject : (f.options.find((o) => o.id === id)?.label ?? ""));
                  }}
                  onBlur={() => touch("subject")}
                  disabled={sending}
                  className={subjectChoice ? undefined : "text-muted"}
                >
                  <option value="" disabled={f.required}>
                    {f.placeholder || t("form.subjectChoose")}
                  </option>
                  {projectSubject && (
                    <option value={PROJECT_CHOICE} className="text-ink">
                      {projectSubject}
                    </option>
                  )}
                  {f.options.map((o) => (
                    <option key={o.id} value={o.id} className="text-ink">
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          );
        }
        return (
          <Field {...common}>
            {(a) => (
              <Select {...a} {...bind(f.key)} disabled={sending} className={asText(values[f.key]) ? undefined : "text-muted"}>
                <option value="" disabled={f.required}>
                  {f.placeholder || t("form.subjectChoose")}
                </option>
                {f.options.map((o) => (
                  <option key={o.id} value={o.id} className="text-ink">
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        );
      case "radio":
      case "checkboxes": {
        const many = f.type === "checkboxes";
        const chosen = values[f.key];
        return (
          <ChoiceGroup legend={f.label} required={f.required} error={show(f)} hint={hint(f)} className={span(f)} columns={f.width === "full" && f.options.length > 3 ? 2 : 1}>
            {({ invalid }) =>
              f.options.map((o) => (
                <ChoiceOption
                  key={o.id}
                  type={many ? "checkbox" : "radio"}
                  name={f.key}
                  value={o.id}
                  label={o.label}
                  invalid={invalid}
                  disabled={sending}
                  checked={many ? Array.isArray(chosen) && chosen.includes(o.id) : chosen === o.id}
                  onBlur={() => touch(f.key)}
                  onChange={(on) => {
                    if (!many) return update(f.key, o.id);
                    const list = Array.isArray(chosen) ? chosen : [];
                    // Kept in the form's order, whatever order they were ticked in.
                    update(f.key, f.options.map((x) => x.id).filter((id) => (id === o.id ? on : list.includes(id))));
                  }}
                />
              ))
            }
          </ChoiceGroup>
        );
      }
      case "checkbox":
        return (
          <SingleCheckbox
            name={f.key}
            label={f.label}
            required={f.required}
            checked={values[f.key] === true}
            onChange={(on) => {
              update(f.key, on);
              touch(f.key);
            }}
            disabled={sending}
            error={show(f)}
            hint={f.help || undefined}
            className={span(f)}
          />
        );
      default: {
        const kind =
          f.key === "name"
            ? { autoComplete: "name", maxLength: 100 }
            : f.type === "email"
              ? { type: "email", autoComplete: "email", inputMode: "email" as const, maxLength: 254 }
              : f.type === "phone"
                ? { type: "tel", autoComplete: f.key === "phone" ? "tel" : "off", inputMode: "tel" as const, maxLength: 40 }
                : f.type === "number"
                  ? { inputMode: "decimal" as const, maxLength: 30 }
                  : f.type === "date"
                    ? { type: "date" }
                    : { maxLength: f.key === "subject" ? 120 : MAX_LENGTH.text };
        return <Field {...common}>{(a) => <Input {...a} {...bind(f.key)} {...kind} disabled={sending} placeholder={f.placeholder || undefined} />}</Field>;
      }
    }
  }

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2" aria-describedby="form-note">
      {turnstileOn && <Script src={TURNSTILE_SCRIPT_SRC} strategy="afterInteractive" onReady={turnstile.onScriptLoad} />}
      {problem && (
        <div role="alert" className="flex items-start gap-3 border border-danger/30 bg-danger-soft px-4 py-3 text-[0.9rem] text-danger sm:col-span-2">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t(`form.${problem}`)}
        </div>
      )}
      {fields.map((f) => (
        <Fragment key={f.key}>{control(f)}</Fragment>
      ))}

      {/* Honeypot: hidden from people and screen readers; bots that fill it are quietly ignored by the API. */}
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>
          {t("form.website")}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      {turnstileOn && <div ref={turnstile.widgetRef} className="min-h-[65px] sm:col-span-2" />}

      <div className="flex flex-col gap-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p id="form-note" className="max-w-sm text-[0.8rem] text-muted">
          {settings?.note || t("form.note")}
        </p>
        <Button type="submit" size="lg" loading={sending}>
          {sending ? t("form.sending") : problem && problem !== "verify" ? t("form.retry") : settings?.submit || t("form.submit")}
        </Button>
      </div>
    </form>
  );
}
