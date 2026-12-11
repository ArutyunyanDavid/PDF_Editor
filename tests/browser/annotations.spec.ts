import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";

test("draw, sign, highlight and place a local image on a page", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Design notes.pdf/ }).click();
  const overlay = page.locator(".overlay");
  await expect(overlay).toBeVisible();
  await expect(page.locator(".loading-page")).toHaveCount(0);
  for (const [tool, shape] of [
    ["Draw", "polyline"],
    ["Sign", "polyline"],
    ["Highlight", "rect"],
  ]) {
    await page.getByRole("button", { name: tool, exact: true }).click();
    const box = (await overlay.boundingBox())!;
    await page.mouse.move(box.x + 80, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 175, box.y + 130, { steps: 5 });
    await page.mouse.up();
    await expect(overlay.locator(shape).first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Image", exact: true }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 60;
    c.height = 40;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "blue";
    ctx.fillRect(0, 0, 60, 40);
    return c.toDataURL().split(",")[1];
  });
  await page
    .locator('input[accept^="image/png"]')
    .setInputFiles({
      name: "image.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await expect(
    page.getByRole("button", { name: "Change image" }),
  ).toBeVisible();
  await overlay.click({ position: { x: 170, y: 190 } });
  await expect(overlay.locator("image")).toBeVisible();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const edited = await PDFDocument.load(
    await readFile((await (await downloading).path())!),
  );
  const objects = edited
    .getPages()[0]
    .node.Resources()
    ?.lookup(PDFName.of("XObject"), PDFDict);
  expect(objects?.keys().length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(overlay.locator("image")).toHaveCount(0);
  await page.getByLabel("Delete page", { exact: true }).click();
  await expect(page.locator(".page-list button")).toHaveCount(1);
});
