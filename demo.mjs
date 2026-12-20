// Run a disposable local copy for rehearsals without connecting to Atlas.
import { createApp } from "./cloud.mjs";
import { hash, token } from "./access.mjs";
let row;
const memory = {
  async findOne() { return structuredClone(row); },
  async updateOne(filter, change) {
    if ((row?.revision ?? 0) !== filter.revision) return { matchedCount: 0 };
    row = structuredClone({...change.$set, revision:filter.revision+1});
    return { matchedCount: 1 };
  }
};
const keys = {};
const password = token().slice(0, 20);
for(const role of ["hr", "ceo", "manager", "employee"]) keys[role]=await hash(password);
const host = "127.0.0.1";
const port = 3913;
createApp(memory,keys,host+":"+port,true).listen(port,host,()=>{
 console.log("Local rehearsal only · http://127.0.0.1:3913");
 console.log("Users: hr, ceo, manager, employee. Temporary password:",password);
});
