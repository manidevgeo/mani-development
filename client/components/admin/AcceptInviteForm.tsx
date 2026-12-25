"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { AuthScreen, FormAlert } from "@/components/admin/AuthScreen";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { acceptInvite, nextAdminPath } from "@/hooks/useAdminSession";
import { api, ApiError, describeIssue, type InviteDetails } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { TextWith, tNow, useT } from "@/components/admin/i18n";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

// The token is in the address fragment (#token=…), which browsers never send to any server.
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readToken = () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";

type Problem = "bad-link" | "expired" | "member" | "error";

/**
 * The page an invitation email links to (Admin › Users & roles). It checks the link, shows who is
 * invited and in which role, and lets the invitee choose a name and password. Accepting creates the
 * account and signs it in.
 */
export function AcceptInviteForm() {
  const t = useT();
  const router = useRouter();
  // null on the server and during hydration; "" when the address has no token.
  const token = useSyncExternalStore(subscribe, readToken, () => null);
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [problem, setProblem] = useState<{ kind: Problem; message?: string } | null>(null);

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ name?: string; password?: string; confirm?: string; general?: string }>({});
  const [loading, setLoading] = useState(false);

  const badLink = token !== null && !TOKEN.test(token);

  useEffect(() => {
    if (!token || !TOKEN.test(token)) return;
    let live = true;
    api<InviteDetails>("/api/auth/invite/check", { method: "POST", body: { token } }).then(
      (details) => live && setInvite(details),
      (err: unknown) => {
        if (!live) return;
        if (err instanceof ApiError && (err.code === "INVALID_OR_EXPIRED_TOKEN" || err.fieldErrors.token)) setProblem({ kind: "expired" });
        else if (err instanceof ApiError && err.code === "RATE_LIMITED") setProblem({ kind: "error", message: tNow("Too many attempts. Please wait a while and open the link again.") });
        else setProblem({ kind: "error", message: err instanceof ApiError ? err.message : tNow("Something went wrong. Please reload the page.") });
      },
    );
    return () => {
      live = false;
    };
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = t("Tell your colleagues who you are.");
    if (Array.from(password).length < 12) next.password = t("Use at least 12 characters.");
    if (confirm !== password) next.confirm = t("The two passwords don't match.");
    setErrors(next);
    if (next.name || next.password || next.confirm || !token) return;
    setLoading(true);
    try {
      const user = await acceptInvite(token, name.trim(), password);
      // To the website with a full load: its pages ask who is signed in when they start.
      if (user.role.siteOnly) window.location.replace("/");
      else router.replace(nextAdminPath(""));
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError && (err.code === "INVALID_OR_EXPIRED_TOKEN" || err.fieldErrors.token)) setProblem({ kind: "expired" });
      else if (err instanceof ApiError && err.code === "ALREADY_MEMBER") setProblem({ kind: "member" });
      else if (err instanceof ApiError && (err.fieldErrors.newPassword?.[0] || err.fieldErrors.name?.[0])) {
        setErrors({
          password: err.fieldErrors.newPassword?.[0] && describeIssue(err.fieldErrors.newPassword[0]),
          name: err.fieldErrors.name?.[0] && describeIssue(err.fieldErrors.name[0]),
        });
      } else if (err instanceof ApiError && err.code === "RATE_LIMITED") setErrors({ general: t("Too many attempts. Please wait a while and try again.") });
      else setErrors({ general: err instanceof ApiError ? err.message : t("Something went wrong. Please try again.") });
    }
  }

  const intro = invite
    ? t("Choose the name your colleagues will see and a password for signing in.")
    : t("You've been invited to help manage the MANI DEVELOPMENT website.");

  return (
    <AuthScreen title={t("Join the admin panel")} intro={intro}>
      {token === null || (!badLink && token && !invite && !problem) ? (
        <div className="grid gap-3" aria-busy="true">
          <div className="h-20 animate-pulse bg-paper-2" />
          <p className="text-[0.9rem] text-muted">{t("Checking your invitation…")}</p>
        </div>
      ) : badLink || !token ? (
        <Problem
          message={t("This invitation link is incomplete. Open the link from the email again, or ask the person who invited you for a new one.")}
        />
      ) : problem?.kind === "expired" ? (
        <Problem message={t("This invitation link is invalid, already used or expired. Invitations work once, for 7 days. Ask the person who invited you for a new one.")} />
      ) : problem?.kind === "member" ? (
        <div className="grid gap-4">
          <FormAlert>{t("This email address already has an account. Sign in instead.")}</FormAlert>
          <ButtonLink href="/admin/login" size="lg" className="w-full">{t("Go to sign in")}</ButtonLink>
        </div>
      ) : problem ? (
        <Problem message={problem.message ?? t("Something went wrong.")} />
      ) : invite ? (
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="flex items-start gap-3 border border-line bg-card px-4 py-3.5">
            <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-gold" />
            <dl className="grid gap-0.5 text-[0.88rem]">
              <dt className="sr-only">{t("Email")}</dt>
              <dd className="font-medium break-all">{invite.email}</dd>
              <dt className="sr-only">{t("Role")}</dt>
              <dd className="text-muted"><TextWith text={t("Role: {role} · link valid until {date}")} values={{ role: <span className="text-ink">{invite.role}</span>, date: formatDate(invite.expiresAt, t) }} />
              </dd>
            </dl>
          </div>

          {errors.general && <FormAlert>{errors.general}</FormAlert>}
          <Field label={t("Your name")} error={errors.name} hint={t("Shown to other admins, e.g. in the activity log.")}>
            {(a) => <Input {...a} autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          {/* Lets password managers save the new password against the right address. */}
          <input type="email" name="username" autoComplete="username" value={invite.email} readOnly hidden />
          <Field label={t("Password")} error={errors.password} hint={t("At least 12 characters. A short sentence is easy to remember and hard to guess.")}>
            {(a) => <Input {...a} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label={t("Repeat password")} error={errors.confirm}>
            {(a) => <Input {...a} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" loading={loading} className="mt-2 w-full">{t("Create account and sign in")}</Button>
          <Link href="/admin/login" className="justify-self-center text-[0.85rem] text-muted underline-offset-4 hover:text-ink hover:underline">{t("Already have an account? Sign in")}</Link>
        </form>
      ) : null}
    </AuthScreen>
  );
}

function Problem({ message }: { message: string }) {
  const t = useT();
  return (
    <div className="grid gap-4">
      <FormAlert>{message}</FormAlert>
      <ButtonLink href="/admin/login" variant="outline" size="lg" className="w-full">{t("Go to sign in")}</ButtonLink>
    </div>
  );
}
