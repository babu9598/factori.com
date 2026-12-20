import { parseResume, memoryFiles } from "./resumes.mjs";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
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
  workflow,
  today,
} from "./access.mjs";
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const shell = read("dist/index.html");
const assets = new Map(
  readdirSync(new URL("./dist/assets/", import.meta.url))
    .filter((f) => /\.(js|css)$/.test(f))
    .map((f) => ["/assets/" + f, read("dist/assets/" + f)]),
);
const roles = ["ceo", "hr", "manager", "employee"];
export function createApp(
  collection,
  accounts,
  domain,
  local = false,
  files = memoryFiles(),
) {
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
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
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
      if (url === "/healthz") return send(200, { up: true, version: "3.1.0" });
      const path = url.split("?")[0];
      if (method === "GET" && path === "/apply") return html(shell);
      if (method === "GET" && assets.has(path)) {
        res.writeHead(200, {
          "Content-Type": path.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        });
        return res.end(assets.get(path));
      }
      if (method === "GET" && (path === "/" || roles.includes(path.slice(1)))) {
        if (path === "/" || u?.role === path.slice(1)) return html(shell);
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
            raw.length <=
              (url === "/api/workspace"
                ? 2000000
                : url === "/api/candidate"
                  ? 7000000
                  : 4096),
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

      if (method === "POST" && url === "/api/candidate") {
        const row = await readRow(),
          d = row.data;
        const jobs = {
          "Angular Developer": ["Angular", "TypeScript", "RxJS", "Git"],
          "Full Stack Developer": ["React", "Node.js", "SQL", "Git"],
          "HR Executive": ["Recruitment", "Excel", "Payroll", "Onboarding"],
        };
        if (v.action === "apply") {
          const ip =
            "apply:" +
            String(req.headers["x-forwarded-for"] || req.socket.remoteAddress)
              .split(",")
              .at(-1)
              .trim();
          const old = attempts.get(ip),
            entry =
              old?.until > Date.now()
                ? old
                : { until: Date.now() + 60000, n: 0 };
          attempts.set(ip, entry);
          must(
            ++entry.n <= 6 &&
              d.people.filter((p) => p.application && p.stage < 4 && !p.closed)
                .length < 100,
            "Demo application limit reached",
            429,
          );
          must(
            typeof v.role === "string" &&
              Object.hasOwn(jobs, v.role) &&
              typeof v.name === "string" &&
              /^[\p{L} .'-]{2,60}$/u.test(v.name.trim()) &&
              v.sample === true,
            "Use a fictional name, role and sample résumé",
            400,
          );
          const { text, meta } = await parseResume(v, d.people, jobs[v.role]);
          const code = token(),
            p = {
              name: v.name.trim(),
              role: v.role,
              cv: text.slice(0, 1000),
              resume: meta,
              stage: 0,
              done: [],
              application: digest(code),
              expires: Date.now() + 30 * 86400000,
            };
          d.people.push(p);
          d.log.unshift("Application received · " + p.name);
          d.events.unshift({
            month: today().slice(0, 7),
            page: 0,
            msg: d.log[0],
            auto: 1,
          });
          await files.insertOne({ _id: p.application, original: v.file, text });
          try {
            await write(row);
          } catch (error) {
            await files.deleteOne({ _id: p.application });
            throw error;
          }
          return send(200, { code });
        }
        must(typeof v.code === "string" && /^[a-f0-9]{64}$/.test(v.code));
        const p = d.people.find(
          (a) => a.application === digest(v.code) && a.expires > Date.now(),
        );
        must(p, "Application link invalid or expired", 403);
        if (v.action !== "status") {
          must(!p.closed);
          if (v.action === "confirm") {
            must(
              p.stage === 2 && p.date === v.date && !p.confirmed,
              "Refresh your interview details",
              409,
            );
            p.confirmed = true;
          } else {
            must(
              ["accept", "decline"].includes(v.action) &&
                p.stage === 3 &&
                p.released &&
                p.start === v.start &&
                p.pay === v.pay &&
                !p.decision,
              "Refresh your offer",
              409,
            );
            p.decision = v.action === "accept" ? "Accepted" : "Declined";
            if (p.decision === "Declined") p.closed = true;
          }
          d.log.unshift(p.name + " · " + (p.decision || "Interview confirmed"));
          await write(row);
        }
        return send(200, {
          name: p.name,
          role: p.role,
          stage: p.stage,
          closed: p.closed,
          confirmed: p.confirmed,
          date: p.stage === 2 ? p.date : undefined,
          decision: p.decision,
          ...(p.stage === 3 && p.released
            ? { start: p.start, pay: p.pay }
            : {}),
        });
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
          if (a.role !== "manager") {
            const person = row.data.people[a.i];
            person.done = [...new Set([...person.done, 1])];
          }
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
      if (method === "GET" && url === "/api/session")
        return send(200, { signedIn: !!u });
      must(u, "Please sign in", 401);
      if (method === "GET" && path.startsWith("/api/resume/")) {
        must(u.role === "hr");
        const match = path.match(/^\/api\/resume\/(\d+)\/(view|download)$/);
        must(match, "Invalid file request", 400);
        const person = (await readRow()).data.people[Number(match[1])];
        must(person?.resume && person.application, "Résumé not found", 404);
        const file = await files.findOne({ _id: person.application });
        must(file, "Résumé not found", 404);
        res.setHeader("Cache-Control", "private, no-store");
        if (match[2] === "view") return send(200, { text: file.text });
        const ext = person.resume.format === "pdf" ? "pdf" : "docx";
        res.writeHead(200, {
          "Content-Type":
            ext === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition":
            'attachment; filename="resume-' + match[1] + "." + ext + '"',
        });
        return res.end(Buffer.from(file.original, "base64"));
      }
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
      if (url === "/api/people" && method === "POST") {
        must(
          v.revision === row.revision,
          "Records changed. Refresh before continuing.",
          409,
        );
        workflow(row.data, row.users, u, v);
        await write(row);
        return send(
          200,
          u.role === "hr"
            ? { revision: row.revision, data: row.data }
            : { ...view(row.data, u), revision: row.revision },
        );
      }
      if (url === "/api/workspace" && method === "GET")
        return send(200, { revision: row.revision, data: row.data });
      if (url === "/api/workspace" && method === "PUT") {
        must(v.revision === row.revision, "Refresh HR workspace", 409);
        if (v.reset === true) {
          const ids = row.data.people
            .filter((p) => p.resume)
            .map((p) => p.application);
          row.data = fresh();
          row.users = {};
          await write(row);
          if (ids.length) await files.deleteMany({ _id: { $in: ids } });
          return send(200, { revision: row.revision });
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
        must(
          d.people.length >= row.data.people.length,
          "Existing records must be retained",
          400,
        );
        d.people.forEach((p, i) => {
          const old = row.data.people[i];
          if (old?.resume) p.resume = old.resume;
          else delete p.resume;
          if (!old?.application) delete p.application;
          if (old?.application) {
            must(
              p.stage === old.stage || p.stage === old.stage + 1,
              "Complete each hiring step in order",
              409,
            );
            must(
              p.name === old.name && p.role === old.role && p.cv === old.cv,
              "Application details are locked",
              409,
            );
            if (old.stage === 3 && old.released)
              must(
                old.start === p.start && old.pay === p.pay && p.released,
                "Released offer cannot be edited",
                409,
              );
            if (old.stage === 2 && p.stage === 3)
              must(
                p.date === old.date &&
                  p.feedback?.trim() &&
                  p.start >= p.date.slice(0, 10) &&
                  Number(p.pay) > 0,
                "Review interview details",
                400,
              );
            if (old.stage < 3) p.released = false;
            for (const k of ["application", "expires", "decision", "confirmed"])
              p[k] = old[k];
            if (old.stage !== 4 && p.stage === 4)
              must(
                old.stage === 3 && old.decision === "Accepted",
                "Wait for offer acceptance",
                409,
              );
            if (old.stage === 2 && p.stage === 3)
              must(old.confirmed, "Wait for interview confirmation", 409);
            if (old.closed)
              must(p.stage === old.stage, "Application is closed", 409);
          }
          if (p.stage === 2 && (old?.stage !== 2 || p.date !== old.date)) {
            const start = Date.parse(p.date + ":00+05:30");
            must(
              Number.isFinite(start) &&
                !d.people.some(
                  (other, j) =>
                    j !== i &&
                    other.stage === 2 &&
                    !other.closed &&
                    Math.abs(start - Date.parse(other.date + ":00+05:30")) <
                      1800000,
                ),
              "Interview slot unavailable. Choose another 30-minute slot.",
              409,
            );
            p.confirmed = false;
          }
          if (active(old) && p.name === old.name) {
            p.doc = old.doc;
            p.done = old.done;
            for (const k of ["lead", "proofs", "checkins"]) p[k] = old[k];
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
            for (const k of ["lead", "proofs", "checkins"]) delete p[k];
            p.done = [];
            p.doc = "";
            p.lead = "hr";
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
        for (const p of d.people) {
          if (
            p.lead?.startsWith("mgrfc") &&
            (!row.users[p.lead]?.password ||
              row.users[p.lead].department !== p.team)
          )
            p.lead = "hr";
        }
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
    false,
    client.db("factori_hrms").collection("demo_resumes"),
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
