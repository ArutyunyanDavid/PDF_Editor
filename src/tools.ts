export const tools = [
  {
    id: "edit",
    title: "Edit PDF",
    desc: "Add text, images, and annotations.",
    group: "Edit",
    color: "orange",
  },
  {
    id: "merge",
    title: "Merge PDFs",
    desc: "Combine multiple PDFs into one.",
    group: "Organize",
    color: "purple",
  },
  {
    id: "split",
    title: "Split PDF",
    desc: "Extract pages into a new PDF.",
    group: "Organize",
    color: "blue",
  },
  {
    id: "organize",
    title: "Organize pages",
    desc: "Reorder, rotate, or delete pages.",
    group: "Organize",
    color: "green",
  },
  {
    id: "sign",
    title: "Sign PDF",
    desc: "Draw and place your signature.",
    group: "Edit",
    color: "pink",
  },
  {
    id: "highlight",
    title: "Highlight PDF",
    desc: "Mark important parts of a page.",
    group: "Edit",
    color: "yellow",
  },
  {
    id: "image",
    title: "Image to PDF",
    desc: "Turn your images into PDF pages.",
    group: "Convert",
    color: "teal",
  },
  {
    id: "draw",
    title: "Draw on PDF",
    desc: "Sketch freely on your document.",
    group: "Edit",
    color: "indigo",
  },
] as const;
export type ToolId = (typeof tools)[number]["id"];
export interface LocalDoc {
  name: string;
  bytes: Uint8Array;
  pages: number;
  sample?: boolean;
  key: string;
}
export const formatSize = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? Math.ceil(n / 1024) + " KB"
      : (n / 1048576).toFixed(1) + " MB";
