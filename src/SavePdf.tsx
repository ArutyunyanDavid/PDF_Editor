import { useEffect, useRef, useState } from "react";

interface PdfSaveHandle {
  createWritable(): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
}
declare global {
  interface Window {
    showSaveFilePicker?: (options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<PdfSaveHandle>;
  }
}

export function downloadLocalFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// The second tap keeps the share sheet and file picker inside a fresh user gesture,
// even when building the PDF took longer than the browser's activation window.
export default function SavePdf({
  file,
  close,
  saved,
}: {
  file: File;
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState(""),
    [working, setWorking] = useState(false),
    [requested, setRequested] = useState(false);
  const canShare =
    typeof navigator.share === "function" &&
    navigator.canShare?.({ files: [file] });
  const canPick = Boolean(
    window.showSaveFilePicker && window.top === window.self,
  );
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  async function deliver(method: "share" | "picker") {
    setWorking(true);
    setMessage("");
    try {
      if (method === "share") {
        await navigator.share({ files: [file] });
      } else {
        const handle = await window.showSaveFilePicker!({
          suggestedName: file.name,
          types: [
            {
              description: "PDF document",
              accept: { "application/pdf": [".pdf"] },
            },
          ],
        });
        const output = await handle.createWritable();
        try {
          await output.write(file);
          await output.close();
        } catch (error) {
          await output.abort().catch(() => {});
          throw error;
        }
      }
      saved();
      close();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setMessage(
          "This save option is unavailable. Try another option below.",
        );
    } finally {
      setWorking(false);
    }
  }
  return (
    <dialog
      className="dialog save-dialog"
      ref={dialog}
      aria-labelledby="save-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!working) close();
      }}
    >
      <h2 id="save-title">Save edited PDF</h2>
      <p>{file.name}</p>
      {canPick && (
        <button
          className="primary"
          disabled={working}
          onClick={() => void deliver("picker")}
        >
          Save to device
        </button>
      )}
      {canShare && (
        <button
          className="primary"
          disabled={working}
          onClick={() => void deliver("share")}
        >
          Open share sheet
        </button>
      )}
      <button
        className="primary"
        disabled={working}
        onClick={() => {
          downloadLocalFile(file);
          setRequested(true);
          setMessage(
            "Download requested. Check your downloads before closing the editor.",
          );
        }}
      >
        Download a copy
      </button>
      <p role="status">
        {message ||
          (canShare
            ? "Choose a local files destination in the share sheet to keep the PDF on your device."
            : "File saving depends on the options supported by your Telegram client.")}
      </p>
      {requested && (
        <button
          className="sample-link"
          disabled={working}
          onClick={() => {
            saved();
            close();
          }}
        >
          I saved the PDF
        </button>
      )}
      <button className="sample-link" disabled={working} onClick={close}>
        Return to editor
      </button>
    </dialog>
  );
}
