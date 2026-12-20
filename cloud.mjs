import { createServer } from "node:http";
import { timingSafeEqual, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";

const html = readFileSync(new URL("index.html", import.meta.url), "utf8")
  .replace("<!-- mode -->", '<meta name="storage" content="atlas">')
  .replaceAll("Local SQLite", "MongoDB Atlas")
  .replaceAll("v1.0.0", "v1.0.1")
  .replace(
    'fetch("/api/workspace")',
    'fetch("/api/workspace").then(r=>{if(!r.ok)throw Error();return r})',
  )
  .replace(
    "Database unavailable. Restart server and reload.",
    "Atlas unavailable. Check access settings and reload.",
  );
const digest = (s) => createHash("sha256").update(s).digest();
export function createApp(collection, password, domain) {
  if (!password || password.length < 16)
    throw Error("Set DEMO_PASSWORD to at least 16 characters");
  const expected = digest(
    "Basic " + Buffer.from("demo:" + password).toString("base64"),
  );
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    function json(status, obj) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    }
    if (req.url === "/healthz") return json(200, { up: true });
    if (!timingSafeEqual(digest(req.headers.authorization || ""), expected)) {
      res.setHeader(
        "WWW-Authenticate",
        'Basic realm="HR interview demo", charset="UTF-8"',
      );
      return json(401, "Sign in required");
    }
    if (req.url === "/" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (req.url !== "/api/workspace") return json(404, "Unknown route");
    try {
      if (req.method === "GET") {
        const row = await collection.findOne({ _id: "demo" });
        return json(200, {
          revision: row?.revision ?? 0,
          data: row ? JSON.parse(row.payload) : null,
        });
      }
      if (
        req.method !== "PUT" ||
        !domain ||
        req.headers.origin !== "https://" + domain ||
        req.headers["content-type"] !== "application/json"
      )
        return json(403, "Invalid origin or content type");
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2000000) return json(413, "Snapshot too large");
      }
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        return json(400, "Invalid JSON");
      }
      const { revision, data } = value || {};
      if (
        !Number.isSafeInteger(revision) ||
        revision < 0 ||
        !["people", "events", "log", "letters"].every((k) =>
          Array.isArray(data?.[k]),
        ) ||
        !data.inputs ||
        !data.register
      )
        return json(400, "Invalid workspace");
      const result = await collection.updateOne(
        { _id: "demo", revision },
        { $set: { payload: JSON.stringify(data) }, $inc: { revision: 1 } },
        { upsert: revision === 0 },
      );
      if (!result.matchedCount && !result.upsertedCount)
        return json(409, "Stale workspace");
      return json(200, { revision: revision + 1 });
    } catch (err) {
      if (err.code === 11000) return json(409, "Stale workspace");
      return json(503, "Database unavailable");
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const {
    ATLAS_USER: user,
    ATLAS_PASSWORD: pass,
    ATLAS_HOST: host,
    DEMO_PASSWORD,
    RENDER_EXTERNAL_HOSTNAME,
    PORT,
  } = process.env;
  if (
    !user ||
    !pass ||
    pass === "<db_password>" ||
    !/^[-a-z0-9.]+\.mongodb\.net$/i.test(host) ||
    !RENDER_EXTERNAL_HOSTNAME ||
    pass === DEMO_PASSWORD
  )
    throw Error("Check Atlas and Render environment settings");
  const client = new MongoClient("mongodb+srv://" + host + "/", {
    auth: { username: user, password: pass },
    authSource: "admin",
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 7000,
  });
  const server = createApp(
    client.db("factori_hrms").collection("workspaces"),
    DEMO_PASSWORD,
    RENDER_EXTERNAL_HOSTNAME,
  );
  server.listen(Number(PORT || 10000), "0.0.0.0", () =>
    console.log("HR demo listening"),
  );
  // Check the actual read and write path without changing any HR record.
  async function checkStorage() {
    const records = client.db("factori_hrms").collection("workspaces");
    try {
      await records.updateOne(
        { _id: "demo" },
        { $setOnInsert: { revision: 0, payload: "null" } },
        { upsert: true }
      );
      const check = await records.findOne({ _id: "demo" }, { projection: { revision: 1 } });
      if (!Number.isSafeInteger(check?.revision)) throw Error();
      console.log("Atlas workspace read and upsert verified");
    } catch (err) {
      console.warn("Atlas check pending", err.code === 8000 ? "authentication" : err.code === 13 ? "permissions" : "connection or storage");
      setTimeout(checkStorage, 60000).unref();
    }
  }
  void checkStorage();
  process.on("SIGTERM", () => server.close(() => client.close()));
}
