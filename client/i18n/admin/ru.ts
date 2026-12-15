// The admin panel in Russian: English text → translation, one file per area of the admin.
// Loaded only when an admin picks Russian (see components/admin/i18n.tsx).
import shared from "./ru/shared.json";
import access from "./ru/access.json";
import dashboard from "./ru/dashboard.json";
import pages from "./ru/pages.json";
import projects from "./ru/projects.json";
import content from "./ru/content.json";
import inquiries from "./ru/inquiries.json";
import settings from "./ru/settings.json";
import users from "./ru/users.json";
import languages from "./ru/languages.json";
import media from "./ru/media.json";
import live from "./ru/live.json";
import server from "./ru/server.json";

const dictionary: Record<string, string> = { ...shared, ...access, ...dashboard, ...pages, ...projects, ...content, ...inquiries, ...settings, ...users, ...languages, ...media, ...live, ...server };
export default dictionary;
