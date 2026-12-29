// Regenerate faces.json from the lilpix app: node export-faces.mjs path/to/lilpix
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const src = resolve(process.argv[2] ?? ".", "src/expressions.ts");
const { EXPRESSION_NAMES, eyeGrids, ledsFor } = await import(pathToFileURL(src));
const faces = Object.fromEntries(EXPRESSION_NAMES.map((n) => {
  const [left, right] = eyeGrids(n);
  return [n, { left, right, leds: ledsFor(n).colors }];
}));
writeFileSync(new URL("faces.json", import.meta.url), JSON.stringify(faces, null, 2) + "\n");
console.log(Object.keys(faces).length, "faces");
