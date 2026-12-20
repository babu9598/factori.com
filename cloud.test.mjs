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
    // Synthetic, text-only test fixtures for the two supported formats.
    const pdfFile =
      "JVBERi0xLjMKJZOMi54gUmVwb3J0TGFiIEdlbmVyYXRlZCBQREYgZG9jdW1lbnQgKG9wZW5zb3VyY2UpCjEgMCBvYmoKPDwKL0YxIDIgMCBSCj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9CYXNlRm9udCAvSGVsdmV0aWNhIC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nIC9OYW1lIC9GMSAvU3VidHlwZSAvVHlwZTEgL1R5cGUgL0ZvbnQKPj4KZW5kb2JqCjMgMCBvYmoKPDwKL0NvbnRlbnRzIDcgMCBSIC9NZWRpYUJveCBbIDAgMCA1OTUuMjc1NiA4NDEuODg5OCBdIC9QYXJlbnQgNiAwIFIgL1Jlc291cmNlcyA8PAovRm9udCAxIDAgUiAvUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PiAvUm90YXRlIDAgL1RyYW5zIDw8Cgo+PiAKICAvVHlwZSAvUGFnZQo+PgplbmRvYmoKNCAwIG9iago8PAovUGFnZU1vZGUgL1VzZU5vbmUgL1BhZ2VzIDYgMCBSIC9UeXBlIC9DYXRhbG9nCj4+CmVuZG9iago1IDAgb2JqCjw8Ci9BdXRob3IgKGFub255bW91cykgL0NyZWF0aW9uRGF0ZSAoRDoyMDI2MTIyMDE2MDAxNiswMCcwMCcpIC9DcmVhdG9yIChhbm9ueW1vdXMpIC9LZXl3b3JkcyAoKSAvTW9kRGF0ZSAoRDoyMDI2MTIyMDE2MDAxNiswMCcwMCcpIC9Qcm9kdWNlciAoUmVwb3J0TGFiIFBERiBMaWJyYXJ5IC0gXChvcGVuc291cmNlXCkpIAogIC9TdWJqZWN0ICh1bnNwZWNpZmllZCkgL1RpdGxlICh1bnRpdGxlZCkgL1RyYXBwZWQgL0ZhbHNlCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9Db3VudCAxIC9LaWRzIFsgMyAwIFIgXSAvVHlwZSAvUGFnZXMKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL0ZpbHRlciBbIC9BU0NJSTg1RGVjb2RlIC9GbGF0ZURlY29kZSBdIC9MZW5ndGggMTQyCj4+CnN0cmVhbQpHYXBRaDBFPUYsMFVcSDNUXHBOWVReUUtrP3RjPklQLDtXI1UxXjIzaWhQRU1fP0NXNEtJU2k2OmJXLjZPQl9xdVFkamY8ImRkYEVlPT9HZ2UwNSclImluOkpkW1w2IktvakgvZURURF5iXnBIMnBXTzgoVEYubDE5bmVaW0tiLGh0QDEkNj5IWnBOSX4+ZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwNjEgMDAwMDAgbiAKMDAwMDAwMDA5MiAwMDAwMCBuIAowMDAwMDAwMTk5IDAwMDAwIG4gCjAwMDAwMDA0MDIgMDAwMDAgbiAKMDAwMDAwMDQ3MCAwMDAwMCBuIAowMDAwMDAwNzMxIDAwMDAwIG4gCjAwMDAwMDA3OTAgMDAwMDAgbiAKdHJhaWxlcgo8PAovSUQgCls8Y2E0YWZjYzgzNGMyYzFhNDFiZjRkYTc4NzQ2YzVkNzk+PGNhNGFmY2M4MzRjMmMxYTQxYmY0ZGE3ODc0NmM1ZDc5Pl0KJSBSZXBvcnRMYWIgZ2VuZXJhdGVkIFBERiBkb2N1bWVudCAtLSBkaWdlc3QgKG9wZW5zb3VyY2UpCgovSW5mbyA1IDAgUgovUm9vdCA0IDAgUgovU2l6ZSA4Cj4+CnN0YXJ0eHJlZgoxMDIyCiUlRU9GCg==";
    const docxFile =
      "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";
    const application = {
      action: "apply",
      name: "Demo Test",
      role: "Angular Developer",
      filename: "test.pdf",
      file: pdfFile,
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
    assert.equal(check.resume, undefined);
    const verifyFile = async (file) => {
      const data = (await read()).data;
      const index = data.people.length - 1;
      const path = "/api/resume/" + index;
      const person = data.people[index];
      assert.equal(person.resume.score, 100);
      assert.equal(person.resume.matched.length, 4);
      assert.equal(person.resume.original, undefined);
      await request(path + "/view", "", null, 401);
      for (const user of [e, c, m])
        for (const route of ["/view", "/download"])
          await request(path + route, user, null, 403);
      assert.match(
        (await (await request(path + "/view", h)).json()).text,
        /Demo Developer/,
      );
      const download = await request(path + "/download", h);
      assert.match(download.headers.get("content-disposition"), /attachment/);
      assert.equal(
        Buffer.from(await download.arrayBuffer()).toString("base64"),
        file,
      );
    };
    await verifyFile(pdfFile);
    await request("/api/candidate", "", application, 409);
    await request("/api/candidate", "", {
      ...application,
      filename: "test.docx",
      file: docxFile,
    });
    await verifyFile(docxFile);
    await request("/api/candidate", "", { ...application, file: "YWJj" }, 400);
    await request(
      "/api/candidate",
      "",
      { ...application, filename: "resume.exe" },
      400,
    );
    await request(
      "/api/candidate",
      "",
      { ...application, file: Buffer.alloc(5242881).toString("base64") },
      413,
    );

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
