import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";

type BridgeWindow = Window & {
  sent: string[];
  Telegram: { WebView: { receiveEvent(type: string, data: unknown): void } };
};
async function launch(page: Page, version = "8.0") {
  await page.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, {
      sent,
      TelegramWebviewProxy: {
        postEvent(type: string) {
          sent.push(type);
        },
      },
    });
  });
  await page.goto(
    "/#" +
      new URLSearchParams({
        tgWebAppPlatform: "ios",
        tgWebAppVersion: version,
        tgWebAppThemeParams: JSON.stringify({ bg_color: "#161617" }),
      }),
  );
  await expect(page.locator("html")).toHaveAttribute("data-telegram", "true");
}
async function emit(
  page: Page,
  type: string,
  data: Record<string, unknown> = {},
) {
  await page.evaluate(
    ({ type, data }) =>
      (window as BridgeWindow).Telegram.WebView.receiveEvent(type, data),
    { type, data },
  );
}
async function sample(page: Page) {
  await page.getByRole("button", { name: /Design notes.pdf/ }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".loading-page")).toHaveCount(0);
}
test("Telegram SDK handles live theme, safe areas, fullscreen and back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await launch(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await emit(page, "theme_changed", { theme_params: { bg_color: "#ffffff" } });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByLabel("Enter fullscreen").click();
  expect(await page.evaluate(() => (window as BridgeWindow).sent)).toEqual(
    expect.arrayContaining([
      "web_app_ready",
      "web_app_expand",
      "web_app_request_fullscreen",
    ]),
  );
  await emit(page, "fullscreen_changed", { is_fullscreen: true });
  await emit(page, "safe_area_changed", { top: 24 });
  await emit(page, "content_safe_area_changed", { top: 42 });
  await expect(page.locator("body")).toHaveCSS("padding-top", "66px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await page.getByLabel("Exit fullscreen").click();
  await emit(page, "fullscreen_changed", { is_fullscreen: false });
  await sample(page);
  await emit(page, "back_button_pressed");
  await expect(page.getByText("Your PDF workspace.")).toBeVisible();
  await emit(page, "fullscreen_failed", { error: "UNSUPPORTED" });
  await expect(page.getByLabel("Enter fullscreen")).toHaveCount(0);
});

test("upload, edit and save a Telegram download without transferring the PDF", async ({
  page,
}) => {
  const network: string[] = [];
  page.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      (r.method() !== "GET" || new URL(r.url()).hostname !== "127.0.0.1")
    )
      network.push(r.url());
  });
  await launch(page);
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose file" }).click();
  await (await picker).setFiles("public/samples/design-notes.pdf");
  await expect(
    page.getByRole("heading", { name: "design-notes.pdf" }),
  ).toBeVisible();
  await page.getByLabel("Rotate page", { exact: true }).click();
  await emit(page, "back_button_pressed");
  expect(await page.evaluate(() => (window as BridgeWindow).sent)).toContain(
    "web_app_open_popup",
  );
  await emit(page, "popup_closed", { button_id: "" });
  await page.getByRole("button", { name: "Download PDF" }).click();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download a copy" }).click();
  const file = await event;
  expect(file.suggestedFilename()).toBe("design-notes-edited.pdf");
  const saved = await PDFDocument.load(await readFile((await file.path())!));
  expect(saved.getPages()[0].getRotation().angle).toBe(90);
  await page.getByRole("button", { name: "I saved the PDF" }).click();
  await emit(page, "back_button_pressed");
  await expect(page.getByText("Your PDF workspace.")).toBeVisible();
  expect(network).toEqual([]);
  expect(
    await page.evaluate(() => (window as BridgeWindow).sent),
  ).not.toContain("web_app_request_file_download");
});

test("share cancellation keeps the PDF available for a second user gesture", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperties(navigator, {
      canShare: {
        value: ({ files }: ShareData) => files?.[0]?.type === "application/pdf",
      },
      share: {
        value: async ({ files }: ShareData) => {
          if (!navigator.userActivation.isActive)
            throw Error("Missing user gesture");
          if (!attempts++) throw new DOMException("Cancelled", "AbortError");
          document.body.dataset.shared = files?.[0]?.name;
        },
      },
    });
  });
  await launch(page, "7.0");
  await expect(page.getByLabel("Enter fullscreen")).toHaveCount(0);
  await sample(page);
  await page.getByRole("button", { name: "Download PDF" }).click();
  const share = page.getByRole("button", { name: "Open share sheet" });
  await share.click();
  await expect(share).toBeEnabled();
  await share.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute(
    "data-shared",
    "Design notes-edited.pdf",
  );
});

test("device picker writes a complete local PDF on a fresh tap", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      showSaveFilePicker: async () => {
        if (!navigator.userActivation.isActive)
          throw Error("Missing user gesture");
        return {
          createWritable: async () => ({
            write: async (file: File) => {
              document.body.dataset.saved = await file.slice(0, 5).text();
            },
            close: async () => {},
            abort: async () => {},
          }),
        };
      },
    });
  });
  await launch(page);
  await sample(page);
  await page.getByRole("button", { name: "Download PDF" }).click();
  await page.getByRole("button", { name: "Save to device" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-saved", "%PDF-");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
