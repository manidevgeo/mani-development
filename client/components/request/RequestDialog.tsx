"use client";

import Script from "next/script";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CirclePause, X } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { TURNSTILE_SCRIPT_SRC, useTurnstile } from "@/hooks/useTurnstile";
import type { TFunction } from "i18next";
import { useLocale, useTranslation } from "@/i18n/client";
import { track } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { cx } from "@/lib/format";
import type { PublicRequestField, PublicRequestForm, PublicRequestSettings } from "@/lib/public-types";

/** A service the visitor can pick in the form (the visible services, in their order). */
export type RequestService = { slug: string; title: string };

type RequestApi = { open: (serviceSlug?: string) => void };
const RequestContext = createContext<RequestApi>({ open: () => {} });

/** Opens the request form, optionally with a service chosen. */
export const useRequest = () => useContext(RequestContext);

/**
 * The website's request form (the design's "Request" dialog), sent as a callback request
 * (POST /api/public/inquiries/callback). Its fields and wording are the admin's (Admin › Inquiries ›
 * Request form): name and phone always, the service (its choices are the visible services), and any
 * fields the admin added, sent as `answers` by key. Without the admin's form it shows the original
 * one, worded by the translation files.
 *
 * Opened by any link to `/#request` on the page (the hero's button, the About page's call to
 * action, any button an admin points there, a service's page, which names its service in `data-service`). Without JavaScript such a
 * link simply goes to Home.
 */
export function RequestProvider({ services, form, children }: { services: RequestService[]; form: PublicRequestForm | null; children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; service: string; key: number }>({ open: false, service: "", key: 0 });
  const open = useCallback(
    (serviceSlug?: string) => setState((s) => ({ open: true, service: serviceSlug ?? "", key: s.key + 1 })),
    [],
  );
  const value = useMemo(() => ({ open }), [open]);

  // Capture phase, so the link's own client-side navigation never starts.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.hash !== "#request") return;
      e.preventDefault();
      open(link.dataset.service);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [open]);

  return (
    <RequestContext.Provider value={value}>
      {children}
      <RequestDialog
        open={state.open}
        // A fresh form each time it opens.
        formKey={state.key}
        initialService={state.service}
        services={services}
        form={form}
        onClose={() => setState((s) => ({ ...s, open: false }))}
      />
    </RequestContext.Provider>
  );
}

function RequestDialog({
  open,
  formKey,
  initialService,
  services,
  form,
  onClose,
}: {
  open: boolean;
  formKey: number;
  initialService: string;
  services: RequestService[];
  form: PublicRequestForm | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
      if (opener.current instanceof HTMLElement) opener.current.focus();
    }
  }, [open]);

  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal m-auto w-[min(30rem,92vw)] overflow-visible bg-transparent p-0"
    >
      <RequestCard titleId={titleId} settings={form?.settings ?? null}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("a11y.closeDialog")}
          className="absolute top-2 end-2 grid size-11 place-items-center text-white/80 transition-colors hover:text-white"
        >
          <X aria-hidden className="size-6" strokeWidth={1.5} />
        </button>
        {open && <RequestForm key={formKey} initialService={initialService} services={services} fields={form?.fields} settings={form?.settings ?? undefined} />}
      </RequestCard>
    </dialog>
  );
}

/** The dialog's dark card with its heading and intro (shared with the admin preview). */
export function RequestCard({ titleId, settings, children, className }: { titleId?: string; settings: PublicRequestSettings | null; children: ReactNode; className?: string }) {
  const { t } = useTranslation("common");
  return (
    <div className={cx("relative max-h-[90dvh] overflow-y-auto rounded-[12px] border border-[rgb(181_151_91/0.4)] bg-[#1b1a17] px-[1.625rem] py-[1.875rem] text-white", className)}>
      <h2 id={titleId} className="pe-10 text-[1.5rem] leading-tight font-bold">
        {settings?.title || t("request.title")}
      </h2>
      {settings?.intro && <p className="mt-2 text-[0.9rem] leading-relaxed text-[#bdb8ad]">{settings.intro}</p>}
      {children}
    </div>
  );
}

// ── The form ─────────────────────────────────────────────────────────────────────────────────

type Value = string | string[] | boolean;
type Values = Record<string, Value>;
type FieldProblem = "required" | "invalidPhone" | "invalidEmail" | "invalidNumber" | "invalidDate" | "invalidValue";
type FormProblem = "verify" | "closed" | "rateLimited" | "spam" | "failed";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NUMBER_RE = /^-?\d{1,15}([.,]\d{1,6})?$/;
const badPhone = (v: string) => v.replace(/\D/g, "").length < 7 || /[^\d\s+()-]/.test(v);
const MAX_LENGTH: Partial<Record<PublicRequestField["type"], number>> = { text: 200, textarea: 2000, phone: 40, email: 254, number: 30 };
const BUILT_IN = new Set(["name", "phone", "service"]);
/** The name the admin preview thanks when nothing was typed. */
const SAMPLE_NAME: Record<string, string> = { ka: "ნინო", en: "Nino", ru: "Нино" };

const FIELD =
  "block w-full rounded-[6px] border border-[rgb(181_151_91/0.35)] bg-[#26241f] p-[0.8125rem] text-[1rem] text-white outline-none transition-colors [color-scheme:dark] placeholder:text-white/40 focus:border-gold disabled:opacity-60 aria-[invalid=true]:border-[#ff8a6b]";
const LABEL = "mb-1.5 block text-[0.8125rem] text-[#bdb8ad]";
const BOX = "size-[1.125rem] shrink-0 accent-[#b5975b]";

/** The form as it was before it could be edited, in the visitor's language. */
function defaultFields(t: TFunction<"common">): PublicRequestField[] {
  const base = { help: "", options: [], width: "full" as const };
  return [
    { ...base, key: "name", type: "text", label: t("request.name"), placeholder: "", required: true },
    { ...base, key: "phone", type: "phone", label: t("request.phone"), placeholder: "+995", required: true },
    { ...base, key: "service", type: "select", label: t("request.service"), placeholder: t("request.chooseService"), required: false },
  ];
}

const emptyValue = (f: PublicRequestField): Value => (f.type === "checkboxes" ? [] : f.type === "checkbox" ? false : "");
const asText = (v: Value | undefined) => (typeof v === "string" ? v : "");

/** Which visible fields have a problem (the same rules as the API, request-form.ts). */
function validate(fields: PublicRequestField[], values: Values): Record<string, FieldProblem> {
  const e: Record<string, FieldProblem> = {};
  for (const f of fields) {
    if (f.type === "section") continue;
    const v = values[f.key];
    const text = asText(v).trim();
    if (f.key === "name") {
      if (text.length < 2) e.name = "required";
    } else if (f.type === "checkbox") {
      if (f.required && v !== true) e[f.key] = "required";
    } else if (f.type === "checkboxes") {
      if (f.required && !(Array.isArray(v) && v.length)) e[f.key] = "required";
    } else if (!text) {
      if (f.required || f.key === "phone") e[f.key] = "required";
    } else if (f.type === "phone" && badPhone(text)) e[f.key] = "invalidPhone";
    else if (f.type === "email" && !EMAIL_RE.test(text)) e[f.key] = "invalidEmail";
    else if (f.type === "number" && !NUMBER_RE.test(text)) e[f.key] = "invalidNumber";
  }
  return e;
}

/** The API's field error codes, as the problem shown under the field. */
function fromApiCode(code: string | undefined): FieldProblem {
  switch (code) {
    case "required":
    case "too_small":
      return "required";
    case "invalid_phone":
      return "invalidPhone";
    case "invalid_email":
      return "invalidEmail";
    case "invalid_number":
      return "invalidNumber";
    case "invalid_date":
      return "invalidDate";
    default:
      return "invalidValue";
  }
}

type FormProps = {
  initialService?: string;
  services: RequestService[];
  /** The admin's fields; absent → the original form. */
  fields?: PublicRequestField[];
  /** The admin's settings; absent → taking requests, in the translation files' words. */
  settings?: PublicRequestSettings;
  /**
   * Admin preview: nothing is sent. `onSubmit` runs once the form would have been sent; the admin
   * shows the thank-you by setting `sent`, and `onAgain` resets it.
   */
  preview?: { onSubmit: () => void; sent?: boolean; onAgain?: () => void };
};

export function RequestForm({ initialService = "", services, fields: given, settings, preview }: FormProps) {
  const { t } = useTranslation("common");
  const locale = useLocale();
  // The service's choices are the website's services: without any, the question is left out.
  const fields = useMemo(
    () => (given?.length ? given : defaultFields(t)).filter((f) => f.key !== "service" || services.length > 0),
    [given, services.length, t],
  );
  const [values, setValues] = useState<Values>(() => {
    const start = Object.fromEntries(fields.filter((f) => f.type !== "section").map((f) => [f.key, emptyValue(f)]));
    if (services.some((s) => s.slug === initialService)) start.service = initialService;
    return start;
  });
  const [website, setWebsite] = useState(""); // honeypot: people never see or fill it
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [errors, setErrors] = useState<Record<string, FieldProblem>>({});
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { enabled: turnstileOn, token, widgetRef, reset, onScriptLoad } = useTurnstile(locale);
  const baseId = useId();
  const problemId = `${baseId}-problem`;
  const sending = status === "sending";
  const turnstile = turnstileOn && !preview;

  const set = (key: string, value: Value) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => (void _gone, rest));
  };
  const focusFirst = (keys: string[]) => {
    const first = fields.find((f) => keys.includes(f.key));
    if (first) formRef.current?.querySelector<HTMLElement>(`[data-field="${first.key}"]`)?.focus();
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const found = validate(fields, values);
    setErrors(found);
    if (Object.keys(found).length) {
      setProblem(null);
      return focusFirst(Object.keys(found));
    }
    if (preview) return preview.onSubmit();
    if (turnstile && !token) return setProblem("verify");
    setProblem(null);
    setStatus("sending");
    const answers = Object.fromEntries(
      fields
        .filter((f) => !BUILT_IN.has(f.key) && f.type !== "section")
        .map((f) => {
          const v = values[f.key];
          return [f.key, typeof v === "string" ? v.trim() : v] as const;
        })
        .filter(([, v]) => v !== "" && v !== false && !(Array.isArray(v) && v.length === 0)),
    );
    try {
      await api<{ received: true }>("/api/public/inquiries/callback", {
        method: "POST",
        body: {
          name: asText(values.name).trim(),
          phone: asText(values.phone).trim(),
          service: services.find((s) => s.slug === values.service)?.title ?? "",
          // Decides who is emailed about it (Admin › Email notifications, by service).
          ...(services.some((s) => s.slug === values.service) ? { serviceSlug: values.service } : {}),
          answers,
          locale,
          website,
          ...(token ? { turnstileToken: token } : {}),
        },
      });
    } catch (error) {
      reset(); // a Turnstile token works once
      setStatus("idle");
      if (error instanceof ApiError && error.status === 400 && Object.keys(error.fieldErrors).length) {
        const fromApi = Object.fromEntries(Object.entries(error.fieldErrors).map(([key, issues]) => [key.replace(/^answers\./, ""), fromApiCode(issues[0]?.code)]));
        setErrors(fromApi);
        return focusFirst(Object.keys(fromApi));
      }
      if (error instanceof ApiError && error.code === "FORM_CLOSED") return setProblem("closed");
      if (error instanceof ApiError && error.status === 429) return setProblem("rateLimited");
      if (error instanceof ApiError && error.status === 403) return setProblem("spam");
      return setProblem("failed");
    }
    setStatus("sent");
    track("generate_lead");
  }

  if (settings && !settings.accepting) {
    return (
      <p role="status" className="mt-4 flex items-start gap-2.5 text-[0.95rem] leading-relaxed text-[#d4ba84]">
        <CirclePause aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.5} />
        <span>{settings.closedMessage || t("request.closed")}</span>
      </p>
    );
  }

  if (status === "sent" || preview?.sent) {
    const firstName = asText(values.name).trim().split(/\s+/)[0] || (preview ? (SAMPLE_NAME[locale] ?? SAMPLE_NAME.en) : "");
    return (
      <div role="status" className="mt-4">
        <p className="text-[1rem] leading-relaxed whitespace-pre-line text-[#d4ba84]">
          {settings?.success ? settings.success.replace(/\{name\}/g, firstName) : t("request.sent")}
        </p>
        {preview?.onAgain && (
          <button type="button" onClick={preview.onAgain} className="mt-4 text-[0.875rem] text-white/70 underline underline-offset-4 hover:text-white">
            {t("request.again")}
          </button>
        )}
      </div>
    );
  }

  const failed = Object.keys(errors).length > 0;
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-describedby={problem ? problemId : undefined}>
      {turnstile && <Script src={TURNSTILE_SCRIPT_SRC} strategy="afterInteractive" onReady={onScriptLoad} />}
      <div className="mt-2 grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        {fields.map((f) => (
          <RequestField
            key={f.key}
            id={`${baseId}-${f.key}`}
            field={f}
            value={values[f.key]}
            services={services}
            problem={errors[f.key]}
            disabled={sending}
            onChange={(v) => set(f.key, v)}
          />
        ))}
      </div>

      {/* Honeypot: hidden from people and screen readers; bots that fill it are quietly ignored by the API. */}
      <div aria-hidden className="absolute -start-[10000px] h-px w-px overflow-hidden">
        <label>
          website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      {turnstile && <div ref={widgetRef} className="mt-4 min-h-[65px]" />}

      {(problem || failed) && (
        <p id={problemId} role="alert" className="mt-4 text-[0.9rem] text-[#ff8a6b]">
          {problem ? t(`request.${problem}`) : t("request.fix")}
        </p>
      )}

      <button type="submit" className={buttonClass("accent", "lg", "mt-[1.375rem] w-full")} disabled={sending}>
        {sending ? t("request.sending") : settings?.submit || t("request.send")}
      </button>
      {settings?.note && <p className="mt-3 text-[0.78rem] leading-relaxed text-white/55">{settings.note}</p>}
    </form>
  );
}

const AUTOCOMPLETE: Record<string, string> = { name: "name", phone: "tel" };

function RequestField({
  id,
  field: f,
  value,
  services,
  problem,
  disabled,
  onChange,
}: {
  id: string;
  field: PublicRequestField;
  value: Value | undefined;
  services: RequestService[];
  problem?: FieldProblem;
  disabled: boolean;
  onChange: (v: Value) => void;
}) {
  const { t } = useTranslation("common");
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [f.help && helpId, problem && errorId].filter(Boolean).join(" ") || undefined;
  const span = f.width === "full" || f.type === "section" || f.type === "textarea" || f.type === "checkboxes" || f.type === "radio" ? "sm:col-span-2" : "";
  const optional = !f.required && f.key !== "name" && f.key !== "phone" && f.type !== "checkbox";
  const label = (
    <>
      {f.label}
      {optional && <span className="ms-1 text-white/40">{t("request.optional")}</span>}
    </>
  );
  const help = f.help ? (
    <p id={helpId} className="mt-1.5 text-[0.78rem] leading-relaxed text-white/50">
      {f.help}
    </p>
  ) : null;
  const error = problem ? (
    <p id={errorId} className="mt-1.5 text-[0.8rem] text-[#ff8a6b]">
      {t(`request.problems.${problem}`)}
    </p>
  ) : null;
  const common = {
    id,
    "data-field": f.key,
    disabled,
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": describedBy,
    "aria-required": f.required || undefined,
  } as const;

  if (f.type === "section") {
    return (
      <div className={cx(span, "mt-6 border-t border-[rgb(181_151_91/0.25)] pt-4 first:mt-2 first:border-0 first:pt-0")}>
        <h3 className="text-[1.0625rem] font-semibold">{f.label}</h3>
        {f.help && <p className="mt-1 text-[0.85rem] leading-relaxed text-[#bdb8ad]">{f.help}</p>}
      </div>
    );
  }

  if (f.type === "checkbox") {
    return (
      <div className={cx(span, "mt-4")}>
        <label className="flex cursor-pointer items-start gap-2.5 text-[0.9rem] leading-snug text-[#e3ded3]">
          <input {...common} type="checkbox" className={cx(BOX, "mt-0.5")} checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{f.label}</span>
        </label>
        {help}
        {error}
      </div>
    );
  }

  if (f.type === "radio" || f.type === "checkboxes") {
    const multi = f.type === "checkboxes";
    const chosen = multi ? (Array.isArray(value) ? value : []) : asText(value);
    return (
      <fieldset className={cx(span, "mt-3.5")} aria-describedby={describedBy} aria-invalid={problem ? true : undefined}>
        <legend className={LABEL}>{label}</legend>
        <div className="grid gap-2">
          {f.options.map((o, i) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-2.5 text-[0.9rem] text-[#e3ded3]">
              <input
                type={multi ? "checkbox" : "radio"}
                name={id}
                className={BOX}
                disabled={disabled}
                data-field={i === 0 ? f.key : undefined}
                checked={multi ? (chosen as string[]).includes(o.id) : chosen === o.id}
                onChange={(e) =>
                  multi ? onChange(e.target.checked ? [...(chosen as string[]), o.id] : (chosen as string[]).filter((x) => x !== o.id)) : onChange(o.id)
                }
              />
              {o.label}
            </label>
          ))}
        </div>
        {help}
        {error}
      </fieldset>
    );
  }

  const text = asText(value);
  let control: ReactNode;
  if (f.type === "select") {
    const choices = f.key === "service" ? services.map((s) => ({ id: s.slug, label: s.title })) : f.options;
    control = (
      <select {...common} className={FIELD} value={text} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled={f.required}>
          {f.placeholder || t("request.choose")}
        </option>
        {choices.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else if (f.type === "textarea") {
    control = <textarea {...common} className={cx(FIELD, "min-h-24 resize-y")} rows={3} maxLength={MAX_LENGTH.textarea} placeholder={f.placeholder} value={text} onChange={(e) => onChange(e.target.value)} />;
  } else {
    const kind =
      f.type === "phone"
        ? { type: "tel", inputMode: "tel" as const }
        : f.type === "email"
          ? { type: "email", inputMode: "email" as const, autoComplete: "email" }
          : f.type === "number"
            ? { type: "text", inputMode: "decimal" as const }
            : f.type === "date"
              ? { type: "date" }
              : { type: "text" };
    control = (
      <input
        {...common}
        {...kind}
        autoComplete={AUTOCOMPLETE[f.key] ?? ("autoComplete" in kind ? kind.autoComplete : undefined)}
        className={FIELD}
        maxLength={f.key === "name" ? 100 : MAX_LENGTH[f.type]}
        placeholder={f.placeholder}
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div className={cx(span, "mt-3.5")}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {control}
      {help}
      {error}
    </div>
  );
}
