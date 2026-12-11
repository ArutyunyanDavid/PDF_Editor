import { useEffect, useRef, useState, type RefObject } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Hand,
  Highlighter,
  ImagePlus,
  PenLine,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import {
  combine,
  exportPdf,
  parseRange,
  type Sheet,
  type Mark,
  inspect,
  canEncodeText,
} from "./pdf";
import type { ToolId, LocalDoc } from "./tools";
import Viewer, { type Pen } from "./Viewer";
import SavePdf, { downloadLocalFile } from "./SavePdf";
import type { TelegramApp } from "./telegram";
const pens = [
  ["view", "Pan", Hand],
  ["text", "Text", Type],
  ["image", "Image", ImagePlus],
  ["sign", "Sign", PenLine],
  ["highlight", "Highlight", Highlighter],
  ["draw", "Draw", Pencil],
] as const;
export default function Editor({
  doc,
  tool,
  onClose,
  dirtyRef,
  host,
}: {
  doc: LocalDoc;
  tool: ToolId;
  onClose: () => void;
  dirtyRef: RefObject<boolean>;
  host: TelegramApp | null;
}) {
  const [bytes, setBytes] = useState(doc.bytes),
    [sheets, setSheets] = useState<Sheet[]>(() =>
      Array.from({ length: doc.pages }, (_, source) => ({
        source,
        rotation: 0,
        marks: [],
      })),
    ),
    [index, select] = useState(0),
    [history, setHistory] = useState<Sheet[][]>([]),
    [pen, setPen] = useState<Pen>(
      tool === "edit"
        ? "text"
        : ["sign", "highlight", "draw"].includes(tool)
          ? (tool as Pen)
          : "view",
    ),
    [text, setText] = useState(""),
    [color, setColor] = useState("#252d36"),
    [image, setImage] = useState<{ url: string; ratio: number } | null>(null),
    [zoom, setZoom] = useState(100),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [split, setSplit] = useState(tool === "split"),
    [range, setRange] = useState("1"),
    [dirty, setDirty] = useState(false);
  const [prepared, setPrepared] = useState<File | null>(null);
  useEffect(() => {
    if (!dirty || !host?.isVersionAtLeast("6.2")) return;
    host.enableClosingConfirmation();
    return () => host.disableClosingConfirmation();
  }, [host, dirty]);
  useEffect(() => {
    if (pen === "view" || !host?.isVersionAtLeast("7.7")) return;
    host.disableVerticalSwipes();
    return () => host.enableVerticalSwipes();
  }, [host, pen]);
  const appendInput = useRef<HTMLInputElement>(null),
    imgInput = useRef<HTMLInputElement>(null);
  function commit(next: Sheet[], idx = index) {
    setHistory((h) => [...h.slice(-39), sheets]);
    setSheets(next);
    select(Math.min(idx, next.length - 1));
    setDirty(true);
    fail("");
  }
  function change(s: Sheet) {
    commit(sheets.map((old, i) => (i === index ? s : old)));
  }
  function move(by: number) {
    const list = [...sheets],
      n = index + by;
    if (n < 0 || n >= list.length) return;
    [list[index], list[n]] = [list[n], list[index]];
    commit(list, n);
  }
  async function append(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    try {
      const before = await inspect(bytes);
      const joined = await combine([
        bytes,
        ...(await Promise.all(
          files.map(async (f) => new Uint8Array(await f.arrayBuffer())),
        )),
      ]);
      const count = await inspect(joined);
      setBytes(joined);
      commit(
        [
          ...sheets,
          ...Array.from({ length: count - before }, (_, i) => ({
            source: before + i,
            rotation: 0,
            marks: [],
          })),
        ],
        sheets.length,
      );
    } catch {
      fail("Choose unlocked PDF files to merge.");
    } finally {
      setBusy(false);
    }
  }
  async function picture(file?: File) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      c.getContext("2d")!.drawImage(im, 0, 0);
      setImage({ url: c.toDataURL(), ratio: c.width / c.height });
      setPen("image");
      fail("");
    } catch {
      fail("Choose a valid image file.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function save() {
    setBusy(true);
    try {
      const result = await exportPdf(bytes, sheets);
      const file = new File(
        [new Uint8Array(result)],
        doc.name.replace(/\.pdf$/i, "") + "-edited.pdf",
        { type: "application/pdf" },
      );
      if (host) setPrepared(file);
      else {
        downloadLocalFile(file);
        setDirty(false);
      }
      fail("");
    } catch {
      fail(
        "Could not export this PDF. Text annotations support standard Latin characters.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, dirtyRef]);
  const sheet = sheets[index];
  return (
    <main className="editor">
      <button className="back" onClick={onClose}>
        <ArrowLeft size={16} /> Workspace
      </button>
      <div className="editor-heading">
        <h1>{doc.name}</h1>
        <button className="primary" onClick={save} disabled={busy}>
          <Download size={17} />
          {busy ? "Working…" : "Download PDF"}
        </button>
      </div>
      {prepared && (
        <SavePdf
          file={prepared}
          close={() => setPrepared(null)}
          saved={() => setDirty(false)}
        />
      )}
      <fieldset disabled={busy} className="editor-body">
        <div className="toolbar">
          {pens.map(([id, label, Icon]) => (
            <button
              className={pen === id ? "selected" : ""}
              key={id}
              onClick={() => setPen(id)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
          <button
            disabled={!history.length}
            onClick={() => {
              const last = history.at(-1)!;
              setSheets(last);
              select(Math.min(index, last.length - 1));
              setHistory(history.slice(0, -1));
              setDirty(true);
            }}
          >
            <Undo2 size={17} />
            Undo
          </button>
        </div>
        <div className="options">
          {pen === "text" ? (
            <>
              <input
                aria-label="Annotation text"
                placeholder="Enter text to place on the page"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <span>Click the page to place text.</span>
            </>
          ) : pen === "image" ? (
            <>
              <button onClick={() => imgInput.current?.click()}>
                <ImagePlus size={15} />
                {image ? "Change image" : "Choose image"}
              </button>
              <span>Click the page to place your image.</span>
            </>
          ) : (
            <span>
              {
                {
                  sign: "Draw your signature directly on the page.",
                  draw: "Draw on the page with your mouse or finger.",
                  highlight: "Drag across an area to highlight it.",
                  view: "Scroll to explore the page.",
                }[pen]
              }
            </span>
          )}
          {["text", "sign", "draw"].includes(pen) && (
            <input
              aria-label="Ink color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          )}
        </div>
        <input
          hidden
          ref={imgInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void picture(e.target.files?.[0])}
        />
        <input
          hidden
          ref={appendInput}
          type="file"
          accept=".pdf"
          multiple
          onChange={(e) => {
            void append(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        {error && (
          <div role="alert" className="editor-error">
            {error}
          </div>
        )}
        <div className="editor-layout">
          <aside>
            <h3>
              Pages <small>{sheets.length}</small>
            </h3>
            <div className="page-list">
              {sheets.map((s, i) => (
                <button
                  className={index === i ? "selected" : ""}
                  key={i}
                  onClick={() => select(i)}
                >
                  Page {i + 1}
                  <small>{s.rotation ? s.rotation + "°" : ""}</small>
                </button>
              ))}
            </div>
            <div className="page-actions">
              <button
                title="Move page earlier"
                aria-label="Move page earlier"
                disabled={!index}
                onClick={() => move(-1)}
              >
                <ArrowUp size={17} />
              </button>
              <button
                title="Move page later"
                aria-label="Move page later"
                disabled={index === sheets.length - 1}
                onClick={() => move(1)}
              >
                <ArrowDown size={17} />
              </button>
              <button
                title="Rotate page"
                aria-label="Rotate page"
                onClick={() =>
                  change({ ...sheet, rotation: (sheet.rotation + 90) % 360 })
                }
              >
                <RotateCw size={17} />
              </button>
              <button
                title="Delete page"
                aria-label="Delete page"
                disabled={sheets.length === 1}
                onClick={() => commit(sheets.filter((_, i) => i !== index))}
              >
                <Trash2 size={17} />
              </button>
            </div>
            <button
              className="side-btn"
              onClick={() => appendInput.current?.click()}
            >
              <Plus size={15} />
              Merge PDFs
            </button>
            <button className="side-btn" onClick={() => setSplit(!split)}>
              Extract pages
            </button>
            {split && (
              <div className="range">
                <label>
                  Keep pages
                  <input
                    value={range}
                    onChange={(e) => setRange(e.target.value)}
                    placeholder="1, 3-5"
                  />
                </label>
                <button
                  onClick={() => {
                    try {
                      commit(
                        parseRange(range, sheets.length).map((i) => sheets[i]),
                        0,
                      );
                      setSplit(false);
                    } catch (e) {
                      fail((e as Error).message);
                    }
                  }}
                >
                  Apply range
                </button>
              </div>
            )}
          </aside>
          <section className="document-area">
            <div className="viewer-controls">
              <button
                aria-label="Previous page"
                disabled={!index}
                onClick={() => select(index - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {index + 1} / {sheets.length}
              </span>
              <button
                aria-label="Next page"
                disabled={index === sheets.length - 1}
                onClick={() => select(index + 1)}
              >
                <ChevronRight size={16} />
              </button>
              <select
                aria-label="Zoom"
                value={zoom}
                onChange={(e) => setZoom(+e.target.value)}
              >
                {[50, 75, 100, 125, 150, 200].map((z) => (
                  <option key={z} value={z}>
                    {z}%
                  </option>
                ))}
              </select>
            </div>
            <Viewer
              bytes={bytes}
              sheet={sheet}
              pen={pen}
              color={color}
              label={text}
              picture={image}
              zoom={zoom}
              add={(m: Mark) => {
                if (m.type === "text" && !canEncodeText(m.text || "")) {
                  fail("Use standard Latin characters for text annotations.");
                  return;
                }
                change({ ...sheet, marks: [...sheet.marks, m] });
              }}
              error={fail}
            />
          </section>
        </div>
      </fieldset>
    </main>
  );
}
