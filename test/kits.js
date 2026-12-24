"use strict";

// Folders as easybrandkit and easyfontkit leave them, written by a test in its own
// folder, with what it wants to be otherwise.

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { dir } = require("./helpers");

const INTER = path.join(__dirname, "fixtures", "inter-latin-400.woff2");
const INTER_TTF = path.join(__dirname, "fixtures", "inter-latin-400.ttf");

// Writes files into a new folder of the tests, a text, bytes or JSON each.
let made = 0;
function folder(files, name = `kit-${++made}`) {
  const at = path.join(dir, name);
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true });
    fs.writeFileSync(
      path.join(at, file), typeof content === "string" || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2),
    );
  }
  fs.mkdirSync(at, { recursive: true });
  return at;
}

const svg = (inside = '<rect width="60" height="20" fill="#1a6b45"/>', root = 'viewBox="0 0 60 20"') => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inside}</svg>`;

// A PNG of one color, or of `at(x, y)` giving [r, g, b, a].
function png(width, height, at = [26, 107, 69, 255]) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set(
    typeof at === "function" ? at(x, y) : at, y * (width * 4 + 1) + 1 + x * 4,
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const LOGO = {
  file: "logo-01.png", svg: "logo-01.svg", where: "header", kind: "svg", background: "#f6f5f1", onPicture: false, width: 368, height: 120,
  color: "#1a6b45",
};
const BRAND = {
  version: 1,
  url: "https://www.acme.example/",
  name: "Acme",
  generator: "easybrandkit 0.5.2",
  colors: [{ hex: "#1a6b45", role: "logo" }, { hex: "#131312", role: "heading" }, { hex: "#f6f5f1", role: "surface" }],
  fonts: { body: "Acme Text", heading: "Acme Display" },
  logos: [LOGO],
};
const YML = [
  "# The brand kit", "", "meta:", "  name: Acme", '  link: "https://www.acme.example/"', "", "color:", "  palette:", '    logo: "#1a6b45"',
  '    heading: "#131312"', "  foreground: heading", '  background: "#f6f5f1" # the page', "", "typography:", "  fonts:",
  "    - family: Acme Display", "      source: google", "  base: Acme Text", "  headings: Acme Display", "",
].join("\n");

// A brand folder: brand.json with `json` put over it, _brand.yml, its logo twice.
const brandFolder = (json = {}, files = {}) => folder(
  { "brand.json": { ...BRAND, ...json }, "_brand.yml": YML, "logo-01.svg": svg(), "logo-01.png": png(60, 20), ...files },
);

// A font folder of these faces, [family, weight, file of the fixtures, more lines].
function fontFolder(faces, { roles = {}, families = [], files = {} } = {}) {
  const css = faces.map(([family, weight, file = "inter.woff2", ...more]) => `@font-face {\n  font-family: "${family}";\n  src: url("files/${file}") format("woff2");\n  font-weight: ${weight};\n  font-style: normal;\n${more.join("\n")}\n}`);
  return folder({
    "files/inter.woff2": fs.readFileSync(INTER),
    "fonts.css": [
      ...css,
      `:root {\n${Object.entries(roles)
        .map(([role, family]) => `  --font-${role}: "${family}", sans-serif;\n  --font-${role}-free: "Else", sans-serif;`)
        .join("\n")}\n}`,
    ].join("\n\n"),
    "fonts.json": { version: 1, families },
    ...files,
  });
}

module.exports = { INTER, INTER_TTF, folder, svg, png, LOGO, BRAND, YML, brandFolder, fontFolder };
