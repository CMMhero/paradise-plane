import path from "node:path";
import * as dotenv from "dotenv";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, lazyPlugins } from "vite-plus";
import tsconfigPaths from "vite-tsconfig-paths";

dotenv.config({ path: path.resolve(__dirname, ".env") });

// Expose only vars starting with VITE_
const viteEnv = Object.keys(process.env)
  .filter((k) => k.startsWith("VITE_"))
  .reduce<Record<string, string>>((a, k) => {
    a[k] = process.env[k] ?? "";
    return a;
  }, {});

// Hasil build tiap paket workspace yang dipakai web. Garis miring maju karena
// pencocok glob menolak pemisah gaya Windows.
const WORKSPACE_DIST_ENTRIES = [
  "constants",
  "editor",
  "hooks",
  "i18n",
  "propel",
  "services",
  "shared-state",
  "ui",
  "utils",
].map((pkg) => `${path.resolve(__dirname, "../../packages", pkg, "dist").replaceAll("\\", "/")}/**/*.{js,mjs}`);

export default defineConfig(() => ({
  define: {
    "process.env": JSON.stringify(viteEnv),
  },
  build: {
    assetsInlineLimit: 0,
  },
  plugins: lazyPlugins(() => [reactRouter(), tsconfigPaths({ projects: [path.resolve(__dirname, "tsconfig.json")] })]),
  resolve: {
    alias: {
      // Next.js compatibility shims used within web
      "next/link": path.resolve(__dirname, "app/compat/next/link.tsx"),
      "next/navigation": path.resolve(__dirname, "app/compat/next/navigation.ts"),
      "next/script": path.resolve(__dirname, "app/compat/next/script.tsx"),
      // Plaza's area list alone, for the sidebar and header. Importing `plazaNav` from
      // "@plaza/ui" pulled all of Plaza into the sidebar's chunk; this keeps the
      // rest behind the lazy import in the Plaza route (paradise/PLAZA.md).
      "@plaza/ui/nav": path.resolve(__dirname, "../../packages/plaza-ui/src/data/nav.ts"),
      // Idle detector and settings of the screensaver, mounted in every workspace page. The
      // Display itself loads on first show (core/components/plaza/screensaver.tsx).
      "@plaza/ui/screensaver": path.resolve(__dirname, "../../packages/plaza-ui/src/screensaver/index.ts"),
      // Plaza's cosmetics alone (styled names, avatar rings, card frames) for people shown
      // anywhere in Space. Loaded on first sight of a non-default style
      // (core/components/plaza/plaza-cosmetics.tsx). Types: app/types/plaza-ui-cosmetics.d.ts.
      "@plaza/ui/cosmetics": path.resolve(__dirname, "../../packages/plaza-ui/src/components/cosmetics/index.ts"),
      // The pieces of Plaza's profile popup that Space's own person dialog composes (Plaza's
      // card and showcase, with Space's actions under them), loaded on the first open
      // (core/components/plaza/plaza-profile-view.tsx). Types: app/types/plaza-ui-profile.d.ts.
      "@plaza/ui/root": path.resolve(__dirname, "../../packages/plaza-ui/src/plaza-app.tsx"),
      "@plaza/ui/profile-card": path.resolve(
        __dirname,
        "../../packages/plaza-ui/src/features/profiles/profile-card.tsx"
      ),
      "@plaza/ui/profile-showcase": path.resolve(
        __dirname,
        "../../packages/plaza-ui/src/pages/collection/showcase-strip.tsx"
      ),
      "@plaza/ui/profiles-api": path.resolve(
        __dirname,
        "../../packages/plaza-ui/src/features/profiles/profiles-api.ts"
      ),
    },
    // react-router: PlazaApp (packages/plaza-ui) merender <Routes> di dalam router Space.
    dedupe: ["react", "react-dom", "react-router", "@headlessui/react"],
  },
  server: {
    host: "0.0.0.0",
  },
  optimizeDeps: {
    // Paradise: rute dipindai lewat `future.unstable_optimizeDeps` di
    // react-router.config.ts (entri ini digabung dengan milik plugin). Yang
    // ditambah di sini: `dist` paket workspace. Dependensi yang diimpor dari
    // sana (base-ui, blueprintjs, atlaskit, ...) tidak ikut terayapi dari rute,
    // jadi baru ketemu saat halaman dibuka. Vite lalu mengoptimasi ulang di
    // tengah sesi, hash bundel yang sudah dimuat jadi basi (504 "Outdated
    // Optimize Dep"), impor modul rute gagal, dan halaman tampil kosong.
    entries: WORKSPACE_DIST_ENTRIES,
  },
  // No SSR-specific overrides needed; alias resolves to ESM build
}));
