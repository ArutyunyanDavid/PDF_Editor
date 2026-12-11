# EditPDF

EditPDF is a local-first React and TypeScript PDF workspace. Files stay in browser memory. The app serves its own PDF.js worker, fonts, character maps, and sample documents. In a regular browser, only the theme preference is stored across visits. In Telegram, the bundled official JavaScript SDK manages launch and theme settings. PDF bytes stay in memory until you export them.

## Run locally

Use Node.js 22.12+ or Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite, usually http://localhost:5173. For a production build, run `npm run build`, then `npm run preview`. Deploy the contents of `dist/` to a static host at the site root.

## Deploy to Vercel

1. Push the project to a Git repository, including `package-lock.json`, `public/telegram-web-app.js`, and `public/samples/`.
2. In Vercel, select **Add New → Project**, import the repository, and choose the directory containing `package.json` as the root.
3. Use the **Vite** preset and Node.js 24.x. The included `vercel.json` selects `npm ci`, `npm run build`, and the `dist` output directory. The build copies PDF.js resources automatically. Leave environment variables empty.
4. Deploy, then open the production HTTPS URL directly and edit a sample. Use a stable production domain that opens without a Vercel login. Telegram Web embeds the app in a frame, so keep the deployment accessible to that client.

The deployment consists of static files. [Vercel's Vite deployment guide](https://vercel.com/docs/frameworks/frontend/vite)

## Configure Telegram with BotFather

1. Open the verified **@BotFather** chat. Choose an existing bot or use `/newbot` and follow the name and username prompts. EditPDF requires no bot token or environment secret.
2. Send `/setmenubutton`, select your bot, and supply the production HTTPS URL and **Edit PDF** button label when prompted. Open the bot chat and tap its menu button.
3. To add a profile launch button, select your bot under `/mybots`, open **Bot Settings → Configure Mini App** (the label can vary by client), enable the **Main Mini App**, and enter the same URL. Its launch link is `https://t.me/YOUR_BOT_USERNAME?startapp`.
4. Open the app from the configured button on each target Telegram client. Choose a local PDF, annotate and rotate it, export it, then reopen the saved file to check it. Change Telegram's appearance while the workspace is open. Try the fullscreen control on clients that offer it.

A localhost URL is for browser development. Telegram's production launch buttons use the deployed HTTPS address. [Telegram Mini Apps and BotFather setup](https://core.telegram.org/bots/webapps#launching-mini-apps-from-the-menu-button)

## Mobile behavior and local exports

Telegram launches use the host light or dark theme, expand the viewport, and respect device and Telegram safe areas. The header offers fullscreen on API 8.0+ clients. The editor integrates native back navigation and unsaved-change confirmation on supported clients. The ordinary browser retains its theme switch and one-click download.

Inside Telegram, tap **Download PDF** to prepare the edited file. Choose **Save to device** when the file picker is available, **Open share sheet** and a local Files destination on supporting phones, or **Download a copy**. Each action runs directly from a tap. Canceling keeps the prepared PDF available. For the download link, check the downloaded file before selecting **I saved the PDF**.

Telegram's native download API needs a publicly reachable HTTPS file URL. EditPDF uses device save capabilities and an in-memory download link. Some embedded clients block blob downloads and expose neither a file picker nor file sharing. On such clients, use the regular browser with the same deployment URL and select the original PDF there. An in-progress edit belongs to the current WebView. Try exporting a sample first on an unfamiliar client. [Telegram download parameters](https://core.telegram.org/bots/webapps#downloadfileparams)

## Using the workspace

Open a sample from Recent files, drop a PDF, or choose a tool. Use Text or Image to place content by clicking or tapping a page. Drag to draw a signature, sketch, or highlight an area. The page controls move, rotate, or delete the selected page. Extract pages accepts ranges such as `3, 1-2`. Merge PDFs appends files in selection order. Use Download PDF to save the result before closing the editor. Recent files reopen the source document.

Image to PDF accepts PNG, JPEG, and WebP. Signatures are handwritten marks. Text editing adds new annotations in standard Helvetica with WinAnsi character support. Encrypted PDFs require an unlocked copy. Split exports the selected pages as one document per download. The editor supports undo for the last 40 document changes.

## Tests

```sh
npm test
npx playwright install chromium
npm run test:browser
```

To use an installed Chrome browser, set the environment variable `PLAYWRIGHT_CHANNEL` to `chrome`. Browser tests start a local development server and exercise uploads, edits, downloads, conversion, and mobile controls. Two bundled sample PDFs are reproducible with `node scripts/samples.mjs`.

## Project structure

- `src/App.tsx` manages the workspace, local file intake, theme, and navigation.
- `src/tools.ts` defines the tool catalog and local document model.
- `src/Editor.tsx` manages page selection, tools, history, and downloads.
- `src/Viewer.tsx` renders the active page with PDF.js and captures normalized annotation coordinates.
- `src/pdf.ts` contains pdf-lib transformations and export logic.
- `src/Artwork.tsx` and `src/styles.css` implement tool illustrations and responsive themes.
- `scripts/assets.mjs` copies the PDF.js resources before development and production builds.
- `src/telegram.ts` detects Telegram launch parameters and loads the locally bundled SDK. The app does not use Telegram identity or send document data to the bot.
- `src/SavePdf.tsx` handles delivery of the generated file and cancels or retries independently of editing.

The bundled SDK is the official `telegram-web-app.js?65` release, SHA-256 `baa788a6f686f4238db1b82ce8e76470930af7411b18b521ebb95a2c1480a267`. Host-integration tests exercise this SDK with a simulated native bridge. Physical-device testing uses the BotFather launch flow above. [Official SDK initialization](https://core.telegram.org/bots/webapps#initializing-mini-apps)