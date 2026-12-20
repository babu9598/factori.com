import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { must, digest } from "./access.mjs";
const limit = 5 * 1024 * 1024;
let parsing = false;
export function memoryFiles() {
  const files = new Map();
  return {
    async insertOne(file) {
      files.set(file._id, file);
    },
    async findOne({ _id }) {
      return files.get(_id);
    },
    async deleteOne({ _id }) {
      files.delete(_id);
    },
    async deleteMany({ _id }) {
      for (const id of _id.$in) files.delete(id);
    },
  };
}
export async function parseResume(v, people, skills) {
  must(
    typeof v.filename === "string" &&
      /\.(pdf|docx)$/i.test(v.filename) &&
      typeof v.file === "string" &&
      v.file.length,
    "Choose a PDF or DOCX résumé.",
    400,
  );
  const format = v.filename.split(".").pop().toLowerCase();
  const bytes = Buffer.from(v.file, "base64");
  must(bytes.length <= limit, "Maximum résumé size is 5 MB.", 413);
  must(
    bytes.length && bytes.toString("base64") === v.file,
    "Invalid file encoding.",
    400,
  );
  const fingerprint = digest(bytes);
  must(
    !people.some(
      (p) =>
        !p.closed &&
        p.role === v.role &&
        p.name.toLowerCase() === v.name.trim().toLowerCase() &&
        p.resume?.fingerprint === fingerprint,
    ),
    "Application already received. Use your original status link.",
    409,
  );
  must(
    people.reduce((sum, p) => sum + (p.resume?.size || 0), bytes.length) <=
      120 * 1024 * 1024,
    "Demo storage is full.",
    413,
  );
  must(
    !parsing,
    "Another résumé is being processed. Please retry shortly.",
    429,
  );
  parsing = true;
  let text;
  try {
    text = await new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        [
          "--max-old-space-size=128",
          fileURLToPath(new URL("./extract.mjs", import.meta.url)),
          format,
        ],
        { timeout: 12000, killSignal: "SIGKILL", maxBuffer: 600000, env: {} },
        (error, out) => {
          if (error) return reject(error);
          try {
            resolve(JSON.parse(out));
          } catch (e) {
            reject(e);
          }
        },
      );
      child.stdin.on("error", reject);
      child.stdin.end(bytes);
    });
  } catch {
    must(
      false,
      "Could not read this résumé. Use an unlocked, text-based PDF (up to 30 pages) or a DOCX file.",
      400,
    );
  } finally {
    parsing = false;
  }
  const matched = skills.filter((skill) => {
    const term = skill === "Node.js" ? "node[. ]?js" : skill;
    return new RegExp("(?:^|[^a-z0-9])" + term + "(?=$|[^a-z0-9])", "i").test(
      text,
    );
  });
  return {
    text,
    meta: {
      format,
      size: bytes.length,
      fingerprint,
      matched,
      score: Math.round((matched.length * 100) / skills.length),
    },
  };
}
