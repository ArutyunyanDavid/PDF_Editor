import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: ["pdfjs-dist/legacy/build/pdf.mjs", "pdf-lib", "@pdf-lib/standard-fonts"],
  },
});
