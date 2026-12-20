import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { spawn } from "node:child_process";
import { once } from "node:events";
const html = readFileSync(new URL("index.html", import.meta.url), "utf8");
const mock = {
  app: {},
  tabs: {},
  modal: {
    close() {},
    querySelector() {
      return {};
    },
    showModal() {},
  },
  window: { scrollTo() {} },
  document: {
    querySelector(x) {
      return x.startsWith("meta") ? null : {};
    },
  },
  localStorage: {},
  assert,
};
runInNewContext(
  html.split("<script>")[1].split("</script>")[0] +
    `
for(const n of order){go(n);assert.ok(app.innerHTML.length>200)}
assert.equal(match(person(0)).length,4)
let p={...person(12),i:12}
assert.equal(pay(p).total,40000)
p.records['2026-12-19']='Unpaid leave'
assert.equal(pay(p).days,30)
p.reviews[month]={bonus:1000}
assert.equal(pay(p).total,Math.round(40000*30/31)+1000)
p.exit={last:'2026-12-14'}
assert.equal(pay(p).days,14)
assert.equal(shift('2028-02-28',1),'2028-02-29')
approve(14,'2026-12-18',true)
assert.equal(person(14).records['2026-12-18'],'Paid leave')
assert.equal(count(person(14),'Paid leave'),1)
assert.equal(data.events.length,1)
assert.equal(last('2026-02'),'2026-02-28')
`,
  mock,
);
const port = 22000 + Math.floor(Math.random() * 10000);
const child = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url),
  env: { ...process.env, PORT: String(port), DEMO_DB: ":memory:" },
});
try {
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Server exited");
    }),
  ]);
  const origin = "http://127.0.0.1:" + port,
    url = origin + "/api/workspace";
  assert.ok((await (await fetch(origin)).text()).includes('content="sqlite"'));
  assert.equal((await (await fetch(url)).json()).revision, 0);
  let body = JSON.stringify({
    revision: 0,
    data: JSON.parse(mock.localStorage.factoriV1),
  });
  let put = () =>
    fetch(url, {
      method: "PUT",
      headers: { origin, "Content-Type": "application/json" },
      body,
    });
  assert.equal((await put()).status, 200);
  assert.equal((await put()).status, 409);
  let after = await (await fetch(url)).json();
  assert.equal(after.revision, 1);
  assert.equal(after.data.people[14].records["2026-12-18"], "Paid leave");
  console.log(
    "PASS — navigation, matching, dates, leave, payroll, SQLite save and stale-write conflict",
  );
} finally {
  child.kill();
}
