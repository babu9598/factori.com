import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";
import {
  token,
  digest,
  hash,
  verify,
  must,
  active,
  fresh,
  id,
  view,
  apply,
} from "./access.mjs";
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const shared = read("documents.js");
const portal = read("portal.html").replace(
  "</script>",
  () => shared + "</script>",
);
const hr = read("index.html")
  .replace("<!-- mode -->", '<meta name="storage" content="atlas">')
  .replaceAll("Local SQLite", "MongoDB Atlas")
  .replaceAll("v1.0.0", "v1.4.0")
  .replace(
    '<span class="avatar">BP</span>',
    '<b>HR Admin</b><button onclick="logoutHR()">Sign out</button>',
  )
  .replace(
    'fetch("/api/workspace")',
    'fetch("/api/workspace").then(r=>{if(!r.ok)throw Error();return r})',
  )
  .replace(
    "Database unavailable. Restart server and reload.",
    "Session expired or storage unavailable. Return to the login page.",
  )
  .replace(
    "data.letters.unshift({",
    'data.letters.unshift({ employeeId:"FC"+(1001+i),',
  )
  .replace(
    "This removes all changes in this browser.",
    "This resets the shared Atlas workspace for everyone and removes new hire accounts.",
  )
  .replace(
    'p.account = p.done.includes(1) ? "Demo account ready" : "Pending";',
    'if(!["Activated","Invited"].includes(p.account))p.account="Awaiting activation";',
  )
  .replace(
    'let month = "2026-12",',
    "let month = new Date(Date.now()+19800000).toISOString().slice(0,7),",
  )
  .replace(
    'day = "2026-12-20",',
    "day = new Date(Date.now()+19800000).toISOString().slice(0,10),",
  )
  .replace(
    "shift(p.start, 29) +",
    'shift(p.start, 29) + " · FC"+(1001+i)+"</p>"+btn("Create activation link","invite("+i+")")+"<p>" +',
  )
  .replace("</script>", () => shared + read("hr-addon.js") + "</script>");
const roles = ["ceo", "hr", "manager", "employee"];
export function createApp(collection, accounts, domain, local = false) {
  must(roles.every((r) => /^[a-f0-9]{64}:[a-f0-9]{64}$/.test(accounts[r])));
  const sessions = new Map(),
    attempts = new Map(),
    origin = (local ? "http" : "https") + "://" + domain;
  async function readRow() {
    let row = await collection.findOne({ _id: "demo" });
    return {
      revision: row?.revision || 0,
      data: (row && JSON.parse(row.payload)) || fresh(),
      users: row?.users || {},
    };
  }
  async function write(row) {
    let payload = JSON.stringify(row.data);
    must(payload.length < 1900000, "Storage limit", 413);
    const result = await collection.updateOne(
      { _id: "demo", revision: row.revision },
      { $set: { payload, users: row.users }, $inc: { revision: 1 } },
      { upsert: row.revision === 0 },
    );
    must(
      result.matchedCount || result.upsertedCount,
      "Data changed. Refresh before retrying.",
      409,
    );
    row.revision++;
  }
  const cookieName = local ? "demo_sid" : "__Host-factori";
  return createServer(async (req, res) => {
    const url = req.url,
      method = req.method;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    function send(status, obj) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    }
    function html(body) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(body);
    }
    const sid = (req.headers.cookie || "")
      .split("; ")
      .find((s) => s.startsWith(cookieName + "="))
      ?.split("=")[1];
    const cookie = (s, ttl) =>
      res.setHeader(
        "Set-Cookie",
        cookieName +
          "=" +
          s +
          "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
          ttl +
          (local ? "" : "; Secure"),
      );
    let u = sessions.get(sid);
    if (u?.until <= Date.now()) {
      sessions.delete(sid);
      u = null;
    }
    try {
      if (url === "/healthz") return send(200, { up: true, version: "1.4.0" });
      if (method === "GET" && url === "/") return html(portal);
      if (method === "GET" && url === "/hr") {
        if (u?.role === "hr") return html(hr);
        res.writeHead(302, { Location: "/" });
        return res.end();
      }
      let v = {};
      if (method !== "GET") {
        must(
          req.headers.origin === origin &&
            req.headers["content-type"] === "application/json",
        );
        let raw = "";
        req.setEncoding("utf8");
        for await (let c of req) {
          raw += c;
          must(
            raw.length <= (url === "/api/workspace" ? 2000000 : 4096),
            "Too large",
            413,
          );
        }
        try {
          v = JSON.parse(raw);
        } catch {
          must(false, "Invalid JSON", 400);
        }
        must(v && typeof v === "object", "Invalid request", 400);
      }
      if (method === "POST" && url === "/api/logout") {
        sessions.delete(sid);
        cookie("", 0);
        return send(200, {});
      }
      if (method === "POST" && ["/api/login", "/api/activate"].includes(url)) {
        const now = Date.now();
        for (let [key, x] of attempts) if (x.until < now) attempts.delete(key);
        for (let [key, x] of sessions) if (x.until < now) sessions.delete(key);
        const ip =
          (req.headers["x-forwarded-for"] || "").split(",").at(-1).trim() ||
          req.socket.remoteAddress;
        const counter = attempts.get(ip) || { n: 0, until: now + 60000 };
        attempts.set(ip, counter);
        must(
          ++counter.n <= 20,
          "Too many attempts. Try again in one minute.",
          429,
        );
        const username = String(v.username || "")
            .trim()
            .toLowerCase(),
          known = roles.includes(username);
        must(
          typeof v.password === "string" && v.password.length <= 128,
          "Invalid credentials",
          401,
        );
        const row = await readRow();
        let a = /^(?:mgr)?fc\d{4,}$/.test(username)
          ? row.users[username]
          : null;
        if (url === "/api/activate") {
          must(
            a?.invite &&
              a.expires > now &&
              typeof v.code === "string" &&
              a.invite === digest(v.code) &&
              active(row.data.people[a.i]),
            "Link expired or invalid",
            403,
          );
          must(v.password.length >= 12, "Use at least 12 characters", 400);
          a.password = await hash(v.password);
          delete a.invite;
          delete a.expires;
          row.data.people[a.i][
            a.role === "manager" ? "managerAccount" : "account"
          ] = "Activated";
          await write(row);
        } else {
          const correct = await verify(
            v.password,
            (known ? accounts[username] : a?.password) || accounts.employee,
          );
          must(
            correct && (known || a?.password),
            "Incorrect username or password",
            401,
          );
        }
        const role = known ? username : a.role || "employee",
          i = known ? 13 : a.i;
        if (role === "manager" && !known)
          must(
            row.data.people[i]?.start <=
              new Date(Date.now() + 19800000).toISOString().slice(0, 10),
            "Manager start date pending",
            403,
          );
        if (role === "employee" || !known)
          must(
            active(row.data.people[i]) &&
              (!known || row.data.people[i].name === "Leela Das"),
            "Employee unavailable",
            403,
          );
        sessions.delete(sid);
        const s = token();
        sessions.set(s, {
          username,
          role,
          i,
          department: a?.department,
          identity: a?.password,
          until: now + 8 * 3600000,
        });
        cookie(s, 28800);
        return send(200, { role });
      }
      must(u, "Please sign in", 401);
      if (url === "/api/workspace") must(u.role === "hr");
      if (u.role === "hr" && url === "/api/me")
        return send(200, { role: "hr" });
      const row = await readRow();
      if (u.role === "employee" || u.identity)
        must(
          u.username === "employee"
            ? row.data.people[13]?.name === "Leela Das"
            : row.users[u.username]?.password === u.identity &&
                row.users[u.username]?.i === u.i &&
                active(row.data.people[u.i]) &&
                (u.role !== "manager" ||
                  row.data.people[u.i].team === u.department),
          "Account unavailable",
          401,
        );
      if (url === "/api/workspace" && method === "GET")
        return send(200, { revision: row.revision, data: row.data });
      if (url === "/api/workspace" && method === "PUT") {
        must(v.revision === row.revision, "Refresh HR workspace", 409);
        if(v.reset===true){
          row.data=fresh()
          row.users={}
          await write(row)
          return send(200,{revision:row.revision})
        }
        const d = v.data;
        must(
          ["people", "log", "letters", "events"].every((k) =>
            Array.isArray(d?.[k]),
          ) &&
            d.inputs &&
            d.register,
          "Invalid workspace",
          400,
        );
        for (const [k, a] of Object.entries(row.users)) {
          if (
            !active(d.people[a.i]) ||
            d.people[a.i].name !== row.data.people[a.i]?.name
          )
            delete row.users[k];
        }
        d.people.forEach((p, i) => {
          const old = row.data.people[i];
          if (active(old) && p.name === old.name) {
            for (const field of [
              "modules",
              "score",
              "course",
              "exam",
              "managerAccount",
            ])
              p[field] = old[field];
            if (p.team !== old.team) {
              delete row.users["mgr" + id(i).toLowerCase()];
              delete p.managerAccount;
            }
            must(
              p.work.length >= old.work.length &&
                old.work.every(
                  (w, j) => JSON.stringify(w) === JSON.stringify(p.work[j]),
                ) &&
                p.work
                  .slice(old.work.length)
                  .every((w) => w.done === false && w.reports.length === 0),
              "Reports belong to employees",
              403,
            );
          } else if (active(p)) {
            delete p.modules;
            delete p.managerAccount;
            delete p.score;
            delete p.exam;
            p.course = false;
          }
          if (active(p) && !active(row.data.people[i]) && i !== 13) {
            row.users[id(i).toLowerCase()] = { i };
            p.account = "Awaiting activation";
          }
        });
        row.data = d;
        await write(row);
        return send(200, { revision: row.revision });
      }
      if (url === "/api/invite" && method === "POST") {
        must(
          u.role === "hr" &&
            Number.isInteger(v.i) &&
            active(row.data.people[v.i]) &&
            (v.i !== 13 || v.role === "manager"),
        );
        must(row.revision === v.revision, "Reload HR before inviting", 409);
        const role = v.role ?? "employee",
          person = row.data.people[v.i];
        must(["employee", "manager"].includes(role));
        if (role === "manager")
          must(
            person.start <=
              new Date(Date.now() + 19800000).toISOString().slice(0, 10),
            "Create manager access on or after the start date",
            400,
          );
        const username =
            (role === "manager" ? "mgr" : "") + id(v.i).toLowerCase(),
          code = token();
        must(!row.users[username]?.password, "Already activated", 409);
        row.users[username] = {
          role,
          department: person.team,
          i: v.i,
          invite: digest(code),
          expires: Date.now() + 86400000,
        };
        person[role === "manager" ? "managerAccount" : "account"] = "Invited";
        await write(row);
        return send(200, {
          username,
          revision: row.revision,
          link: origin + "/#activate/" + username + "/" + code,
        });
      }
      if (url === "/api/train" && method === "POST") {
        must(u.role === "hr" && v.action === "train");
        must(v.revision === row.revision, "Refresh HR before assigning", 409);
        apply(
          row.data,
          {
            role: "manager",
            username: "hr",
            department: row.data.people[v.i]?.team,
          },
          v,
        );
        await write(row);
        return send(200, { revision: row.revision, data: row.data });
      }
      if (url === "/api/action" && method === "POST") {
        must(["manager", "employee"].includes(u.role));
        must(
          v.revision === row.revision,
          "Records changed. Refresh and retry.",
          409,
        );
        apply(row.data, u, v);
        await write(row);
      } else must(url === "/api/me" && method === "GET", "Not found", 404);
      return send(200, { ...view(row.data, u), revision: row.revision });
    } catch (e) {
      if (e.code === 11000) return send(409, "Refresh and retry");
      return send(
        e.status || 503,
        e.status ? e.message : "Database unavailable. Retry shortly.",
      );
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
    ROLE_HASHES,
    RENDER_EXTERNAL_HOSTNAME,
    PORT,
  } = process.env;
  if (
    !user ||
    !pass ||
    pass === "<db_password>" ||
    !/^[-a-z0-9.]+\.mongodb\.net$/i.test(host) ||
    !RENDER_EXTERNAL_HOSTNAME ||
    !ROLE_HASHES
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
    JSON.parse(ROLE_HASHES),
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
        { upsert: true },
      );
      const check = await records.findOne(
        { _id: "demo" },
        { projection: { revision: 1 } },
      );
      if (!Number.isSafeInteger(check?.revision)) throw Error();
      console.log("Atlas workspace read and upsert verified");
    } catch (err) {
      console.warn(
        "Atlas check pending",
        err.code === 8000
          ? "authentication"
          : err.code === 13
            ? "permissions"
            : "connection or storage",
      );
      setTimeout(checkStorage, 60000).unref();
    }
  }
  void checkStorage();
  process.on("SIGTERM", () => server.close(() => client.close()));
}
