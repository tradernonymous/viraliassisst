import { test, expect } from "@playwright/test";

test("Studio renders every group and reveals conditional pickers", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AVS Studio" })).toBeVisible();
  await expect(page.locator(".group")).toHaveCount(7);

  const reference = page.locator('.picker[data-id="reference"]');
  await expect(reference).toBeHidden();
  await page.selectOption("#f-templateSource", "reference-first");
  await expect(reference).toBeVisible();

  await page.fill("#source-path", "/tmp/opencode/avs-fixtures/test.mp4");
  await page.selectOption("#source-role", "primary");
  await page.click(".source-row button");
  await expect(page.locator("#source-list li")).toHaveCount(1);

  await page.fill("#slug", "ui-test");
  await page.click("#btn-validate");
  await expect(page.locator("#status")).toContainText(/valid|Fix/i, { timeout: 15000 });
});

test("an incompatible template + mode is reported, not silently fixed", async ({ page }) => {
  await page.goto("/");
  await page.selectOption("#f-template", "AV-08");
  await page.selectOption("#f-mode", "auto-clipper");
  await page.click("#btn-validate");
  await expect(page.locator("#status")).toContainText("Fix", { timeout: 15000 });
  await expect(page.locator("#errors li").first()).toContainText("AV-08");
});

test("Export handoff writes files and enables prompt copy", async ({ page }) => {
  await page.goto("/");
  await page.fill("#slug", "ui-test");
  await page.fill("#source-path", "/tmp/opencode/avs-fixtures/test.mp4");
  await page.click(".source-row button");
  await page.selectOption("#f-template", "AV-01");
  await page.selectOption("#f-aspect", "9x16");
  await page.click("#btn-handoff");
  await expect(page.locator("#status")).toContainText("Handoff exported", { timeout: 30000 });
  await expect(page.locator("#btn-copy")).toBeEnabled();
  await expect(page.locator("#handoff-files")).toContainText("agent-prompt.md");
});
