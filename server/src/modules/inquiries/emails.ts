import {
  asLang,
  brandImages,
  buttons,
  esc,
  escLines,
  eyebrow,
  footerBand,
  heading,
  layout,
  paragraph,
  quote,
  ruledList,
  steps,
  subheading,
  telHref,
  textLink,
  type Lang,
} from "../../emails/brand.js";
import type { EmailMessage } from "../../integrations/mailer.js";
import { readAnswers } from "./contact-form.js";

/** The subject of a call request without a chosen service (kept in sync with inquiries.routes.ts). */
export const CALLBACK_SUBJECT = "Callback request";

/**
 * Emails about inquiries, built when they are sent: a designed HTML version (emails/brand.ts) and
 * a plain-text one. Visitor text is escaped in the HTML.
 */

export const INQUIRY_NOTIFICATION = "inquiry-notification";
export const INQUIRY_ACKNOWLEDGEMENT = "inquiry-acknowledgement";

/** The company details both emails show (Admin › Settings). */
export type CompanyDetails = {
  companyName: string;
  email: string;
  phone: string;
  addressKa: string;
  addressEn: string | null;
  addressRu: string | null;
  hoursKa: string;
  hoursEn: string | null;
  hoursRu: string | null;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  behanceUrl: string;
};

/** Visitor text in a header: line breaks and runs of spaces become one space. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

/** The website's address for a language: English unprefixed, Georgian and Russian under /ka and /ru. */
const siteUrl = (base: string, lang: Lang, path = "") => `${base}${lang === "en" ? "" : `/${lang}`}${path}` || "/";
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

const localized = (company: CompanyDetails, lang: Lang) => ({
  address: (lang === "en" ? company.addressEn : lang === "ru" ? company.addressRu : null) || company.addressKa,
  hours: (lang === "en" ? company.hoursEn : lang === "ru" ? company.hoursRu : null) || company.hoursKa,
});

const socialLinks = (company: CompanyDetails) =>
  [
    { label: "Instagram", href: company.instagramUrl },
    { label: "Facebook", href: company.facebookUrl },
    { label: "LinkedIn", href: company.linkedinUrl },
    { label: "Behance", href: company.behanceUrl },
  ].filter((link) => /^https?:\/\//.test(link.href));

// Same words as the website footer (client/i18n/locales/*/common.json).
const FOOTER: Record<Lang, { slogan: string; about: string }> = {
  ka: {
    slogan: "შექმნილი გამძლეობისთვის",
    about: "საპროექტო-სამშენებლო კომპანია თბილისში. ერთი გუნდი გეგმავს, აპროექტებს და აშენებს კერძო სახლებს — პირველი საძირკვლიდან ჩაბარებამდე.",
  },
  en: {
    slogan: "Built to last",
    about: "A design-and-build company in Tbilisi. One team plans, engineers and builds private houses, from the first footing to handover.",
  },
  ru: {
    slogan: "Built to last",
    about: "Проектно-строительная компания в Тбилиси. Одна команда планирует, проектирует и строит частные дома — от фундамента до сдачи.",
  },
};

// ── To the company ──────────────────────────────────────────────────────────────────────────

const LANGUAGE_NAMES: Record<Lang, string> = { ka: "Georgian", en: "English", ru: "Russian" };

/** "4 Dec 2026, 16:27" in Tbilisi time, where the company works. */
const tbilisiTime = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tbilisi",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

/**
 * For the company inbox, in English like the admin panel. Replying answers the visitor.
 * `fields`: the form fields this recipient may see (older queued emails only; new ones show everything);
 * `null` or absent = everything. A hidden field is left out everywhere: the details, the subject
 * line, the preview text, the reply address and the buttons.
 * `adminLinks`: whether the email leads to the admin panel (its button, links and mentions). Only the
 * company inbox gets those; every other address gets the visitor's details and the call or reply button.
 */
export function inquiryNotification(
  inquiry: { id: string; name: string; email: string; phone: string | null; subject: string; message: string; answers?: unknown; createdAt: Date },
  to: string,
  publicSiteUrl: string,
  options: { locale?: string; company?: Pick<CompanyDetails, "companyName">; fields?: readonly string[] | null; adminLinks?: boolean } = {},
): EmailMessage {
  const lang: Lang = "en";
  const visitorLang = asLang(options.locale ?? "ka");
  const companyName = options.company?.companyName ?? "MANI DEVELOPMENT";
  const adminLinks = options.adminLinks ?? false;
  const allowed = options.fields ? new Set(options.fields) : null;
  const shows = (key: string) => !allowed || allowed.has(key);
  const showName = shows("name");
  const showEmail = shows("email");
  const showPhone = shows("phone");
  const showSubject = shows("subject");
  const showMessage = shows("message");

  const name = oneLine(inquiry.name);
  const firstName = name.split(" ")[0]!.slice(0, 40);
  const who = showName ? name : "A visitor";
  const subject = oneLine(inquiry.subject);
  // A callback request (the website's "Request a call" form) has a phone number and no email; its
  // subject is the service the visitor chose, or the fixed "Callback request" when none was.
  const hasEmail = inquiry.email !== "";
  const service = !hasEmail && subject !== CALLBACK_SUBJECT ? subject : "";
  const title = hasEmail
    ? showSubject && subject
      ? subject
      : "New message from the website"
    : showSubject && service
      ? `Call request: ${service}`
      : "New call request";
  const received = `${tbilisiTime(inquiry.createdAt)} (Tbilisi)`;
  const adminUrl = `${publicSiteUrl}/admin/inquiries?id=${inquiry.id}`;
  const replyUrl = `mailto:${inquiry.email}?subject=${encodeURIComponent(`Re: ${showSubject ? subject : companyName}`)}`;
  const via = hasEmail ? "the website contact form" : "the website request form";
  const notGiven = `<span class="muted" style="color:#5C5B56;">Not given</span>`;
  const greet = showName ? firstName : "the visitor";
  const answerButton =
    hasEmail && showEmail
      ? { label: `Reply to ${greet}`, href: replyUrl }
      : inquiry.phone && showPhone
        ? { label: `Call ${greet}`, href: telHref(inquiry.phone) }
        : null;
  // Answers to the fields admins added to the form, in the form's order.
  const answers = readAnswers(inquiry.answers).filter((a) => shows(a.key));
  const answerText = (value: string | string[]) => (Array.isArray(value) ? value.join(", ") : value);
  const details = [
    ...(showName ? [{ label: "Name", html: esc(name) }] : []),
    // A call request has no email: the row would only say "Not given".
    ...(showEmail && hasEmail ? [{ label: "Email", html: textLink(inquiry.email, `mailto:${inquiry.email}`, lang) }] : []),
    ...(showPhone ? [{ label: "Phone", html: inquiry.phone ? textLink(inquiry.phone, telHref(inquiry.phone), lang) : notGiven }] : []),
    ...(!hasEmail && showSubject ? [{ label: "Service", html: service ? esc(service) : notGiven }] : []),
    { label: "Language", html: LANGUAGE_NAMES[visitorLang] },
    { label: "Received", html: esc(received) },
  ];
  const message = showMessage ? inquiry.message : "";
  const actions = [
    ...(answerButton ? [{ ...answerButton, variant: "primary" as const }] : []),
    ...(adminLinks ? [{ label: "Open in admin panel", href: adminUrl, variant: answerButton ? ("outline" as const) : ("primary" as const) }] : []),
  ];

  const body = [
    eyebrow(hasEmail ? "New inquiry · Website contact form" : "Call request · Website request form", lang),
    heading(esc(title), lang),
    paragraph(
      `${showName ? `<strong class="ink" style="color:#010101;font-weight:700;">${esc(name)}</strong>` : who} ${hasEmail ? "wrote to you through" : "asked for a call back through"} ${via}.`,
      lang,
      { lead: true, top: 28 },
    ),
    ruledList(details, lang, 32),
    ...(answers.length
      ? [
          subheading("More details", lang, 40),
          ruledList(
            answers.map((a) => ({ label: a.label, html: escLines(answerText(a.value)) })),
            lang,
            20,
          ),
        ]
      : []),
    ...(message ? [subheading("Message", lang, 40), quote(escLines(message), lang)] : []),
    ...(actions.length ? [buttons(actions, lang)] : []),
  ].join("\n");

  const html = layout({
    lang,
    title: hasEmail ? `New inquiry: ${title}` : title,
    preheader: [showName ? name : "", showEmail ? inquiry.email : "", showPhone ? inquiry.phone : ""].filter(Boolean).join(" · ") || "A new message arrived through the website.",
    homeUrl: publicSiteUrl,
    companyName,
    body,
    footer: footerBand({
      lang,
      slogan: "Website notification",
      about:
        hasEmail && showEmail
          ? `Sent automatically when a visitor sends the contact form. Reply to this email to answer ${who === "A visitor" ? "the visitor" : name} directly at ${inquiry.email}.`
          : hasEmail
            ? `Sent automatically when a visitor sends the contact form.${adminLinks ? " Open it in the admin panel to see everything they wrote." : ""}`
            : "Sent automatically when a visitor asks for a call back on the website.",
      lines: [],
      links: [
        ...(adminLinks ? [{ label: "Inquiries", href: `${publicSiteUrl}/admin/inquiries` }] : []),
        { label: "Website", href: publicSiteUrl },
      ],
      legal: `© ${inquiry.createdAt.getUTCFullYear()} ${companyName}`,
    }),
    note: !adminLinks
      ? `You receive these emails because ${to} is chosen to hear about ${hasEmail ? "new messages" : "call requests"} from the website.`
      : allowed
        ? `You receive these emails because ${to} is chosen in Admin › Email notifications, with only some of the message's details.`
        : `You receive these emails because ${to} is chosen to hear about ${hasEmail ? "new messages" : "call requests"} (Admin › Email notifications).`,
  });

  return {
    to,
    ...(hasEmail && showEmail ? { replyTo: oneLine(inquiry.email) } : {}),
    subject: (hasEmail ? `New inquiry: ${title}` : [title, showName ? name : ""].filter(Boolean).join(" — ")).slice(0, 200),
    html,
    images: brandImages(),
    text: [
      hasEmail ? `A new message arrived through the website contact form.` : `A visitor asked for a call back through the website request form.`,
      ``,
      ...(showName ? [`Name:     ${inquiry.name}`] : []),
      ...(showEmail && hasEmail ? [`Email:    ${inquiry.email}`] : []),
      ...(showPhone ? [`Phone:    ${inquiry.phone ?? "—"}`] : []),
      ...(showSubject ? (hasEmail ? [`Subject:  ${inquiry.subject}`] : [`Service:  ${service || "—"}`]) : []),
      `Language: ${LANGUAGE_NAMES[visitorLang]}`,
      `Received: ${received}`,
      ...answers.map((a) => `${a.label}: ${answerText(a.value)}`),
      ``,
      ...(message ? [message, ``] : []),
      ...(adminLinks ? [`Open it in the admin panel: ${adminUrl}`] : []),
      ...(hasEmail && showEmail
        ? [`Reply to this email to answer ${showName ? inquiry.name : "the visitor"} directly.`]
        : !hasEmail && showPhone
          ? [`Call ${showName ? inquiry.name : "the visitor"} back on ${inquiry.phone ?? "—"}.`]
          : []),
    ].join("\n"),
  };
}

// ── To the visitor ──────────────────────────────────────────────────────────────────────────

type AckCopy = {
  subject: string;
  preheader: string;
  eyebrow: string;
  title: string;
  lead: string;
  nextTitle: string;
  steps: { title: string; text: string }[];
  addMore: string;
  projects: string;
  call: string;
  contactTitle: string;
  phone: string;
  email: string;
  office: string;
  hours: string;
  note: (host: string) => string;
};

const ACK_COPY: Record<Lang, AckCopy> = {
  ka: {
    subject: "მივიღეთ თქვენი შეტყობინება",
    preheader: "გმადლობთ, რომ დაგვიკავშირდით. ჩვეულებრივ, ორი სამუშაო დღის განმავლობაში გპასუხობთ.",
    eyebrow: "შეტყობინება მიღებულია",
    title: "გმადლობთ, რომ დაგვიკავშირდით",
    lead: "თქვენი შეტყობინება მივიღეთ და ჩვენი გუნდის წევრი პირადად გიპასუხებთ. ჩვეულებრივ, ორი სამუშაო დღის განმავლობაში გპასუხობთ.",
    nextTitle: "რა ხდება შემდეგ",
    steps: [
      { title: "ვეცნობით თქვენს შეტყობინებას", text: "ჩვენი გუნდი განიხილავს თქვენს მოთხოვნას და თქვენ მიერ მოწოდებულ დეტალებს." },
      { title: "გიკავშირდებით", text: "ორი სამუშაო დღის განმავლობაში დაგირეკავთ ან მოგწერთ, რომ განვიხილოთ თქვენი გეგმები." },
      { title: "პირველი შეხვედრა", text: "პირველი კონსულტაცია და ობიექტის დათვალიერება უფასოა." },
    ],
    addMore: "გსურთ რამის დამატება — ნახაზები, ნაკვეთის ფოტოები ან ბიუჯეტი? უბრალოდ უპასუხეთ ამ წერილს.",
    projects: "ჩვენი პროექტები",
    call: "დაგვირეკეთ",
    contactTitle: "დაგვიკავშირდით პირდაპირ",
    phone: "ტელეფონი",
    email: "ელ-ფოსტა",
    office: "ოფისი",
    hours: "სამუშაო საათები",
    note: (host) => `ეს წერილი მიიღეთ, რადგან თქვენი მისამართი მიეთითა ${host}-ის საკონტაქტო ფორმაში. თუ ეს თქვენ არ ყოფილხართ, უგულებელყავით ეს წერილი.`,
  },
  en: {
    subject: "We received your message",
    preheader: "Thank you for getting in touch. We usually reply within two working days.",
    eyebrow: "Message received",
    title: "Thank you for getting in touch",
    lead: "We have received your message, and a member of our team will reply to you personally. We usually reply within two working days.",
    nextTitle: "What happens next",
    steps: [
      { title: "We read your message", text: "Our team reviews your enquiry and any details you shared with us." },
      { title: "We contact you", text: "Within two working days we call or write to you to talk through your plans." },
      { title: "A first conversation", text: "The first conversation and a visit to your plot are free of charge." },
    ],
    addMore: "Want to add something, such as drawings, photos of the plot or a budget? Simply reply to this email.",
    projects: "View our projects",
    call: "Call us",
    contactTitle: "Contact us directly",
    phone: "Phone",
    email: "Email",
    office: "Office",
    hours: "Opening hours",
    note: (host) => `You are receiving this email because your address was entered in the contact form on ${host}. If that wasn't you, please ignore this email.`,
  },
  ru: {
    subject: "Мы получили ваше сообщение",
    preheader: "Спасибо, что связались с нами. Обычно мы отвечаем в течение двух рабочих дней.",
    eyebrow: "Сообщение получено",
    title: "Спасибо, что связались с нами",
    lead: "Мы получили ваше сообщение, и сотрудник нашей команды ответит вам лично. Обычно мы отвечаем в течение двух рабочих дней.",
    nextTitle: "Что будет дальше",
    steps: [
      { title: "Изучаем ваше сообщение", text: "Наша команда рассматривает ваш запрос и все детали, которыми вы поделились." },
      { title: "Связываемся с вами", text: "В течение двух рабочих дней мы позвоним или напишем, чтобы обсудить ваши планы." },
      { title: "Первая встреча", text: "Первая консультация и выезд на участок — бесплатно." },
    ],
    addMore: "Хотите что-то добавить — чертежи, фото участка или бюджет? Просто ответьте на это письмо.",
    projects: "Наши проекты",
    call: "Позвонить",
    contactTitle: "Свяжитесь с нами напрямую",
    phone: "Телефон",
    email: "Эл. почта",
    office: "Офис",
    hours: "Часы работы",
    note: (host) => `Вы получили это письмо, потому что ваш адрес был указан в контактной форме на ${host}. Если это были не вы, просто проигнорируйте письмо.`,
  },
};

/**
 * "We received your message", sent to the visitor in their language (docs/INTEGRATIONS.md §3).
 * It is a fixed text: nothing the visitor typed is repeated (not even their name), so the form
 * can't be used to deliver someone's own words to an address they don't own. Replies reach the
 * company inbox.
 */
export function inquiryAcknowledgement(to: string, locale: string, company: CompanyDetails, publicSiteUrl: string, now = new Date()): EmailMessage {
  const lang = asLang(locale);
  const copy = ACK_COPY[lang];
  const name = oneLine(company.companyName);
  const { address, hours } = localized(company, lang);
  const home = siteUrl(publicSiteUrl, lang);
  const projects = siteUrl(publicSiteUrl, lang, "/projects");
  const host = hostOf(publicSiteUrl);
  const legal = `© ${now.getUTCFullYear()} ${name}`;

  const body = [
    eyebrow(copy.eyebrow, lang),
    heading(esc(copy.title), lang),
    paragraph(esc(copy.lead), lang, { lead: true, top: 28 }),
    subheading(copy.nextTitle, lang),
    steps(copy.steps, lang),
    paragraph(esc(copy.addMore), lang, { top: 28 }),
    buttons(
      [
        { label: copy.projects, href: projects, variant: "primary" },
        { label: copy.call, href: telHref(company.phone), variant: "outline" },
      ],
      lang,
    ),
    subheading(copy.contactTitle, lang, 52),
    ruledList(
      [
        { label: copy.phone, html: textLink(company.phone, telHref(company.phone), lang) },
        { label: copy.email, html: textLink(company.email, `mailto:${company.email}`, lang) },
        { label: copy.office, html: esc(address) },
        { label: copy.hours, html: esc(hours) },
      ],
      lang,
      20,
    ),
  ].join("\n");

  const html = layout({
    lang,
    title: `${copy.subject} — ${name}`,
    preheader: copy.preheader,
    homeUrl: home,
    companyName: name,
    body,
    footer: footerBand({
      lang,
      slogan: FOOTER[lang].slogan,
      about: FOOTER[lang].about,
      lines: [address, `${company.phone} · ${company.email}`],
      links: [{ label: host, href: home }, ...socialLinks(company)],
      legal,
    }),
    note: copy.note(host),
  });

  return {
    to,
    replyTo: oneLine(company.email),
    subject: `${copy.subject} — ${name}`,
    html,
    images: brandImages(),
    text: [
      copy.title,
      ``,
      copy.lead,
      ``,
      `${copy.nextTitle}:`,
      ...copy.steps.map((step, index) => `${String(index + 1).padStart(2, "0")}  ${step.title}. ${step.text}`),
      ``,
      copy.addMore,
      ``,
      `${copy.phone}: ${company.phone}`,
      `${copy.email}: ${company.email}`,
      `${copy.office}: ${address}`,
      `${copy.hours}: ${hours}`,
      ``,
      `${name} — ${FOOTER[lang].slogan}`,
      home,
      ``,
      copy.note(host),
    ].join("\n"),
  };
}
