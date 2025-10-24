import esbuild from "esbuild";
import { copyFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";

const watch = process.argv.includes("--watch");

// Ensure dist directory exists
if (!existsSync("dist")) {
  mkdirSync("dist", { recursive: true });
}

// esbuild configuration
const buildOptions = {
  entryPoints: [
    "src/background.js",
    "src/content-access.js",
    "src/options/options.js",
    "src/renderer/resource-viewer.js",
    "src/playground/playground.js",
    "src/skybridge/skybridge-api.js",
    "src/skybridge/skybridge-init.js",
    "src/sandbox/sandbox.js",
  ],
  bundle: true,
  outdir: "dist",
  format: "esm",
  platform: "browser",
  target: ["chrome129"],
  sourcemap: watch ? "inline" : false,
  minify: !watch,
  logLevel: "info",
  entryNames: "[dir]/[name]",
};

// Copy static files to dist
function copyStaticFiles() {
  const staticFiles = ["manifest.json"];

  staticFiles.forEach((file) => {
    try {
      copyFileSync(file, join("dist", file));
      console.log(`Copied ${file} to dist/`);
    } catch (err) {
      console.error(`Error copying ${file}:`, err);
    }
  });

  // Copy icon if it exists
  if (existsSync("icon.png")) {
    copyFileSync("icon.png", "dist/icon.png");
    console.log("Copied icon.png to dist/");
  }

  // Copy icons directory if it exists
  if (existsSync("icons")) {
    const iconsDistDir = join("dist", "icons");
    if (!existsSync(iconsDistDir)) {
      mkdirSync(iconsDistDir, { recursive: true });
    }
    const iconFiles = ["icon-16.png", "icon-48.png", "icon-128.png"];
    iconFiles.forEach((file) => {
      const src = join("icons", file);
      const dest = join(iconsDistDir, file);
      if (existsSync(src)) {
        copyFileSync(src, dest);
        console.log(`Copied ${src} to ${dest}`);
      }
    });
  }

  // Ensure subdirectories exist in dist
  const subdirs = ["options", "renderer", "playground", "skybridge", "sandbox"];
  subdirs.forEach((dir) => {
    const distDir = join("dist", dir);
    if (!existsSync(distDir)) {
      mkdirSync(distDir, { recursive: true });
    }
  });

  // Copy HTML and CSS files
  const htmlCssFiles = [
    { src: "src/options/options.html", dest: "dist/options/options.html" },
    { src: "src/options/options.css", dest: "dist/options/options.css" },
    {
      src: "src/renderer/resource-viewer.html",
      dest: "dist/renderer/resource-viewer.html",
    },
    {
      src: "src/playground/playground.html",
      dest: "dist/playground/playground.html",
    },
    {
      src: "src/playground/playground.css",
      dest: "dist/playground/playground.css",
    },
    {
      src: "src/sandbox/sandbox.html",
      dest: "dist/sandbox/sandbox.html",
    },
  ];

  htmlCssFiles.forEach(({ src, dest }) => {
    try {
      if (existsSync(src)) {
        copyFileSync(src, dest);
        console.log(`Copied ${src} to ${dest}`);
      }
    } catch (err) {
      console.error(`Error copying ${src}:`, err);
    }
  });
}

// Build function
async function build() {
  try {
    await esbuild.build(buildOptions);
    copyStaticFiles();
    console.log("Build completed successfully!");
  } catch (error) {
    console.error("Build failed:", error);
    process.exit(1);
  }
}

// Watch mode
if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log("Watching for changes...");
  copyStaticFiles();
} else {
  await build();
}
