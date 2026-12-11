export interface TelegramApp {
  colorScheme: "light" | "dark";
  isFullscreen: boolean;
  isVersionAtLeast(version: string): boolean;
  onEvent(event: string, callback: () => void): void;
  offEvent(event: string, callback: () => void): void;
  showConfirm(message: string, done: (confirmed: boolean) => void): void;
  ready(): void;
  expand(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  requestFullscreen(): void;
  exitFullscreen(): void;
  disableVerticalSwipes(): void;
  enableVerticalSwipes(): void;
  enableClosingConfirmation(): void;
  disableClosingConfirmation(): void;
  BackButton: { show(): void; hide(): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramApp };
  }
}

// The SDK also exposes a WebApp in ordinary browsers. Launch parameters
// distinguish a Mini App from someone opening the deployment URL directly.
export async function loadTelegram(): Promise<TelegramApp | null> {
  const launch = new URLSearchParams(location.hash.slice(1));
  if (
    !["tgWebAppPlatform", "tgWebAppVersion", "tgWebAppData"].some((key) =>
      launch.has(key),
    ) &&
    !("TelegramWebviewProxy" in window)
  )
    return null;
  await new Promise<void>((resolve) => {
    const sdk = document.createElement("script");
    sdk.src = "/telegram-web-app.js";
    sdk.onload = sdk.onerror = () => resolve();
    document.head.appendChild(sdk);
  });
  return window.Telegram?.WebApp ?? null;
}
