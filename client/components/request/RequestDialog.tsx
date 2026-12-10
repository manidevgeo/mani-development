"use client";

import Script from "next/script";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { TURNSTILE_SCRIPT_SRC, useTurnstile } from "@/hooks/useTurnstile";
import { useLocale, useTranslation } from "@/i18n/client";
import { track } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";

/** A service the visitor can pick in the form (the visible services, in their order). */
export type RequestService = { slug: string; title: string };

type RequestApi = { open: (serviceSlug?: string) => void };
const RequestContext = createContext<RequestApi>({ open: () => {} });

/** Opens the request form, optionally with a service chosen. */
export const useRequest = () => useContext(RequestContext);

/**
 * The website's short request form (the design's "Request" dialog): a name, a phone number and the
 * service, sent as a callback request (POST /api/public/inquiries/callback). Opened by any link to
 * `/#request` on the page (the hero's button, the About page's call to action, any button an admin
 * points there) and by the service details. Without JavaScript such a link simply goes to Home.
 */
export function RequestProvider({ services, children }: { services: RequestService[]; children: ReactNode }) {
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
  onClose,
}: {
  open: boolean;
  formKey: number;
  initialService: string;
  services: RequestService[];
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();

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
      className="modal m-auto w-[min(27.5rem,92vw)] overflow-visible bg-transparent p-0"
    >
      <div className="relative max-h-[90dvh] overflow-y-auto rounded-[12px] border border-[rgb(181_151_91/0.4)] bg-[#1b1a17] px-[1.625rem] py-[1.875rem] text-white">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("a11y.closeDialog")}
          className="absolute top-2 right-2 grid size-11 place-items-center text-white/80 transition-colors hover:text-white"
        >
          <X aria-hidden className="size-6" strokeWidth={1.5} />
        </button>
        <h2 id={titleId} className="pr-10 text-[1.5rem] leading-tight font-bold">
          {t("request.title")}
        </h2>
        {open && <RequestForm key={formKey} initialService={initialService} services={services} />}
      </div>
    </dialog>
  );
}

type Problem = "required" | "invalidPhone" | "verify" | "closed" | "rateLimited" | "spam" | "failed";

const FIELD =
  "block w-full rounded-[6px] border border-[rgb(181_151_91/0.35)] bg-[#26241f] p-[0.8125rem] text-[1rem] text-white outline-none transition-colors placeholder:text-white/40 focus:border-gold disabled:opacity-60";
const LABEL = "mt-3.5 mb-1.5 block text-[0.8125rem] text-[#bdb8ad]";

function RequestForm({ initialService, services }: { initialService: string; services: RequestService[] }) {
  const { t } = useTranslation("common");
  const locale = useLocale();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(services.some((s) => s.slug === initialService) ? initialService : (services[0]?.slug ?? ""));
  const [website, setWebsite] = useState(""); // honeypot: people never see or fill it
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState<Problem | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const { enabled: turnstileOn, token, widgetRef, reset, onScriptLoad } = useTurnstile(locale);
  const ids = { name: useId(), phone: useId(), service: useId(), problem: useId() };
  const sending = status === "sending";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (!name.trim() || !phone.trim()) {
      setProblem("required");
      (name.trim() ? phoneRef : nameRef).current?.focus();
      return;
    }
    if (phone.replace(/\D/g, "").length < 7 || !/^[\d\s+()-]+$/.test(phone.trim())) {
      setProblem("invalidPhone");
      phoneRef.current?.focus();
      return;
    }
    if (turnstileOn && !token) return setProblem("verify");
    setProblem(null);
    setStatus("sending");
    try {
      await api<{ received: true }>("/api/public/inquiries/callback", {
        method: "POST",
        body: {
          name: name.trim(),
          phone: phone.trim(),
          service: services.find((s) => s.slug === service)?.title ?? "",
          locale,
          website,
          ...(token ? { turnstileToken: token } : {}),
        },
      });
    } catch (error) {
      reset(); // a Turnstile token works once
      setStatus("idle");
      if (error instanceof ApiError && error.status === 400 && error.fieldErrors.phone?.length) return setProblem("invalidPhone");
      if (error instanceof ApiError && error.code === "FORM_CLOSED") return setProblem("closed");
      if (error instanceof ApiError && error.status === 429) return setProblem("rateLimited");
      if (error instanceof ApiError && error.status === 403) return setProblem("spam");
      return setProblem("failed");
    }
    setStatus("sent");
    track("generate_lead");
  }

  if (status === "sent") {
    return (
      <p role="status" className="mt-3.5 text-[#d4ba84]">
        {t("request.sent")}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-describedby={problem ? ids.problem : undefined}>
      {turnstileOn && <Script src={TURNSTILE_SCRIPT_SRC} strategy="afterInteractive" onReady={onScriptLoad} />}
      <label htmlFor={ids.name} className={LABEL}>
        {t("request.name")}
      </label>
      <input
        ref={nameRef}
        id={ids.name}
        className={FIELD}
        autoComplete="name"
        maxLength={100}
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        disabled={sending}
        aria-invalid={problem === "required" && !name.trim() ? true : undefined}
      />
      <label htmlFor={ids.phone} className={LABEL}>
        {t("request.phone")}
      </label>
      <input
        ref={phoneRef}
        id={ids.phone}
        className={FIELD}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+995"
        maxLength={40}
        required
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        disabled={sending}
        aria-invalid={(problem === "required" && !phone.trim()) || problem === "invalidPhone" ? true : undefined}
      />
      {services.length > 0 && (
        <>
          <label htmlFor={ids.service} className={LABEL}>
            {t("request.service")}
          </label>
          <select id={ids.service} className={FIELD} value={service} onChange={(e) => setService(e.target.value)} disabled={sending}>
            {services.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.title}
              </option>
            ))}
          </select>
        </>
      )}

      {/* Honeypot: hidden from people and screen readers; bots that fill it are quietly ignored by the API. */}
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>
          website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      {turnstileOn && <div ref={widgetRef} className="mt-4 min-h-[65px]" />}

      {problem && (
        <p id={ids.problem} role="alert" className="mt-4 text-[0.9rem] text-[#ff8a6b]">
          {t(`request.${problem}`)}
        </p>
      )}

      <button type="submit" className={buttonClass("accent", "lg", "mt-[1.375rem] w-full")} disabled={sending}>
        {sending ? t("request.sending") : t("request.send")}
      </button>
    </form>
  );
}
