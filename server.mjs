import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const db = new DatabaseSync(process.env.DEMO_DB || "demo.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL,payload TEXT NOT NULL)",
);
db.prepare("INSERT OR IGNORE INTO workspace VALUES(1,0,?)").run("null");
const read = db.prepare("SELECT revision,payload FROM workspace WHERE id=1");
const update = db.prepare(
  "UPDATE workspace SET revision=revision+1,payload=? WHERE id=1 AND revision=?",
);
const html = readFileSync(
  new URL("index.html", import.meta.url),
  "utf8",
).replace("<!-- mode -->", '<meta name="storage" content="sqlite">');
const port = Number(process.env.PORT || 3080);
const host = "127.0.0.1:" + port;
createServer(async (req, res) => {
  function send(status, obj) {
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(obj));
  }
  if (req.headers.host !== host) return send(403, "Loopback only");
  if (req.url === "/" && req.method === "GET") {
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    });
    return res.end(html);
  }
  if (req.url !== "/api/workspace") return send(404, "Unknown endpoint");
  if (req.method === "GET") {
    let { revision, payload } = read.get();
    return send(200, { revision, data: JSON.parse(payload) });
  }
  if (
    req.method !== "PUT" ||
    req.headers.origin !== "http://" + host ||
    req.headers["content-type"] !== "application/json"
  )
    return send(403, "Expected same-origin JSON");
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2000000) return send(413, "Snapshot too large");
    }
    const { data, revision } = JSON.parse(raw);
    if (
      !Number.isSafeInteger(revision) ||
      !["people", "log", "letters", "events"].every((k) =>
        Array.isArray(data?.[k]),
      ) ||
      !data.register ||
      !data.inputs
    )
      return send(400, "Invalid workspace");
    if (!update.run(JSON.stringify(data), revision).changes)
      return send(409, "Stale revision");
    send(200, { revision: revision + 1 });
  } catch {
    send(400, "Invalid request");
  }
}).listen(port, "127.0.0.1", () =>
  console.log("factori.com demo at http://" + host),
);
