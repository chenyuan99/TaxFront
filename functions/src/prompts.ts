import * as fs from "node:fs";
import * as path from "node:path";

export function loadPrompt(name: string): string {
  // prompts.ts compiles to lib/prompts.js, so __dirname === lib/.
  // The build script copies functions/prompts/ into lib/prompts/.
  const filePath = path.join(__dirname, "prompts", `${name}.md`);
  return fs.readFileSync(filePath, "utf-8");
}
