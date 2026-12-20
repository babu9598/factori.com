import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { createApp } from "./cloud.mjs";
let row = null;
const db = {
  async findOne() {
    return row;
  },
  async updateOne(filter, op, opts) {
    if (row?.revision !== filter.revision && row) {
      if (opts.upsert) throw Object.assign(Error(), { code: 11000 });
      return { matchedCount: 0 };
    }
    row = {
      payload: op.$set.payload,
      revision: filter.revision + op.$inc.revision,
    };
    return { matchedCount: 1 };
  },
};
const secret = randomUUID(),
  server = createApp(db, secret, "example.test");
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  const base = "http://127.0.0.1:" + server.address().port,
    url = base + "/api/workspace";
  const headers = {
    authorization: "Basic " + Buffer.from("demo:" + secret).toString("base64"),
    origin: "https://example.test",
    "content-type": "application/json",
  };
  const put = (revision, origin = headers.origin) =>
    fetch(url, {
      method: "PUT",
      headers: { ...headers, origin },
      body: JSON.stringify({
        revision,
        data: {
          people: [],
          log: [],
          letters: [],
          events: [],
          inputs: {},
          register: {},
        },
      }),
    });
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(base)).status, 401);
  assert.equal((await fetch(base + "/healthz")).status, 200);
  const html = await (await fetch(base, { headers })).text();
  assert.ok(html.includes('content="atlas"') && !html.includes(secret));
  assert.equal((await put(0, "https://other.test")).status, 403);
  assert.equal((await put(0)).status, 200);
  assert.equal((await put(0)).status, 409);
  assert.equal((await put(1)).status, 200);
  assert.equal((await (await fetch(url, { headers })).json()).revision, 2);
  db.findOne = async () => {
    throw Error("private");
  };
  assert.equal((await fetch(url, { headers })).status, 503);
  console.log(
    "PASS — cloud authentication, origin, mocked persistence, conflicts and outage",
  );
} finally {
  server.close();
}
