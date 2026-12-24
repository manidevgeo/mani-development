// Checks the admin panel's Georgian and Russian translations (i18n/admin) against the code: every
// English text the admin shows has a translation in both, with the same {placeholders}.
// Run with `npm run i18n:check`. Exits 1 on any problem.
//
// The texts are found as the code marks them: t("…"), tNow("…"), msg("…") and lib/api.ts's tr("…") (with the
// texts of ?:, || and ?? inside), the fallback of errorMessage(…, "…"), and the field labels the
// website's sections give the in-place editor (components/sections: label / placeholder).
// `--missing` prints the missing texts as JSON, by the area of the admin they come from.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const ts = createRequire(import.meta.url)("typescript");

const SOURCES = ["components/admin", "components/live-edit", "lib/api.ts", "lib/access.ts", "lib/format.ts", "lib/style.ts", "lib/page-history.ts", "lib/section-elements.ts", "lib/icons.ts"];
const SECTIONS = "components/sections";
const LOCALES = ["ka", "ru"];

// Which dictionary file a text belongs in (the first file it is found in decides).
const AREAS = [
  ["access", /AuthScreen|LoginForm|ForgotPassword|ResetPassword|AcceptInvite|AccountAdmin|lib\/access/],
  ["dashboard", /AdminShell|Dashboard|app\/\[lang\]\/admin/],
  ["pages", /Page|NavigationAdmin|RedirectsAdmin|page-history/],
  ["projects", /Project/],
  ["content", /ServicesAdmin|TeamAdmin|TestimonialsAdmin|SlidesAdmin|ReviewsAdmin/],
  ["inquiries", /InquiriesAdmin|RequestFormAdmin|EmailNotificationsAdmin/],
  ["settings", /SettingsAdmin/],
  ["users", /UsersAdmin/],
  ["languages", /LanguagesAdmin/],
  ["media", /MediaAdmin/],
  ["live", /live-edit|components\/sections|section-elements/],
  ["server", /lib\/api\.ts/],
];
const areaOf = (file) => AREAS.find(([, re]) => re.test(file))?.[0] ?? "shared";

const files = (path) => {
  const full = join(root, path);
  if (!statSync(full).isDirectory()) return [full];
  return readdirSync(full, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(full, f));
};

/** English text → the files it is used in. */
const used = new Map();
const add = (text, file) => {
  if (!/\p{L}/u.test(text)) return;
  const rel = relative(root, file).replace(/\\/g, "/");
  if (!used.has(text)) used.set(text, new Set());
  used.get(text).add(rel);
};

function leaves(node, file) {
  if (!node) return;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return add(node.text, file);
  if (ts.isParenthesizedExpression(node)) return leaves(node.expression, file);
  if (ts.isConditionalExpression(node)) return (leaves(node.whenTrue, file), leaves(node.whenFalse, file));
  if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) return (leaves(node.left, file), leaves(node.right, file));
}

for (const file of SOURCES.flatMap(files)) {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(sf);
      if (["t", "msg", "tr", "tNow"].includes(callee)) leaves(n.arguments[0], file);
      if (callee === "errorMessage") leaves(n.arguments[1], file);
      // SettingsAdmin: text("phone", "Phone", …) labels its field with t(label).
      if (callee === "text" && file.endsWith("SettingsAdmin.tsx")) leaves(n.arguments[1], file);
    }
    if (ts.isFunctionDeclaration(n) && n.name?.text === "errorMessage") leaves(n.parameters[1]?.initializer, file);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
// The API's own error messages (server/src): lib/api.ts translates them when they arrive.
const serverRoot = join(root, "../server/src");
const serverFiles = (() => {
  try {
    return readdirSync(serverRoot, { recursive: true }).filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => join(serverRoot, f));
  } catch {
    return []; // the client alone, without the server beside it
  }
})();
const SERVER_AREA = join(root, "lib/api.ts");
for (const file of serverFiles) {
  const source = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const numbers = Object.fromEntries([...source.matchAll(/const (\w+) = (\d+);/g)].map((m) => [m[1], m[2]]));
  const message = (node) => {
    if (!node) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return add(node.text, SERVER_AREA);
    // `… at most ${MAX_ITEMS} items.`: filled in from the file's number constants.
    if (ts.isTemplateExpression(node) && node.templateSpans.every((s) => ts.isIdentifier(s.expression) && s.expression.text in numbers)) {
      add(node.head.text + node.templateSpans.map((s) => numbers[s.expression.text] + s.literal.text).join(""), SERVER_AREA);
    }
  };
  const visit = (n) => {
    if (ts.isNewExpression(n) && n.expression.getText(sf) === "AppError") message(n.arguments?.[2]);
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText(sf);
      if (callee === "forbidden") message(n.arguments[0]);
      // access.routes.ts: notFound("role") → "That role doesn't exist."
      if (callee === "notFound" && n.arguments.length === 1 && ts.isStringLiteral(n.arguments[0])) add(`That ${n.arguments[0].text} doesn't exist.`, SERVER_AREA);
    }
    // The error handler's own table (a body that isn't JSON, too large, …).
    if (file.endsWith("error-handler.ts") && ts.isPropertyAssignment(n) && n.name.getText(sf) === "message") message(n.initializer);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

// The admin pages' tab titles (their metadata), translated by AdminLangRoot.
for (const file of files("app/[lang]/admin")) {
  for (const m of readFileSync(file, "utf8").matchAll(/\btitle: "([^"]+)"/g)) add(m[1], file);
  for (const m of readFileSync(file, "utf8").matchAll(/template: "%s · ([^"]+)"/g)) add(m[1], file);
}

for (const file of files(SECTIONS)) {
  for (const m of readFileSync(file, "utf8").matchAll(/\b(?:label|placeholder): "([^"]+)"/g)) add(m[1], file);
}

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const problems = [];
const missing = {};
const dictionaries = {};
for (const locale of LOCALES) {
  const dir = join(root, "i18n/admin", locale);
  const dict = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    let data;
    try {
      data = JSON.parse(readFileSync(join(dir, f), "utf8"));
    } catch {
      problems.push(`${locale}/${f} is not valid JSON`);
      continue;
    }
    for (const [k, v] of Object.entries(data)) {
      if (k in dict && dict[k] !== v) problems.push(`${locale}: "${k}" is translated twice, differently (${f})`);
      dict[k] = v;
      if (typeof v !== "string" || !v.trim()) problems.push(`${locale}/${f}: "${k}" is empty`);
      else for (const form of v.split("|")) {
        // A plural form may leave out {count} (Russian "one" can be written without the number).
        const want = placeholders(k).split(",").filter((p) => p && (p !== "count" || form.includes("{count}"))).join(",");
        if (placeholders(form) !== want) problems.push(`${locale}/${f}: "${k}" has placeholders {${placeholders(form)}}, English has {${placeholders(k)}}`);
      }
    }
  }
  dictionaries[locale] = dict;
  for (const [text, where] of used) {
    if (text in dict) continue;
    problems.push(`${locale}: no translation for "${text}" (${[...where][0]})`);
    const area = areaOf([...where][0]);
    ((missing[locale] ??= {})[area] ??= []).push(text);
  }
}

if (process.argv.includes("--missing")) {
  console.log(JSON.stringify(missing, null, 1));
  process.exit(0);
}
if (problems.length) {
  console.error(`Admin i18n check failed (${problems.length}):\n  ${problems.slice(0, 60).join("\n  ")}${problems.length > 60 ? `\n  … and ${problems.length - 60} more` : ""}`);
  process.exit(1);
}
console.log(`Admin i18n check passed: ${used.size} texts translated into ${LOCALES.join(", ")}.`);
