import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
test("sample can be edited, reordered, and downloaded locally", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Project brief.pdf/ }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".loading-page")).toHaveCount(0);
  await page.getByLabel("Annotation text").fill("Reviewed");
  await page.locator(".overlay").click({ position: { x: 80, y: 100 } });
  await expect(page.locator(".overlay text")).toHaveText("Reviewed");
  await page.getByLabel("Rotate page", { exact: true }).click();
  await page.getByLabel("Move page later").click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const file = await downloaded;
  const result = await PDFDocument.load(await readFile((await file.path())!));
  expect(result.getPageCount()).toBe(3);
  expect(result.getPages()[1].getRotation().angle).toBe(90);
});
test("mobile filters, theme, upload, extract, and merge", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Convert", exact: true }).click();
  await expect(page.locator(".tool-card")).toHaveCount(1);
  await page.getByLabel("Use dark mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page
    .locator("input[type=file]")
    .setInputFiles("public/samples/design-notes.pdf");
  await expect(page.locator(".page-list button")).toHaveCount(2);
  await page.getByRole("button", { name: "Extract pages" }).click();
  await page.getByLabel("Keep pages").fill("2");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(page.locator(".page-list button")).toHaveCount(1);
  await page
    .locator("input[multiple]")
    .last()
    .setInputFiles("public/samples/project-brief.pdf");
  await expect(page.locator(".page-list button")).toHaveCount(4);
});
test("images convert into a downloadable page", async ({ page }) => {
  await page.goto("/");
  await page.locator(".tool-card").filter({ hasText: "Image to PDF" }).click();
  const pick = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose images" }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 120;
    c.height = 90;
    return c.toDataURL().split(",")[1];
  });
  await (
    await pick
  ).setFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByRole("heading", { name: "Images.pdf" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const doc = await PDFDocument.load(
    await readFile((await (await download).path())!),
  );
  expect(doc.getPages()[0].getSize()).toEqual({ width: 120, height: 90 });
});
