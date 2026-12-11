import {
  ArrowUpRight,
  Check,
  Highlighter,
  Image,
  PenLine,
  Pencil,
  RotateCw,
  Scissors,
  Upload,
} from "lucide-react";
import type { ToolId } from "./tools";
function Paper({
  cls = "",
  label,
  lines = true,
}: {
  cls?: string;
  label?: string;
  lines?: boolean;
}) {
  return (
    <span className={"paper " + cls}>
      <i className="fold" />
      {label && <b>{label}</b>}
      {lines && (
        <span className="paper-lines">
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  );
}
export function UploadArt() {
  return (
    <div className="upload-art" aria-hidden="true">
      <Paper cls="upload-back" />
      <Paper cls="upload-front" label="PDF" lines={false} />
      <span className="upload-arrow">
        <Upload size={18} strokeWidth={2.6} />
      </span>
    </div>
  );
}
export function Artwork({ id }: { id: ToolId }) {
  return (
    <div className={"art art-" + id} aria-hidden="true">
      <div className="art-object">
        {id === "edit" ? (
          <>
            <Paper label="Tt" cls="tilt" />
            <Pencil className="art-pen" size={42} />
          </>
        ) : id === "merge" ? (
          <>
            <Paper cls="merge-back" />
            <Paper cls="merge-front" />
            <span className="merge-check">
              <Check size={13} />
            </span>
          </>
        ) : id === "split" ? (
          <>
            <Paper cls="split-a" />
            <Paper cls="split-b" />
            <span className="cut-line" />
            <Scissors className="scissors" size={27} />
          </>
        ) : id === "organize" ? (
          <>
            <Paper cls="org-a" label="1" lines={false} />
            <Paper cls="org-b" label="2" lines={false} />
            <RotateCw className="rotate" size={24} />
          </>
        ) : id === "sign" ? (
          <>
            <Paper cls="tilt" />
            <PenLine className="art-pen" size={41} />
          </>
        ) : id === "highlight" ? (
          <>
            <Paper cls="tilt" />
            <Highlighter className="art-pen" size={40} />
          </>
        ) : id === "image" ? (
          <>
            <Paper cls="merge-back" />
            <Image className="image-art" size={52} />
            <ArrowUpRight className="rotate" size={20} />
          </>
        ) : (
          <>
            <Paper cls="tilt" />
            <Pencil className="art-pen" size={40} />
          </>
        )}
      </div>
    </div>
  );
}
