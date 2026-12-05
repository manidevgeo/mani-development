import { describe, expect, it } from "vitest";
import { inviteEmail, passwordChangedEmail, passwordResetEmail } from "./emails.js";

const LINK = "https://www.manidevelopment.ge/admin/reset-password#token=abc";

describe("passwordResetEmail", () => {
  it("addresses the registered admin, contains the link and says it lasts 30 minutes, in Georgian then English", () => {
    const email = passwordResetEmail({ to: "dev@manidevelopment.ge", link: LINK });

    expect(email.to).toBe("dev@manidevelopment.ge");
    expect(email.subject).toBe("Reset your MANI DEVELOPMENT admin password");
    expect(email.text).toContain(LINK);
    expect(email.text).toContain("30");
    const georgian = email.text.search(/[ა-ჿ]/);
    const english = email.text.indexOf("To reset");
    expect(georgian).toBeGreaterThanOrEqual(0);
    expect(english).toBeGreaterThan(georgian);
  });
});

describe("passwordChangedEmail", () => {
  it("gives the time of the change and tells the admin what to do if it wasn't them", () => {
    const email = passwordChangedEmail({
      to: "dev@manidevelopment.ge",
      at: new Date("2026-11-21T09:05:00Z"),
      resetPageUrl: "https://www.manidevelopment.ge/admin/forgot-password",
    });

    expect(email.subject).toBe("Your MANI DEVELOPMENT admin password was changed");
    // Shown in Tbilisi time (UTC+4).
    expect(email.text).toContain("2026-11-21 13:05");
    expect(email.text).toContain("https://www.manidevelopment.ge/admin/forgot-password");
    expect(email.text).not.toContain("#token=");
  });
});

describe("designed versions", () => {
  const at = new Date("2026-11-21T09:05:00Z");
  const all = {
    reset: passwordResetEmail({ to: "dev@manidevelopment.ge", link: LINK, now: at }),
    changed: passwordChangedEmail({ to: "dev@manidevelopment.ge", at, resetPageUrl: "https://www.manidevelopment.ge/admin/forgot-password" }),
    invite: inviteEmail({ to: "nino@example.com", link: "https://www.manidevelopment.ge/admin/accept-invite#token=xyz", roleName: "Editor", invitedBy: "Gabriel", now: at }),
  };

  it.each(Object.entries(all))("%s: has an HTML version in Georgian then English, with the logo inside", (_name, email) => {
    expect(email.html).toMatch(/^<!DOCTYPE html>/);
    expect(email.html!.indexOf('<div lang="ka">')).toBeLessThan(email.html!.indexOf('<div lang="en">'));
    expect(email.html).toContain("cid:logo@manidevelopment.ge");
    expect(email.images).toEqual([expect.objectContaining({ cid: "logo@manidevelopment.ge" })]);
    // The logo and footer point to the website the links belong to.
    expect(email.html).toContain('href="https://www.manidevelopment.ge"');
  });

  it("puts the one-time links on the buttons and as copyable text", () => {
    expect(all.reset.html!.split(`href="${LINK}"`).length - 1).toBe(3);
    expect(all.invite.html).toContain("https://www.manidevelopment.ge/admin/accept-invite#token=xyz</a>");
    expect(all.changed.html).not.toContain("#token=");
    expect(all.changed.html).toContain("2026-11-21 13:05");
  });

  it("escapes the role and inviter names, which admins type", () => {
    const email = inviteEmail({ to: "nino@example.com", link: "https://www.manidevelopment.ge/x", roleName: '<img src=x onerror="1">', invitedBy: "<b>Eve</b>" });

    expect(email.html).not.toContain("<img src=x");
    expect(email.html).not.toContain("<b>Eve</b>");
    expect(email.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
  });
});
