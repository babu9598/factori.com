// Parse untrusted uploads out of process. The parent bounds time and input size.
import { SaxesParser } from "saxes";
import yauzl from "yauzl";
import { promisify } from "node:util";
function check(ok) {
  if (!ok) throw Error("Invalid document");
}
async function docx(bytes) {
  check(bytes.readUInt32LE(0) === 0x04034b50);
  const zip = await promisify(yauzl.fromBuffer)(bytes, { lazyEntries: true });
  check(zip.entryCount <= 500);
  let total = 0,
    xml,
    types;
  const next = () =>
    new Promise((resolve, reject) => {
      const clean = () => {
        zip.off("entry", entry);
        zip.off("error", error);
      };
      function entry(item) {
        clean();
        resolve(item);
      }
      function error(e) {
        clean();
        reject(e);
      }
      zip.once("entry", entry);
      zip.once("error", error);
      zip.readEntry();
    });
  try {
    for (let i = 0; i < zip.entryCount; i++) {
      const item = await next();
      total += item.uncompressedSize;
      check(
        total <= 32 * 1024 * 1024 &&
          !item.isEncrypted() &&
          !/vbaProject\.bin$/i.test(item.fileName),
      );
      if (!["word/document.xml", "[Content_Types].xml"].includes(item.fileName))
        continue;
      check(item.uncompressedSize <= 4000000);
      const stream = await promisify(zip.openReadStream.bind(zip))(item);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const raw = Buffer.concat(chunks).toString("utf8");
      if (item.fileName === "word/document.xml") {
        check(!xml);
        xml = raw;
      } else types = raw;
    }
  } finally {
    zip.close();
  }
  check(xml && types?.includes("wordprocessingml.document.main+xml"));
  const parser = new SaxesParser({ xmlns: true });
  let text = "",
    inText = false,
    hasBody = false;
  parser.on("doctype", () => check(false));
  parser.on("opentag", (tag) => {
    if (tag.local === "body") hasBody = true;
    if (tag.local === "t") inText = true;
    if (tag.local === "tab" || tag.local === "br") text += " ";
  });
  parser.on("text", (t) => {
    if (inText) text += t;
  });
  parser.on("closetag", (tag) => {
    if (tag.local === "t") inText = false;
    if (tag.local === "p") text += "\n";
  });
  parser.write(xml).close();
  check(hasBody);
  return text;
}
async function pdf(bytes) {
  check(bytes.subarray(0, 5).toString() === "%PDF-");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: 0,
    stopAtErrors: true,
  });
  const doc = await task.promise;
  try {
    check(doc.numPages <= 30);
    let text = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      for (const item of content.items)
        if (item.str !== undefined)
          text += item.str + (item.hasEOL ? "\n" : " ");
      text += "\n";
      page.cleanup();
      check(text.length < 150000);
    }
    return text;
  } finally {
    await task.destroy();
  }
}
try {
  const parts = [];
  for await (const part of process.stdin) parts.push(part);
  const bytes = Buffer.concat(parts);
  const result = await (process.argv[2] === "pdf" ? pdf : docx)(bytes);
  const text = result
    .replace(/[\t ]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
  check(text.length > 0 && text.length <= 100000);
  process.stdout.write(JSON.stringify(text));
} catch {
  process.exitCode = 1;
}
