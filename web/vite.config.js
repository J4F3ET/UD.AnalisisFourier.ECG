import { defineConfig } from "vite";

// En GitHub Pages la app vive en /<repo>/; en local (dev) la base es "/".
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/UD.AnalisisFourier.ECG/" : "/",
}));
