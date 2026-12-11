import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  Grid2X2,
  Moon,
  Maximize,
  Minimize,
  Plus,
  ShieldCheck,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { Artwork, UploadArt } from "./Artwork";
import { tools, formatSize, type ToolId, type LocalDoc } from "./tools";
import type { TelegramApp } from "./telegram";
const Editor = lazy(() => import("./Editor"));
const groups = ["All tools", "Edit", "Organize", "Convert"];
export default function App({ host }: { host: TelegramApp | null }) {
  const [fullscreen, setFullscreen] = useState(host?.isFullscreen ?? false);
  const [fullscreenAvailable, setFullscreenAvailable] = useState(
    Boolean(host?.isVersionAtLeast("8.0")),
  );
  useEffect(() => {
    if (!host) return;
    document.documentElement.dataset.telegram = "true";
    const theme = () => setDark(host.colorScheme === "dark");
    const resized = () => setFullscreen(host.isFullscreen);
    const denied = (event?: { error?: string }) => {
      resized();
      if (event?.error === "ALREADY_FULLSCREEN") return;
      if (event?.error === "UNSUPPORTED" && !host.isFullscreen)
        setFullscreenAvailable(false);
      setError(
        "Fullscreen is unavailable on this client. You can keep editing here.",
      );
    };
    theme();
    resized();
    host.onEvent("themeChanged", theme);
    host.onEvent("fullscreenChanged", resized);
    host.onEvent("fullscreenFailed", denied);
    host.ready();
    host.expand();
    return () => {
      delete document.documentElement.dataset.telegram;
      host.offEvent("themeChanged", theme);
      host.offEvent("fullscreenChanged", resized);
      host.offEvent("fullscreenFailed", denied);
    };
  }, [host]);
  const [dark, setDark] = useState(() => {
      if (host) return host.colorScheme === "dark";
      try {
        return localStorage.getItem("editpdf-theme") === "dark";
      } catch {
        return false;
      }
    }),
    [category, setCategory] = useState("All tools"),
    [files, setFiles] = useState<LocalDoc[]>([]),
    [active, setActive] = useState<LocalDoc | null>(null),
    [selected, setSelected] = useState<ToolId | null>(null),
    [drag, setDrag] = useState(false),
    [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const dirty = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null),
    pending = useRef<ToolId>("edit"),
    toolArea = useRef<HTMLElement>(null),
    menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    if (host?.isVersionAtLeast("6.9")) {
      host.setHeaderColor(dark ? "#242728" : "#ffffff");
      host.setBackgroundColor(dark ? "#181a1b" : "#fbfbf9");
    }
    if (!host) {
      try {
        localStorage.setItem("editpdf-theme", dark ? "dark" : "light");
      } catch {
        /* Storage may be disabled. */
      }
    }
  }, [dark, host]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        if (!active) setSelected(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active]);
  useEffect(() => {
    let alive = true;
    Promise.all(
      [
        ["project-brief", "Project brief.pdf", 3],
        ["design-notes", "Design notes.pdf", 2],
      ].map(async ([slug, name, pages]) => {
        const r = await fetch("/samples/" + slug + ".pdf");
        if (!r.ok) throw Error();
        return {
          name: String(name),
          bytes: new Uint8Array(await r.arrayBuffer()),
          pages: Number(pages),
          sample: true,
          key: String(slug),
        };
      }),
    )
      .then((d) => {
        if (alive) setFiles((f) => [...f, ...d]);
      })
      .catch(() => setError("The sample documents could not be loaded."));
    return () => {
      alive = false;
    };
  }, []);
  function open(d: LocalDoc, id: ToolId = "edit") {
    setActive(d);
    setSelected(id);
    setMenu(false);
    setError("");
    window.scrollTo(0, 0);
  }
  function choose(id: ToolId) {
    pending.current = id;
    setSelected(id);
    setMenu(false);
    setError("");
  }
  function browse(id: ToolId) {
    pending.current = id;
    const input = fileInput.current!;
    input.accept =
      id === "image"
        ? "image/png,image/jpeg,image/webp"
        : ".pdf,application/pdf";
    input.multiple = id === "image" || id === "merge";
    input.value = "";
    input.click();
  }
  async function read(incoming: File[], id: ToolId) {
    if (!incoming.length) return;
    setBusy(true);
    setError("");
    try {
      const { combine, fromImages, inspect } = await import("./pdf");
      if (incoming.length > 1 && id !== "image") id = "merge";
      const data =
        id === "image"
          ? await fromImages(incoming)
          : await Promise.all(
              incoming.map(async (f) => new Uint8Array(await f.arrayBuffer())),
            );
      const bytes = Array.isArray(data)
        ? data.length === 1
          ? data[0]
          : await combine(data)
        : data;
      const d = {
        name:
          id === "image"
            ? "Images.pdf"
            : incoming.length > 1
              ? "Merged document.pdf"
              : incoming[0].name,
        bytes,
        pages: await inspect(bytes),
        key: crypto.randomUUID(),
      };
      setFiles((f) => [d, ...f]);
      open(d, id);
    } catch {
      setError(
        "Could not open the file. Choose an unlocked PDF or a supported image.",
      );
    } finally {
      setBusy(false);
    }
  }
  const confirming = useRef(false);
  async function canLeave() {
    if (!active || !dirty.current) return true;
    const question = "Leave the editor and discard unsaved changes?";
    if (!host?.isVersionAtLeast("6.2")) return window.confirm(question);
    if (confirming.current) return false;
    confirming.current = true;
    try {
      return await new Promise<boolean>((done) =>
        host.showConfirm(question, done),
      );
    } finally {
      confirming.current = false;
    }
  }
  async function home() {
    if (!(await canLeave())) return;
    dirty.current = false;
    setActive(null);
    setSelected(null);
    setMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  useEffect(() => {
    if (!host?.isVersionAtLeast("6.1") || !(active || selected || menu)) return;
    const back = () => {
      const saveDialog =
        document.querySelector<HTMLDialogElement>(".save-dialog[open]");
      if (saveDialog)
        saveDialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      else if (menu) setMenu(false);
      else home();
    };
    host.BackButton.show();
    host.onEvent("backButtonClicked", back);
    return () => {
      host.offEvent("backButtonClicked", back);
      host.BackButton.hide();
    };
  }, [host, active, selected, menu]);
  return (
    <>
      <header>
        <div className="nav-inner">
          <button className="brand" aria-label="EditPDF home" onClick={home}>
            <img src="/icon.svg" alt="" />
            Edit<span>PDF</span>
          </button>
          <span className="nav-divider" />
          <nav>
            <button className="nav-active" onClick={home}>
              <Grid2X2 size={15} />
              Workspace
            </button>
            <div className="menu-wrap" ref={menuRef}>
              <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
                Tools <ChevronDown size={14} />
              </button>
              {menu && (
                <div className="tool-menu">
                  {tools.map((t) => (
                    <button
                      key={t.id}
                      onClick={async () => {
                        if (await canLeave()) {
                          dirty.current = false;
                          setActive(null);
                          choose(t.id);
                        }
                      }}
                    >
                      {t.title}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>
          <div className="nav-right">
            <span className="status-dot" />
            <span className="local">Local processing</span>
            <span className="nav-divider" />
            {host ? (
              fullscreenAvailable && (
                <button
                  className="theme"
                  aria-label={
                    fullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                  onClick={() => {
                    try {
                      if (fullscreen) host.exitFullscreen();
                      else host.requestFullscreen();
                    } catch {
                      setError("Fullscreen is unavailable on this client.");
                      setFullscreenAvailable(false);
                    }
                  }}
                >
                  {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
                </button>
              )
            ) : (
              <button
                className="theme"
                aria-label={dark ? "Use light mode" : "Use dark mode"}
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
            )}
          </div>
        </div>
      </header>
      <input
        className="hidden"
        type="file"
        ref={fileInput}
        onChange={(e) =>
          void read(Array.from(e.target.files || []), pending.current)
        }
      />
      {error && (
        <div role="alert" className="alert">
          {error}
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {active ? (
        <Suspense fallback={<main>Opening editor…</main>}>
          <Editor
            key={active.key}
            doc={active}
            tool={selected || "edit"}
            onClose={home}
            dirtyRef={dirty}
            host={host}
          />
        </Suspense>
      ) : (
        <main className="workspace">
          <div className="intro">
            <div className="eyebrow">
              <span /> WORKSPACE
            </div>
            <h1>
              Your PDF workspace<span>.</span>
            </h1>
            <p>Edit, organize, and convert your PDFs. All in your browser.</p>
          </div>
          <div className="launch-grid">
            <section
              className={"dropzone " + (drag ? "dragging" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void read(Array.from(e.dataTransfer.files), "edit");
              }}
            >
              <UploadArt />
              <h2>Drop your PDF here</h2>
              <p>or choose a file from your device</p>
              <button
                disabled={busy}
                className="primary"
                onClick={() => browse("edit")}
              >
                <Plus size={18} />
                {busy ? "Opening…" : "Choose file"}
              </button>
            </section>
            <section className="recent">
              <div className="recent-title">
                <span className="recent-clock">
                  <Clock3 size={18} />
                </span>
                <h2>Recent files</h2>
              </div>
              <div className="recent-list">
                {files.slice(0, 2).map((f) => (
                  <button key={f.key} onClick={() => open(f)}>
                    <span className="mini-file">
                      <FileText size={24} />
                    </span>
                    <span className="recent-copy">
                      <strong>{f.name}</strong>
                      <small>
                        {f.pages} pages <i>·</i> {formatSize(f.bytes.length)}
                      </small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
              <div className="recent-foot">
                <span className="tiny-dot" />
                {files.some((f) => !f.sample)
                  ? "Files from this session"
                  : "Sample files to get you started"}
              </div>
            </section>
          </div>
          <section ref={toolArea} id="tools" className="tools">
            <div className="tools-head">
              <h2>
                PDF tools<span>{tools.length}</span>
              </h2>
              <div className="filters">
                {groups.map((g) => (
                  <button
                    className={category === g ? "chosen" : ""}
                    key={g}
                    onClick={() => setCategory(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="tool-grid">
              {tools
                .filter((t) => category === "All tools" || t.group === category)
                .map((t) => (
                  <button
                    className={"tool-card " + t.color}
                    key={t.id}
                    onClick={() => choose(t.id)}
                  >
                    <Artwork id={t.id} />
                    <div className="card-copy">
                      <div>
                        <h3>{t.title}</h3>
                        <ArrowUpRight size={16} />
                      </div>
                      <p>{t.desc}</p>
                    </div>
                  </button>
                ))}
            </div>
          </section>
          <footer>
            <ShieldCheck size={15} /> Your files stay on your device.
          </footer>
        </main>
      )}
      {selected && !active && (
        <div className="backdrop" onClick={() => setSelected(null)}>
          <section
            className="dialog"
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              const buttons =
                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:not(:disabled)",
                );
              const first = buttons[0],
                last = buttons[buttons.length - 1];
              if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
              } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label={tools.find((t) => t.id === selected)?.title}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="dialog-close"
              autoFocus
              onClick={() => setSelected(null)}
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <div className={tools.find((t) => t.id === selected)?.color}>
              <Artwork id={selected} />
            </div>
            <h2>{tools.find((t) => t.id === selected)?.title}</h2>
            <p>
              {selected === "merge"
                ? "Choose PDFs in the order you want to combine them."
                : selected === "image"
                  ? "Choose JPG, PNG, or WebP images to create a PDF."
                  : tools.find((t) => t.id === selected)?.desc}
            </p>
            <button
              disabled={busy}
              className="primary"
              onClick={() => browse(selected)}
            >
              <Upload size={16} />
              {busy
                ? "Opening…"
                : selected === "image"
                  ? "Choose images"
                  : selected === "merge"
                    ? "Choose PDFs"
                    : "Choose PDF"}
            </button>
            {selected !== "image" && files.some((f) => f.sample) && (
              <button
                className="sample-link"
                onClick={() =>
                  open(
                    files.find((f) => f.sample)!,
                    selected,
                  )
                }
              >
                Try a sample document <ArrowRight size={15} />
              </button>
            )}
          </section>
        </div>
      )}
    </>
  );
}
