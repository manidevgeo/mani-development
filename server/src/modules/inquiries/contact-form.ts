import { z } from "zod";
import type { FieldErrors } from "../../lib/validate.js";
import { optionalText } from "../content/fields.js";
import { pick, type Locale } from "../media/media.serialize.js";

/**
 * The contact form's fields, controlled in Admin › Inquiries › Contact form (one row, the whole form
 * as JSON, checked here on every save).
 *
 * - Five built-in fields map to the inquiry's own columns. Name and email are always asked (the
 *   reply goes there); phone, subject and message may be renamed, made optional or hidden, and the
 *   subject's choices edited.
 * - Admins add their own fields (text, choices, a yes/no box …) and "section" headings that group
 *   them. Their answers are kept on the inquiry as shown to the visitor (`answers`), so later
 *   changes to the form never change what an earlier message said.
 * - Its settings say how it behaves: whether it takes messages at all, whether the visitor gets a
 *   confirmation, and its own wording (button, note, thank-you). Who is emailed about messages is
 *   set in Admin › Email notifications (modules/notifications/email-routing.ts).
 */

export const BUILT_IN_KEYS = ["name", "email", "phone", "subject", "message"] as const;
export type BuiltInKey = (typeof BUILT_IN_KEYS)[number];
const isBuiltIn = (key: string): key is BuiltInKey => (BUILT_IN_KEYS as readonly string[]).includes(key);

export const FIELD_TYPES = ["text", "textarea", "email", "phone", "number", "date", "select", "radio", "checkboxes", "checkbox", "section"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
/** Types an admin may give their own fields (a second email address would only confuse replies). */
export const CUSTOM_TYPES: readonly FieldType[] = ["text", "textarea", "phone", "number", "date", "select", "radio", "checkboxes", "checkbox", "section"];
export const CHOICE_TYPES: readonly FieldType[] = ["select", "radio", "checkboxes"];
const BUILT_IN_TYPES: Record<BuiltInKey, readonly FieldType[]> = {
  name: ["text"],
  email: ["email"],
  phone: ["phone"],
  subject: ["select", "text"],
  message: ["textarea"],
};
/** Name and email can't be hidden or made optional. */
const LOCKED: readonly BuiltInKey[] = ["name", "email"];

export const KEY_RE = /^[a-z][a-z0-9_]{1,39}$/;
const OPTION_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const MAX_FIELDS = 40;
export const MAX_OPTIONS = 20;

export const optionInput = z.strictObject({
  id: z.string().regex(OPTION_ID_RE),
  labelKa: z.string().trim().min(1).max(100),
  labelEn: optionalText(100),
  labelRu: optionalText(100),
});

/** One field as an admin saves it (shared with the request form, request-form.ts). */
export const fieldInput = z.strictObject({
  key: z.string().regex(KEY_RE),
  type: z.enum(FIELD_TYPES),
  labelKa: z.string().trim().min(1).max(120),
  labelEn: optionalText(120),
  labelRu: optionalText(120),
  placeholderKa: z.string().trim().max(150).default(""),
  placeholderEn: optionalText(150),
  placeholderRu: optionalText(150),
  helpKa: z.string().trim().max(300).default(""),
  helpEn: optionalText(300),
  helpRu: optionalText(300),
  required: z.boolean(),
  visible: z.boolean(),
  width: z.enum(["full", "half"]),
  options: z.array(optionInput).max(MAX_OPTIONS).default([]),
});

export type FormField = z.output<typeof fieldInput>;
export type FormOption = FormField["options"][number];

/** Every field of the form as an admin saves it. Rules that span fields carry their own error codes. */
export const fieldsInput = z
  .array(fieldInput)
  .min(BUILT_IN_KEYS.length)
  .max(MAX_FIELDS)
  .superRefine((fields, ctx) => {
    const issue = (path: (string | number)[], code: string) => ctx.addIssue({ code: "custom", path, message: code });
    const seen = new Set<string>();
    fields.forEach((field, i) => {
      if (seen.has(field.key)) issue([i, "key"], "duplicate_key");
      seen.add(field.key);
      const allowed = isBuiltIn(field.key) ? BUILT_IN_TYPES[field.key] : CUSTOM_TYPES;
      if (!allowed.includes(field.type)) issue([i, "type"], "type_not_allowed");
      if ((LOCKED as readonly string[]).includes(field.key) && (!field.required || !field.visible)) issue([i, "required"], "always_required");
      if (CHOICE_TYPES.includes(field.type) && field.options.length === 0) issue([i, "options"], "options_required");
      const ids = field.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length) issue([i, "options"], "duplicate_option");
    });
    for (const key of BUILT_IN_KEYS) if (!seen.has(key)) issue([], `missing_${key}`);
  })
  // A section is a heading, not a question; only choice fields keep options.
  .transform((fields) =>
    fields.map((field) =>
      field.type === "section"
        ? { ...field, required: false, width: "full" as const, placeholderKa: "", placeholderEn: null, placeholderRu: null, options: [] }
        : CHOICE_TYPES.includes(field.type) || field.key === "subject"
          ? field
          : { ...field, options: [] },
    ),
  );

// ── How the form behaves ──────────────────────────────────────────────────────────────────────

/**
 * Wording in one language. Empty means the website's own wording in that language (the
 * translation files), not another language's: a Georgian override never shows to English readers.
 */
const wording = optionalText;

/** The form's settings. Every key has a default, so `{}` (nothing saved yet) is the original behaviour. */
export const settingsInput = z.strictObject({
  /** Off: the website shows `closed*` (or its default notice) instead of the form, and the API refuses messages. */
  accepting: z.boolean().default(true),
  closedKa: wording(400),
  closedEn: wording(400),
  closedRu: wording(400),
  /** The "we received your message" email to the visitor. */
  autoReply: z.boolean().default(true),
  submitKa: wording(40),
  submitEn: wording(40),
  submitRu: wording(40),
  noteKa: wording(300),
  noteEn: wording(300),
  noteRu: wording(300),
  /** `{name}` becomes the visitor's first name. */
  successTitleKa: wording(120),
  successTitleEn: wording(120),
  successTitleRu: wording(120),
  successBodyKa: wording(500),
  successBodyEn: wording(500),
  successBodyRu: wording(500),
});
export type FormSettings = z.output<typeof settingsInput>;

export const DEFAULT_SETTINGS: FormSettings = settingsInput.parse({});

/**
 * Who hears about a message moved to Admin › Email notifications (modules/notifications), so
 * settings saved before that may still carry these keys: they are ignored, not an error.
 */
const LEGACY_SETTING_KEYS = ["notifyEmails", "notifyFields"];

/** The stored settings, or the defaults when nothing (valid) is stored yet. */
export function readSettings(stored: unknown): FormSettings {
  const source = stored && typeof stored === "object" && !Array.isArray(stored) ? { ...(stored as Record<string, unknown>) } : {};
  for (const key of LEGACY_SETTING_KEYS) delete source[key];
  const parsed = settingsInput.safeParse(source);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

/** What an admin saves: the fields, and the settings (left as they are when absent). */
export const saveInput = z.strictObject({ fields: fieldsInput, settings: settingsInput.optional() });

export type PublicSettings = {
  accepting: boolean;
  closedMessage: string;
  submit: string;
  note: string;
  successTitle: string;
  successBody: string;
};

/** The settings the website needs, in one language; empty text = the website's own wording. Recipients stay private. */
export function toPublicSettings(s: FormSettings, locale: Locale): PublicSettings {
  const exact = (ka: string | null, en: string | null, ru: string | null) => (locale === "ru" ? ru : locale === "en" ? en : ka) ?? "";
  return {
    accepting: s.accepting,
    closedMessage: exact(s.closedKa, s.closedEn, s.closedRu),
    submit: exact(s.submitKa, s.submitEn, s.submitRu),
    note: exact(s.noteKa, s.noteEn, s.noteRu),
    successTitle: exact(s.successTitleKa, s.successTitleEn, s.successTitleRu),
    successBody: exact(s.successBodyKa, s.successBodyEn, s.successBodyRu),
  };
}

const option = (id: string, ka: string, en: string, ru: string): FormOption => ({ id, labelKa: ka, labelEn: en, labelRu: ru });

/** The form as the website had it before it could be edited (client/i18n/locales/*\/contact.json). */
export const DEFAULT_FIELDS: FormField[] = [
  {
    key: "name",
    type: "text",
    labelKa: "სახელი და გვარი",
    labelEn: "Full name",
    labelRu: "Имя и фамилия",
    placeholderKa: "",
    placeholderEn: null,
    placeholderRu: null,
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: true,
    visible: true,
    width: "half",
    options: [],
  },
  {
    key: "email",
    type: "email",
    labelKa: "ელფოსტა",
    labelEn: "Email",
    labelRu: "Эл. почта",
    placeholderKa: "",
    placeholderEn: null,
    placeholderRu: null,
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: true,
    visible: true,
    width: "half",
    options: [],
  },
  {
    key: "phone",
    type: "phone",
    labelKa: "ტელეფონი",
    labelEn: "Phone",
    labelRu: "Телефон",
    placeholderKa: "",
    placeholderEn: null,
    placeholderRu: null,
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: false,
    visible: true,
    width: "half",
    options: [],
  },
  {
    key: "subject",
    type: "select",
    labelKa: "რას გეგმავთ?",
    labelEn: "What are you planning?",
    labelRu: "Что вы планируете?",
    placeholderKa: "აირჩიეთ",
    placeholderEn: "Choose one",
    placeholderRu: "Выберите",
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: true,
    visible: true,
    width: "half",
    options: [
      option("house", "კერძო სახლის მშენებლობა", "Building a private house", "Строительство частного дома"),
      option("apartment", "ბინის შეძენა", "Buying an apartment", "Покупка квартиры"),
      option("business", "კომერციული შენობა", "A commercial building", "Коммерческое здание"),
      option("renovation", "რენოვაცია", "A renovation", "Реконструкция"),
      option("other", "სხვა საკითხი", "Something else", "Другой вопрос"),
    ],
  },
  {
    key: "message",
    type: "textarea",
    labelKa: "შეტყობინება",
    labelEn: "Message",
    labelRu: "Сообщение",
    placeholderKa: "სად მდებარეობს, რა გაქვთ ჩაფიქრებული და როდის გსურთ დაწყება?",
    placeholderEn: "Where is it, what do you have in mind, and when would you like to start?",
    placeholderRu: "Где это находится, что вы задумали и когда хотели бы начать?",
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: true,
    visible: true,
    width: "full",
    options: [],
  },
];

/** The stored form, or the default one when nothing (valid) is stored yet. */
export function readForm(stored: unknown): FormField[] {
  const parsed = fieldsInput.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_FIELDS;
}

export type PublicField = {
  key: string;
  type: FieldType;
  label: string;
  placeholder: string;
  help: string;
  required: boolean;
  width: "full" | "half";
  options: { id: string; label: string }[];
};

/** The visible fields in one language, for the website. */
export function toPublicFields(fields: FormField[], locale: Locale): PublicField[] {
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

// ── Checking a visitor's message against the form ─────────────────────────────────────────────

/** One answer to an admin's own field, as the visitor saw it (their language). */
export type StoredAnswer = { key: string; type: FieldType; label: string; value: string | string[] };

/** What a visitor may send for the admin's own fields: text, the chosen option ids, or a tick. */
export const answersInput = z
  .record(z.string().regex(KEY_RE), z.union([z.string().max(2000), z.array(z.string().max(40)).max(MAX_OPTIONS), z.boolean()]))
  .refine((answers) => Object.keys(answers).length <= MAX_FIELDS, { message: "too_many_answers" })
  .default({});

const PHONE_RE = /^[\d\s+()-]+$/;
const validPhone = (v: string) => PHONE_RE.test(v) && v.replace(/\D/g, "").length >= 7;
const NUMBER_RE = /^-?\d{1,15}([.,]\d{1,6})?$/;
function validDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
}
const TEXT_MAX: Partial<Record<FieldType, number>> = { text: 200, textarea: 2000, phone: 40, email: 254, number: 30, date: 10 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const YES: Record<Locale, string> = { ka: "კი", en: "Yes", ru: "Да" };
/** The subject an inquiry gets when the form doesn't ask for one. */
export const DEFAULT_SUBJECT = "Website inquiry";

type Submitted = { phone: string | null; subject: string; message: string; answers: Record<string, string | string[] | boolean> };

/**
 * Applies the form's current rules to a message: which built-in fields count and are required, and
 * the admin's own fields. Problems come back as the API's field errors, by field key.
 */
export function checkSubmission(fields: FormField[], input: Submitted, locale: Locale): { errors: FieldErrors; value: Omit<Submitted, "answers"> & { answers: StoredAnswer[] } } {
  const errors = Object.create(null) as FieldErrors;
  const fail = (key: string, code: string, limits: { minimum?: number; maximum?: number } = {}) => (errors[key] ??= []).push({ code, ...limits });
  const field = (key: BuiltInKey) => fields.find((f) => f.key === key)!;

  const phoneField = field("phone");
  const phone = phoneField.visible ? input.phone : null;
  if (phoneField.visible && phoneField.required && !phone) fail("phone", "required");

  const subjectField = field("subject");
  let subject = subjectField.visible ? input.subject : "";
  if (subjectField.visible && subjectField.required && subject.length < 3) fail("subject", "too_small", { minimum: 3 });
  if (subject.length < 3) subject = DEFAULT_SUBJECT;

  const messageField = field("message");
  const message = messageField.visible ? input.message : "";
  if (messageField.visible && messageField.required && message.length < 20) fail("message", "too_small", { minimum: 20 });

  const answers = checkAnswers(fields, input.answers, locale, isBuiltIn, fail);
  return { errors, value: { phone, subject, message, answers } };
}

/**
 * Checks the answers to the admin's own fields (every visible field `isBuiltIn` doesn't claim)
 * and returns them as stored on an inquiry: labels and chosen options in the visitor's language.
 */
export function checkAnswers(
  fields: FormField[],
  raw: Record<string, string | string[] | boolean>,
  locale: Locale,
  isBuiltInKey: (key: string) => boolean,
  fail: (key: string, code: string, limits?: { minimum?: number; maximum?: number }) => void,
): StoredAnswer[] {
  const answers: StoredAnswer[] = [];
  for (const f of fields) {
    if (isBuiltInKey(f.key) || !f.visible || f.type === "section") continue;
    const answer = raw[f.key];
    const label = pick(f.labelKa, f.labelEn, f.labelRu, locale);
    const optionLabel = (id: string) => {
      const o = f.options.find((x) => x.id === id);
      return o ? pick(o.labelKa, o.labelEn, o.labelRu, locale) : null;
    };

    if (f.type === "checkbox") {
      if (answer !== undefined && typeof answer !== "boolean") fail(f.key, "invalid_type");
      else if (answer === true) answers.push({ key: f.key, type: f.type, label, value: YES[locale] });
      else if (f.required) fail(f.key, "required");
      continue;
    }

    if (f.type === "checkboxes") {
      if (answer !== undefined && !Array.isArray(answer)) {
        fail(f.key, "invalid_type");
        continue;
      }
      const ids = [...new Set(answer ?? [])];
      const labels = ids.map(optionLabel);
      if (labels.some((l) => l === null)) fail(f.key, "invalid_option");
      else if (ids.length) answers.push({ key: f.key, type: f.type, label, value: labels as string[] });
      else if (f.required) fail(f.key, "required");
      continue;
    }

    if (answer !== undefined && typeof answer !== "string") {
      fail(f.key, "invalid_type");
      continue;
    }
    const value = (answer ?? "").trim();
    if (!value) {
      if (f.required) fail(f.key, "required");
      continue;
    }
    if (f.type === "select" || f.type === "radio") {
      const chosen = optionLabel(value);
      if (chosen === null) fail(f.key, "invalid_option");
      else answers.push({ key: f.key, type: f.type, label, value: chosen });
      continue;
    }
    const max = TEXT_MAX[f.type] ?? 200;
    if (value.length > max) fail(f.key, "too_big", { maximum: max });
    else if (f.type === "phone" && !validPhone(value)) fail(f.key, "invalid_phone");
    else if (f.type === "email" && !EMAIL_RE.test(value)) fail(f.key, "invalid_email");
    else if (f.type === "number" && !NUMBER_RE.test(value)) fail(f.key, "invalid_number");
    else if (f.type === "date" && !validDate(value)) fail(f.key, "invalid_date");
    else answers.push({ key: f.key, type: f.type, label, value });
  }
  return answers;
}

/** Answers as stored on an inquiry (anything malformed is left out). */
export function readAnswers(stored: unknown): StoredAnswer[] {
  if (!Array.isArray(stored)) return [];
  return stored.filter(
    (a): a is StoredAnswer =>
      !!a &&
      typeof a === "object" &&
      typeof a.key === "string" &&
      typeof a.label === "string" &&
      typeof a.type === "string" &&
      (typeof a.value === "string" || (Array.isArray(a.value) && a.value.every((v: unknown) => typeof v === "string"))),
  );
}
