import assert from "node:assert/strict";
import { once } from "node:events";
import { hash, proofText, token, today } from "./access.mjs";
import { createApp } from "./cloud.mjs";
let row = null;
const db = {
  async findOne() {
    return structuredClone(row);
  },
  async updateOne(filter, op, opts) {
    if (row?.revision !== filter.revision && row) {
      if (opts.upsert) throw Object.assign(Error(), { code: 11000 });
      return { matchedCount: 0 };
    }
    row = structuredClone({
      ...op.$set,
      revision: filter.revision + op.$inc.revision,
    });
    return { matchedCount: 1 };
  },
};
const passwords = {},
  keys = {};
for (const r of ["ceo", "hr", "manager", "employee"])
  keys[r] = await hash((passwords[r] = token()));
const server = createApp(db, keys, "example.test");
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const base = "http://127.0.0.1:" + server.address().port;
  const request = async (
    path,
    cookie = "",
    data,
    status = 200,
    origin = "https://example.test",
  ) => {
    let r = await fetch(base + path, {
      method: data ? (path === "/api/workspace" ? "PUT" : "POST") : "GET",
      headers: { cookie, origin, "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
      redirect: "manual",
    });
    assert.equal(r.status, status, path);
    return r;
  };
  const cookies = {};
  async function login(username, password) {
    let r = await request("/api/login", "", { username, password });
    let c = r.headers.get("set-cookie");
    assert.ok(c.includes("HttpOnly") && c.includes("Secure"));
    return (cookies[username] = c.split(";")[0]);
  }
  const me = async (c) => (await request("/api/me", c)).json();
  const act = async (c, obj, code = 200) =>
    (
      await request(
        "/api/action",
        c,
        { revision: row?.revision || 0, ...obj },
        code,
      )
    ).json();
  const read = async () => (await request("/api/workspace", cookies.hr)).json();
  await request("/api/workspace", "", null, 401);
  await request(
    "/api/login",
    "",
    { username: "hr", password: passwords.employee },
    401,
  );
  await request(
    "/api/login",
    "",
    { username: "hr", password: passwords.hr },
    403,
    "https://another.test",
  );
  for (const r of Object.keys(keys)) {
    let c = await login(r, passwords[r]);
    assert.equal((await me(c)).role, r);
    if (r !== "hr") {
      await request("/api/workspace", c, null, 403);
      await request("/api/workspace", c, {}, 403);
      await request("/hr", c, null, 302);
    }
  }
  const { manager: m, ceo: c, employee: e, hr: h } = cookies;
  const html = await (await request("/hr", h)).text();
  assert.ok(html.includes('id="root"'));
  assert.ok(
    (await (await request(html.match(/src="(\/assets\/[^"]+\.js)"/)[1])).text())
      .length > 1000,
  );
  for (const role of ["ceo", "manager", "employee"]) {
    await request("/" + role, cookies[role]);
    await request("/" + role, h, null, 302);
  }
  assert.ok(!(await me(c)).people);
  assert.ok(
    (await me(m)).team.every((p) => !p.pay && p.team === "Engineering"),
  );
  assert.equal((await me(e)).person.name, "Leela Das");
  await act(c, { action: "assign" }, 403);
  await act(
    m,
    { action: "assign", i: 14, title: "Invalid", due: today() },
    403,
  );
  await act(e, { action: "assign", i: 13 }, 403);
  await act(m, { action: "assign", i: 13, title: "QA handoff", due: today() });
  let emp = (await me(e)).person;
  assert.equal(emp.work.at(-1).title, "QA handoff");
  await act(e, {
    action: "report",
    task: emp.work.length - 1,
    note: "Tested",
    done: true,
    i: 12,
  });
  assert.equal(
    (await me(m)).team.find((p) => p.i === 13).work.at(-1).done,
    true,
  );
  await act(e, { action: "in" });
  await act(e, { action: "in" }, 409);
  await act(e, { action: "out" });
  const date = new Date(Date.parse(today()) + 86400000)
    .toISOString()
    .slice(0, 10);
  await act(e, { action: "leave", date });
  await act(m, { action: "decide", date, i: 13, approve: true });
  assert.equal((await me(e)).person.records[date], "Paid leave");
  await act(e, { action: "quiz", answers: [2, 1] });
  assert.equal((await me(e)).person.score, 100);
  let d = await read();
  d.data.people.push({ ...d.data.people[13], name: "Sample Hire" });
  await request("/api/workspace", h, d);
  await request("/api/workspace", h, d, 409);
  const i = d.data.people.length - 1;
  const { link } = await (
    await request("/api/invite", h, { revision: row.revision, i })
  ).json();
  const [username, code] = link.split("/").slice(-2),
    password = token();
  await request("/api/activate", "", { username, code, password });
  await request("/api/activate", "", { username, code, password }, 403);
  assert.equal(
    (await me(await login(username, password))).person.name,
    "Sample Hire",
  );
  const training = {
    action: "train",
    i: 13,
    title: "Orientation",
    due: today(),
    content: "Read the handbook",
    question: "What should you read?",
    a: "Handbook",
    b: "Newspaper",
    key: "1",
  };
  await act(e, training, 403);
  await act(m, { ...training, i: 14 }, 403);
  await act(m, training);
  assert.equal((await me(e)).person.modules[0].key, undefined);
  await act(m, { action: "assess", module: 0, i: 13, answer: 1 }, 403);
  await act(e, { action: "assess", module: 0, answer: 1 }, 400);
  await act(e, { action: "study", module: 0 });
  await act(e, { action: "assess", module: 0, answer: 2 });
  assert.equal((await me(e)).person.modules[0].score, 0);
  await act(e, { action: "assess", module: 0, answer: 1 });
  assert.equal(
    (await me(m)).team.find((x) => x.i === 13).modules[0].score,
    100,
  );
  await request("/api/train", h, { ...training, revision: row.revision });
  assert.equal((await me(e)).person.modules.length, 2);
  const change = await read();
  change.data.people[13].modules[1].score = 100;
  await request("/api/workspace", h, change);
  assert.equal((await me(e)).person.modules[1].score, undefined);
  const inv = { role: "manager", i: 14, revision: row.revision };
  await request("/api/invite", m, inv, 403);
  const invite = await (await request("/api/invite", h, inv)).json();
  const req = {
    username: invite.username,
    password: token(),
    code: invite.link.split("/").at(-1),
  };
  await request("/api/activate", "", req);
  const mgr = await login(req.username, req.password);
  assert.equal((await me(mgr)).department, "People");
  assert.ok(
    (await me(mgr)).team.every((p) => p.team === "People" && p.i !== 14),
  );
  await act(mgr, training, 403);
  await act(mgr, { ...training, i: 14 }, 403);
  const flow = async (cookie, v, status = 200) =>
    request("/api/people", cookie, { ...v, revision: row.revision }, status);
  const lead = { action: "lead", i: 17, lead: req.username };
  await act(mgr, { ...training, i: 17 }, 403);
  await flow(mgr, lead, 403);
  await flow(h, { ...lead, i: 14 }, 400);
  await flow(h, { ...lead, i: 13 }, 400);
  await flow(h, lead);
  assert.deepEqual(
    (await me(mgr)).team.map((p) => p.i),
    [17],
  );
  await act(mgr, { ...training, i: 17 });
  await flow(h, { ...lead, lead: "hr" });
  await act(mgr, { ...training, i: 17 }, 403);
  for (const kind of ["Identity", "Address"]) {
    const upload = { action: "proof", kind, content: proofText(13, kind) };
    const review = { action: "reviewProof", i: 13, kind, approve: true };
    await flow(e, { ...upload, content: "invalid" }, 400);
    await flow(e, upload);
    await flow(m, review, 403);
    await flow(h, { ...review, approve: false, reason: "Please resubmit" });
    await flow(e, upload);
    await flow(h, review);
    assert.equal((await me(e)).person.done.includes(0), kind === "Address");
    assert.equal((await me(m)).team.find((p) => p.i === 13).proofs, undefined);
  }
  {
    const application = {
      action: "apply",
      name: "Demo Test",
      role: "Angular Developer",
      cv: "Angular Git",
      sample: true,
    };
    const { code } = await (
      await request("/api/candidate", "", application)
    ).json();
    const check = await (
      await request("/api/candidate", "", { code, action: "status" })
    ).json();
    assert.equal(check.stage, 0);
    assert.equal(check.cv, undefined);
    await request("/api/candidate", "", { code, action: "accept" }, 409);
    await request(
      "/api/candidate",
      "",
      { code: token(), action: "status" },
      403,
    );
  }
  const feedback = {
    action: "feedback",
    day: 30,
    i: 13,
    rating: 4,
    feedback: "Review next goals",
  };
  await flow(e, feedback, 403);
  await flow(m, feedback);
  await flow(m, feedback, 409);
  assert.ok((await me(e)).person.done.includes(4));
  await request("/api/logout", e, {});
  await request("/api/me", e, null, 401);
  console.log(
    "PASS — four dashboards, isolation, clock, leave, reporting, quiz, activation and logout",
  );
} finally {
  server.close();
}
