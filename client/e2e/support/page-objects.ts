import { expect, type Locator, type Page } from "@playwright/test";

/**
 * The admin UI as an admin sees it, found by role and accessible name (the site has no test ids;
 * these names are what screen readers announce, so they are stable and checked by real use).
 */

/** The History panel, shared by both editors (client/components/admin/PageHistory.tsx). */
export class HistoryPanel {
  readonly dialog: Locator;
  readonly discardPrompt: Locator;

  constructor(private readonly page: Page) {
    this.dialog = page.getByRole("dialog", { name: "Page history" });
    this.discardPrompt = page.getByRole("dialog", { name: "Discard unsaved changes?" });
  }

  /** The entries' visible labels, newest first ("Saved", "Restored from …", "Starting state"). */
  entryLabels() {
    return this.dialog.locator("li p:first-child").allInnerTexts();
  }

  /** Loads the entry at `index` (0 = newest); waits for the panel to close. */
  async load(index: number) {
    await this.dialog.getByRole("button", { name: /^Load / }).nth(index).click();
  }

  async resetToOriginal() {
    await this.dialog.getByRole("button", { name: /^Reset to original/ }).click();
  }

  resetButton() {
    return this.dialog.getByRole("button", { name: /^Reset to original/ });
  }

  async expectClosed() {
    await expect(this.dialog).toBeHidden();
  }
}

/** The in-place editor on the public page (client/components/live-edit/LiveEditor.tsx). */
export class LiveEditor {
  readonly toolbar: Locator;

  constructor(private readonly page: Page) {
    this.toolbar = page.getByRole("toolbar", { name: "Page editing" });
  }

  async open(path: string) {
    await this.page.goto(path);
    await this.page.getByRole("button", { name: "Edit page" }).click();
    await expect(this.toolbar).toBeVisible();
  }

  async openHistory() {
    await this.toolbar.getByRole("button", { name: "History" }).click();
  }

  async language(name: "ქართული" | "English" | "Русский" | "עברית") {
    await this.toolbar.getByRole("button", { name }).click();
  }

  unsavedChanges() {
    return this.toolbar.getByText("Unsaved changes");
  }

  /** Saves (the editor stays open), then closes the editor so the page shows the saved result. */
  async save() {
    await this.toolbar.getByRole("button", { name: "Save", exact: true }).click();
    await expect(this.unsavedChanges()).toBeHidden();
    await this.toolbar.getByRole("button", { name: "Close editor" }).click();
    await expect(this.toolbar).toBeHidden();
  }

  /** The page's big heading as edited in place. */
  headline() {
    return this.page.getByRole("heading", { level: 1 });
  }
}

/** The admin panel's page form (client/components/admin/PageForm.tsx). */
export class PageForm {
  constructor(private readonly page: Page) {}

  async open(pageId: string) {
    await this.page.goto(`/admin/pages/${pageId}/edit`);
    await expect(this.page.getByRole("button", { name: "Save changes" })).toBeVisible();
  }

  async openHistory() {
    await this.page.getByRole("button", { name: "History", exact: true }).click();
  }

  field(label: string) {
    return this.page.getByLabel(label, { exact: true });
  }

  unsavedNote() {
    return this.page.getByText("You have unsaved changes.");
  }

  /** The "couldn't come back" notice shown after loading a version. */
  restoreNotice() {
    return this.page.getByRole("status").filter({ hasText: "couldn’t come back" });
  }

  /** Saves; the form stays on the page and its "unsaved changes" note clears. */
  async save() {
    await this.page.getByRole("button", { name: "Save changes" }).click();
    await expect(this.page.getByRole("button", { name: "Back to pages" })).toBeVisible();
    await expect(this.unsavedNote()).toBeHidden();
  }
}
