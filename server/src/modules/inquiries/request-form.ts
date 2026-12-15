import { z } from "zod";
import type { FieldErrors } from "../../lib/validate.js";
import { optionalText } from "../content/fields.js";
import { pick, type Locale } from "../media/media.serialize.js";
import { CHOICE_TYPES, checkAnswers, fieldInput, type FieldType, type FormField, type StoredAnswer } from "./contact-form.js";

/**
 * The website's request form (the "Request a call" dialog), controlled in Admin › Inquiries ›
 * Request form: one row, the whole form as JSON, checked here on every save.
 *
 * - Three built-in fields map to the inquiry's own columns. Name and phone are always asked (the
 *   company calls back); the service may be renamed, made optional or hidden. Its choices are the
 *   website's services (Admin › Services), so they are never stored here.
 * - Admins add their own fields (text, choices, an email, a yes/no box …) and "section" headings.
 *   Answers are kept on the inquiry as the visitor saw them (`answers`), like the contact form's.
 * - Its settings: whether it takes requests at all, and its own wording in each language.
 */

export const REQUEST_BUILT_IN_KEYS = ["name", "phone", "service"] as const;
export type RequestBuiltInKey = (typeof REQUEST_BUILT_IN_KEYS)[number];
export const isRequestBuiltIn = (key: string): key is RequestBuiltInKey => (REQUEST_BUILT_IN_KEYS as readonly string[]).includes(key);

const BUILT_IN_TYPES: Record<RequestBuiltInKey, readonly FieldType[]> = { name: ["text"], phone: ["phone"], service: ["select"] };
/** Name and phone can't be hidden or made optional: without them nobody can call back. */
const LOCKED: readonly RequestBuiltInKey[] = ["name", "phone"];
/** Types an admin may give their own fields. */
export const REQUEST_CUSTOM_TYPES: readonly FieldType[] = ["text", "textarea", "email", "phone", "number", "date", "select", "radio", "checkboxes", "checkbox", "section"];
/** The dialog is small: fewer fields than the contact form allowed. */
export const MAX_REQUEST_FIELDS = 20;

export const requestFieldsInput = z
  .array(fieldInput)
  .min(REQUEST_BUILT_IN_KEYS.length)
  .max(MAX_REQUEST_FIELDS)
  .superRefine((fields, ctx) => {
    const issue = (path: (string | number)[], code: string) => ctx.addIssue({ code: "custom", path, message: code });
    const seen = new Set<string>();
    fields.forEach((field, i) => {
      if (seen.has(field.key)) issue([i, "key"], "duplicate_key");
      seen.add(field.key);
      const allowed = isRequestBuiltIn(field.key) ? BUILT_IN_TYPES[field.key] : REQUEST_CUSTOM_TYPES;
      if (!allowed.includes(field.type)) issue([i, "type"], "type_not_allowed");
      if ((LOCKED as readonly string[]).includes(field.key) && (!field.required || !field.visible)) issue([i, "required"], "always_required");
      // The service's choices are the website's services, not stored options.
      if (field.key !== "service" && CHOICE_TYPES.includes(field.type) && field.options.length === 0) issue([i, "options"], "options_required");
      const ids = field.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length) issue([i, "options"], "duplicate_option");
    });
    for (const key of REQUEST_BUILT_IN_KEYS) if (!seen.has(key)) issue([], `missing_${key}`);
  })
  .transform((fields) =>
    fields.map((field) =>
      field.type === "section"
        ? { ...field, required: false, width: "full" as const, placeholderKa: "", placeholderEn: null, placeholderRu: null, options: [] }
        : CHOICE_TYPES.includes(field.type) && field.key !== "service"
          ? field
          : { ...field, options: [] },
    ),
  );

// ── How the form behaves ──────────────────────────────────────────────────────────────────────

/** Wording in one language; empty = the website's own wording in that language (translation files). */
const wording = optionalText;

/** The form's settings. Every key has a default, so `{}` (nothing saved yet) is the original behaviour. */
export const requestSettingsInput = z.strictObject({
  /** Off: the website shows `closed*` (or its default notice) instead of the form, and the API refuses requests. */
  accepting: z.boolean().default(true),
  closedKa: wording(400),
  closedEn: wording(400),
  closedRu: wording(400),
  /** The dialog's heading. */
  titleKa: wording(60),
  titleEn: wording(60),
  titleRu: wording(60),
  /** A sentence under the heading, e.g. how soon the company calls back. */
  introKa: wording(300),
  introEn: wording(300),
  introRu: wording(300),
  submitKa: wording(40),
  submitEn: wording(40),
  submitRu: wording(40),
  /** Small print under the button, e.g. how the details are used. */
  noteKa: wording(300),
  noteEn: wording(300),
  noteRu: wording(300),
  /** Shown after sending. `{name}` becomes the visitor's first name. */
  successKa: wording(300),
  successEn: wording(300),
  successRu: wording(300),
});
export type RequestSettings = z.output<typeof requestSettingsInput>;
export const DEFAULT_REQUEST_SETTINGS: RequestSettings = requestSettingsInput.parse({});

export function readRequestSettings(stored: unknown): RequestSettings {
  const parsed = requestSettingsInput.safeParse(stored ?? {});
  return parsed.success ? parsed.data : DEFAULT_REQUEST_SETTINGS;
}

/** What an admin saves: the fields, and the settings (left as they are when absent). */
export const requestSaveInput = z.strictObject({ fields: requestFieldsInput, settings: requestSettingsInput.optional() });

export type PublicRequestSettings = {
  accepting: boolean;
  closedMessage: string;
  title: string;
  intro: string;
  submit: string;
  note: string;
  success: string;
};

/** The settings the website needs, in one language; empty text = the website's own wording. */
export function toPublicRequestSettings(s: RequestSettings, locale: Locale): PublicRequestSettings {
  const exact = (ka: string | null, en: string | null, ru: string | null) => (locale === "ru" ? ru : locale === "en" ? en : ka) ?? "";
  return {
    accepting: s.accepting,
    closedMessage: exact(s.closedKa, s.closedEn, s.closedRu),
    title: exact(s.titleKa, s.titleEn, s.titleRu),
    intro: exact(s.introKa, s.introEn, s.introRu),
    submit: exact(s.submitKa, s.submitEn, s.submitRu),
    note: exact(s.noteKa, s.noteEn, s.noteRu),
    success: exact(s.successKa, s.successEn, s.successRu),
  };
}

const builtIn = (
  key: RequestBuiltInKey,
  type: FieldType,
  labels: [string, string, string],
  placeholders: [string, string | null, string | null],
  required: boolean,
): FormField => ({
  key,
  type,
  labelKa: labels[0],
  labelEn: labels[1],
  labelRu: labels[2],
  placeholderKa: placeholders[0],
  placeholderEn: placeholders[1],
  placeholderRu: placeholders[2],
  helpKa: "",
  helpEn: null,
  helpRu: null,
  required,
  visible: true,
  width: "full",
  options: [],
});

/** The form as the website had it before it could be edited (client/i18n/locales/*\/common.json, `request`). */
export const DEFAULT_REQUEST_FIELDS: FormField[] = [
  builtIn("name", "text", ["სახელი", "Name", "Имя"], ["", null, null], true),
  builtIn("phone", "phone", ["ტელეფონის ნომერი", "Phone number", "Номер телефона"], ["+995", "+995", "+995"], true),
  builtIn("service", "select", ["სერვისი", "Service", "Услуга"], ["აირჩიეთ სერვისი", "Choose a service", "Выберите услугу"], false),
];

/** The stored form, or the default one when nothing (valid) is stored yet. */
export function readRequestForm(stored: unknown): FormField[] {
  const parsed = requestFieldsInput.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_REQUEST_FIELDS;
}

export type PublicRequestField = {
  key: string;
  type: FieldType;
  label: string;
  placeholder: string;
  help: string;
  required: boolean;
  width: "full" | "half";
  options: { id: string; label: string }[];
};

/** The visible fields in one language, for the website (the service's choices are added there). */
export function toPublicRequestFields(fields: FormField[], locale: Locale): PublicRequestField[] {
  return fields
    .filter((f) => f.visible)
    .map((f) => ({
      key: f.key,
      type: f.type,
      label: pick(f.labelKa, f.labelEn, f.labelRu, locale),
      placeholder: pick(f.placeholderKa, f.placeholderEn, f.placeholderRu, locale),
      help: pick(f.helpKa, f.helpEn, f.helpRu, locale),
      required: f.required,
      width: f.width,
      options: f.options.map((o) => ({ id: o.id, label: pick(o.labelKa, o.labelEn, o.labelRu, locale) })),
    }));
}

/**
 * Applies the form's rules to a request beyond its name and phone (always checked by the route):
 * whether the service counts and is required, and the admin's own fields.
 */
export function checkRequest(
  fields: FormField[],
  input: { service: string; answers: Record<string, string | string[] | boolean> },
  locale: Locale,
  /** Whether the website has a service to choose: without one, the website leaves the question out. */
  hasServices = true,
): { errors: FieldErrors; value: { service: string; answers: StoredAnswer[] } } {
  const errors = Object.create(null) as FieldErrors;
  const fail = (key: string, code: string, limits: { minimum?: number; maximum?: number } = {}) => (errors[key] ??= []).push({ code, ...limits });

  const serviceField = fields.find((f) => f.key === "service");
  const asked = !!serviceField?.visible && hasServices;
  const service = asked ? input.service : "";
  if (asked && serviceField!.required && !service) fail("service", "required");

  const answers = checkAnswers(fields, input.answers, locale, isRequestBuiltIn, fail);
  return { errors, value: { service, answers } };
}
