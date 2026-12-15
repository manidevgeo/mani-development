// The admin panel in Georgian: English text → translation, one file per area of the admin.
// Loaded only when an admin picks Georgian (see components/admin/i18n.tsx).
import shared from "./ka/shared.json";
import access from "./ka/access.json";
import dashboard from "./ka/dashboard.json";
import pages from "./ka/pages.json";
import projects from "./ka/projects.json";
import content from "./ka/content.json";
import inquiries from "./ka/inquiries.json";
import settings from "./ka/settings.json";
import users from "./ka/users.json";
import languages from "./ka/languages.json";
import media from "./ka/media.json";
import live from "./ka/live.json";
import server from "./ka/server.json";

const dictionary: Record<string, string> = { ...shared, ...access, ...dashboard, ...pages, ...projects, ...content, ...inquiries, ...settings, ...users, ...languages, ...media, ...live, ...server };
export default dictionary;
