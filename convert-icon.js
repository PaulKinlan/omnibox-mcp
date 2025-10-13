import sharp from "sharp";
import fs from "fs";

async function convertIcons() {
  const sizes = [
    { size: 16, output: "icons/icon-16.png" },
    { size: 48, output: "icons/icon-48.png" },
    { size: 128, output: "icons/icon-128.png" },
  ];

  console.log("Converting SVG to PNG icons...");

  for (const { size, output } of sizes) {
    await sharp("icon.svg").resize(size, size).png().toFile(output);
    console.log(`✓ Created ${output}`);
  }

  // Copy 128px version for notifications
  fs.copyFileSync("icons/icon-128.png", "icon.png");
  console.log("✓ Created icon.png (for notifications)");

  console.log("All icons created successfully!");
}

convertIcons().catch(console.error);
