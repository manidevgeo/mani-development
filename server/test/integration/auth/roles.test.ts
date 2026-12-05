import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../helpers/app.js";
import { ADMIN_PASSWORD, createTestAdmin, post, sessionCookieFrom, signIn } from "../../helpers/auth.js";
import { api, uploadImage } from "../../helpers/content.js";
import { resetDb } from "../../helpers/db.js";
import { inquiry } from "../../helpers/fixtures.js";
import { AREAS, OWNER_ROLE_ID } from "../../../src/modules/access/permissions.js";

/** Roles, invitations and what each role may do (Admin › Users & roles). */

const { app, db, mailer, settle, close } = buildTestApp();
const prisma = db.prisma;
afterAll(close);
afterEach(settle);

const none = () => Object.fromEntries(AREAS.map((a) => [a, "none"]));
const NEW_PASSWORD = "Mtatsminda-evenings-2026";

let owner: string;
beforeEach(async () => {
  await resetDb();
  mailer.sent.length = 0;
  await createTestAdmin(prisma);
  owner = await signIn(app);
});

async function createRole(permissions: Record<string, string>, name = "Editor") {
  const res = await api(app, "post", "/api/admin/access/roles", owner, { name, description: "Content only", permissions: { ...none(), ...permissions } });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

/** Invites `email` into the role and accepts the invitation; returns the new person's session cookie. */
async function invitedMember(roleId: string, email = "nino@example.com") {
  const invited = await api(app, "post", "/api/admin/access/invites", owner, { email, roleId });
  expect(invited.status).toBe(201);
  const token = new URL(invited.body.link).hash.replace("#token=", "");
  const accepted = await post(app, "/api/auth/invite/accept", { token, name: "Nino", newPassword: NEW_PASSWORD });
  expect(accepted.status).toBe(201);
  return { cookie: sessionCookieFrom(accepted)!, token, body: accepted.body };
}

describe("invitations", () => {
  it("emails a one-time link that creates the account in the role and signs the person in", async () => {
    const roleId = await createRole({ projects: "edit" });
    const invited = await api(app, "post", "/api/admin/access/invites", owner, { email: " Nino@Example.com ", roleId });
    expect(invited.body.invite).toMatchObject({ email: "nino@example.com", role: { name: "Editor" }, expired: false });
    // The test app has no SMTP: the panel is told to show the link for passing on by hand.
    expect(invited.body.emailSent).toBe(false);
    await settle();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.text).toContain(invited.body.link);

    const token = new URL(invited.body.link).hash.replace("#token=", "");
    const check = await post(app, "/api/auth/invite/check", { token });
    expect(check.body).toMatchObject({ email: "nino@example.com", role: "Editor" });

    const accepted = await post(app, "/api/auth/invite/accept", { token, name: "Nino", newPassword: NEW_PASSWORD });
    expect(accepted.status).toBe(201);
    expect(accepted.body.user).toMatchObject({ email: "nino@example.com", role: { name: "Editor", isOwner: false, permissions: { projects: "edit", pages: "none" } } });

    const session = await api(app, "get", "/api/auth/session", sessionCookieFrom(accepted)!);
    expect(session.body.user.role.name).toBe("Editor");

    // Used once only.
    expect((await post(app, "/api/auth/invite/accept", { token, name: "Nino", newPassword: NEW_PASSWORD })).status).toBe(400);
    // And the new person can sign in with the password they chose.
    await signIn(app, "nino@example.com", NEW_PASSWORD);
  });

  it("keeps the link usable after a weak password, and refuses an existing account", async () => {
    const roleId = await createRole({ projects: "view" });
    const invited = await api(app, "post", "/api/admin/access/invites", owner, { email: "nino@example.com", roleId });
    const token = new URL(invited.body.link).hash.replace("#token=", "");
    const weak = await post(app, "/api/auth/invite/accept", { token, name: "Nino", newPassword: "short" });
    expect(weak.status).toBe(400);
    expect(weak.body.error.details.fieldErrors.newPassword).toBeDefined();
    expect((await post(app, "/api/auth/invite/accept", { token, name: "Nino", newPassword: NEW_PASSWORD })).status).toBe(201);

    const again = await api(app, "post", "/api/admin/access/invites", owner, { email: "nino@example.com", roleId });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_MEMBER");
  });

  it("renewing replaces the old link, and cancelling ends it", async () => {
    const roleId = await createRole({ projects: "view" });
    const first = await api(app, "post", "/api/admin/access/invites", owner, { email: "nino@example.com", roleId });
    const oldToken = new URL(first.body.link).hash.replace("#token=", "");
    const renewed = await api(app, "post", `/api/admin/access/invites/${first.body.invite.id}/renew`, owner);
    expect(renewed.status).toBe(200);
    expect((await post(app, "/api/auth/invite/check", { token: oldToken })).status).toBe(400);

    const newToken = new URL(renewed.body.link).hash.replace("#token=", "");
    expect((await api(app, "delete", `/api/admin/access/invites/${renewed.body.invite.id}`, owner)).status).toBe(204);
    expect((await post(app, "/api/auth/invite/check", { token: newToken })).status).toBe(400);
  });
});

describe("what a role may do", () => {
  it("lets 'view' read but not change, and 'none' not even read", async () => {
    const roleId = await createRole({ projects: "edit", inquiries: "view" });
    const { cookie } = await invitedMember(roleId);
    const image = await uploadImage(app, cookie); // content editors may upload photos
    expect(image.id).toBeDefined();

    await inquiry(prisma);
    const list = await api(app, "get", "/api/admin/inquiries", cookie);
    expect(list.status).toBe(200);
    const id = list.body.items[0].id;
    const change = await api(app, "patch", `/api/admin/inquiries/${id}`, cookie, { status: "resolved" });
    expect(change.status).toBe(403);
    expect(change.body.error.message).toBe("Your role can only view Inquiries, not change it.");

    for (const path of ["/api/admin/settings", "/api/admin/services", "/api/admin/redirects", "/api/admin/pages"]) {
      const res = await api(app, "get", path, cookie);
      expect(res.status, path).toBe(403);
    }
    // People and roles are for Owners only.
    expect((await api(app, "get", "/api/admin/access/people", cookie)).status).toBe(403);
    expect((await api(app, "get", "/api/admin/access/roles", cookie)).status).toBe(403);
  });

  it("limits the dashboard, search, notifications and activity to what the role may see", async () => {
    const roleId = await createRole({ projects: "view" });
    const { cookie } = await invitedMember(roleId);
    await inquiry(prisma, { name: "Giorgi Search" });

    const dash = await api(app, "get", "/api/admin/dashboard", cookie);
    expect(dash.status).toBe(200);
    expect(dash.body.projects).not.toBeNull();
    expect(dash.body.inquiries).toBeNull();
    expect(dash.body.recentInquiries).toBeNull();

    const search = await api(app, "get", "/api/admin/search?q=Giorgi", cookie);
    expect(search.body.items).toEqual([]);
    const notes = await api(app, "get", "/api/admin/notifications", cookie);
    expect(notes.body).toEqual({ unread: 0, items: [] });
  });

  it("applies a role change at once, without signing out", async () => {
    const roleId = await createRole({ projects: "view" });
    const { cookie } = await invitedMember(roleId);
    expect((await api(app, "get", "/api/admin/services", cookie)).status).toBe(403);
    const permissions = { ...none(), projects: "view", services: "edit" };
    expect((await api(app, "put", `/api/admin/access/roles/${roleId}`, owner, { name: "Editor", permissions })).status).toBe(200);
    expect((await api(app, "get", "/api/admin/services", cookie)).status).toBe(200);
  });

  it("needs 'edit' on Menus to change a page's menu entries from the page", async () => {
    const roleId = await createRole({ pages: "edit" });
    const { cookie } = await invitedMember(roleId);
    const base = { slug: "about-us-test", titleKa: "ჩვენ შესახებ", introKa: "", isPublished: false, blocks: [] };
    expect((await api(app, "post", "/api/admin/pages", cookie, base)).status).toBe(201);
    const withMenu = await api(app, "post", "/api/admin/pages", cookie, {
      ...base,
      slug: "about-us-test-2",
      menu: { labelKa: null, labelEn: null, labelRu: null, header: { show: true, position: null }, footer: { show: false, position: null } },
    });
    expect(withMenu.status).toBe(403);
  });
});

describe("people and roles", () => {
  it("protects the Owner role and roles in use", async () => {
    const ownerRole = await api(app, "put", `/api/admin/access/roles/${OWNER_ROLE_ID}`, owner, { name: "Boss", permissions: none() });
    expect(ownerRole.status).toBe(403);
    expect((await api(app, "delete", `/api/admin/access/roles/${OWNER_ROLE_ID}`, owner)).status).toBe(403);

    const roleId = await createRole({ projects: "view" });
    await invitedMember(roleId);
    const inUse = await api(app, "delete", `/api/admin/access/roles/${roleId}`, owner);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.code).toBe("ROLE_IN_USE");

    expect((await api(app, "post", "/api/admin/access/roles", owner, { name: "Editor", permissions: none() })).status).toBe(409);
    const missingArea = await api(app, "post", "/api/admin/access/roles", owner, { name: "Half", permissions: { projects: "view" } });
    expect(missingArea.status).toBe(400);
  });

  it("changes and removes other people, never yourself", async () => {
    const roleId = await createRole({ projects: "view" });
    const viewer = await createRole({ projects: "view", pages: "view" }, "Viewer");
    const { body } = await invitedMember(roleId);
    const memberId = body.user.id;
    const me = (await api(app, "get", "/api/admin/access/people", owner)).body.people.find((p: { isYou: boolean }) => p.isYou);

    expect((await api(app, "patch", `/api/admin/access/people/${me.id}`, owner, { roleId })).status).toBe(403);
    expect((await api(app, "delete", `/api/admin/access/people/${me.id}`, owner)).status).toBe(403);

    expect((await api(app, "patch", `/api/admin/access/people/${memberId}`, owner, { roleId: viewer })).status).toBe(204);
    expect((await api(app, "delete", `/api/admin/access/people/${memberId}`, owner)).status).toBe(204);
    // Removing someone ends their sessions too.
    await expect(signIn(app, "nino@example.com", NEW_PASSWORD)).rejects.toThrow();
    expect(await prisma.adminSession.count({ where: { userId: memberId } })).toBe(0);
  });

  it("makes accounts created on the command line Owners", async () => {
    const session = await api(app, "get", "/api/auth/session", owner);
    expect(session.body.user.role).toMatchObject({ id: OWNER_ROLE_ID, isOwner: true, permissions: { settings: "edit" } });
    expect(ADMIN_PASSWORD).toBeTruthy();
  });
});
