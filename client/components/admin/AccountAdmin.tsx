"use client";

import { useState, type FormEvent } from "react";
import { Check, Minus, Monitor, Moon, Sun } from "lucide-react";
import { PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useAdminSession } from "@/hooks/useAdminSession";
import { useThemePref, type ThemePreference } from "@/hooks/useThemePref";
import { AREAS, LEVELS } from "@/lib/access";
import { api, ApiError, describeIssue, errorMessage } from "@/lib/api";
import { cx } from "@/lib/format";

/**
 * Your account (every role): who you are, what your role lets you do, your password and the
 * admin theme. Reached from the account menu at the top right.
 */
export function AccountAdmin() {
  const session = useAdminSession();
  if (!session) return null;
  const { role } = session;
  return (
    <>
      <PageHeader
        title="Your account"
        description={`Signed in as ${session.name} (${session.email}).`}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <AppearancePanel />
          <PasswordPanel />
        </div>
        <aside className="xl:sticky xl:top-24 xl:self-start">
          <Panel title={`Your role: ${role.name}`} bodyClassName="p-5">
            {role.isOwner ? (
              <p className="text-[0.88rem] text-muted">
                Full access to every part of the admin panel, including people
                and roles.
              </p>
            ) : (
              <>
                <p className="text-[0.85rem] text-muted">
                  What your role lets you do. Only an Owner can change it.
                </p>
                <ul className="mt-4 divide-y divide-line text-[0.88rem]">
                  {AREAS.map((a) => {
                    const level = role.permissions[a.key];
                    return (
                      <li
                        key={a.key}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className={cx(level === "none" && "text-muted")}>
                          {a.label}
                        </span>
                        <span
                          className={cx(
                            "inline-flex items-center gap-1.5 text-[0.8rem]",
                            level === "edit" ? "text-ink" : "text-muted",
                          )}
                        >
                          {level === "none" ? (
                            <Minus aria-hidden className="size-3.5" />
                          ) : (
                            <Check aria-hidden className="size-3.5" />
                          )}
                          {LEVELS.find((l) => l.value === level)?.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

function AppearancePanel() {
  const [theme, setTheme] = useThemePref();
  const themes: { value: ThemePreference; label: string; icon: typeof Sun }[] =
    [
      { value: "light", label: "Light", icon: Sun },
      { value: "dark", label: "Dark", icon: Moon },
      { value: "system", label: "Match system", icon: Monitor },
    ];
  return (
    <Panel title="Appearance" bodyClassName="p-5">
      <p className="text-[0.85rem] text-muted" id="theme-label">
        Light or dark, for this browser only. Applied right away.
      </p>
      <div
        role="radiogroup"
        aria-labelledby="theme-label"
        className="mt-3 grid gap-2 sm:grid-cols-3"
      >
        {themes.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={theme === t.value}
            onClick={() => setTheme(t.value)}
            className={cx(
              "flex items-center gap-3 border p-4 text-left text-[0.88rem] transition-colors",
              theme === t.value
                ? "border-ink bg-paper"
                : "border-line hover:border-line-strong",
            )}
          >
            <t.icon aria-hidden className="size-4.5" />
            {t.label}
          </button>
        ))}
      </div>
    </Panel>
  );
}

function PasswordPanel() {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<{
    current?: string;
    next?: string;
    repeat?: string;
    general?: string;
  }>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found: typeof errors = {};
    if (!current) found.current = "Enter your current password.";
    if (Array.from(next).length < 12)
      found.next = "Use at least 12 characters.";
    if (repeat !== next) found.repeat = "The two passwords don't match.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { currentPassword: current, newPassword: next },
      });
      setCurrent("");
      setNext("");
      setRepeat("");
      toast({
        tone: "success",
        title: "Password changed",
        body: "Other devices were signed out.",
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CREDENTIALS")
        setErrors({ current: "The current password is incorrect." });
      else if (err instanceof ApiError && err.fieldErrors.newPassword?.[0])
        setErrors({ next: describeIssue(err.fieldErrors.newPassword[0]) });
      else setErrors({ general: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="password" className="scroll-mt-24">
      <Panel title="Change password" bodyClassName="p-5">
        <form
          onSubmit={submit}
          noValidate
          className="grid gap-4 sm:grid-cols-3"
        >
          {errors.general && (
            <p
              role="alert"
              className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger sm:col-span-3"
            >
              {errors.general}
            </p>
          )}
          <Field label="Current password" error={errors.current}>
            {(a) => (
              <Input
                {...a}
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
          </Field>
          <Field
            label="New password"
            error={errors.next}
            hint="At least 12 characters."
          >
            {(a) => (
              <Input
                {...a}
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            )}
          </Field>
          <Field label="Repeat new password" error={errors.repeat}>
            {(a) => (
              <Input
                {...a}
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            )}
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" size="sm" variant="outline" loading={saving}>
              Change password
            </Button>
          </div>
        </form>
      </Panel>
    </section>
  );
}
