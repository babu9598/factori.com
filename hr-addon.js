async function logoutHR() {
  await queue;
  await fetch("/api/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  location.replace("/");
}
async function invite(i, role = "employee") {
  if (i === 13 && role === "employee")
    return alert("Leela uses the existing employee demo login.");
  await queue;
  if (failed) return;
  let r = await fetch("/api/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ i, role, revision }),
  });
  let value = await r.json();
  if (!r.ok) return alert(value);
  revision = value.revision;
  data.people[i][role === "manager" ? "managerAccount" : "account"] = "Invited";
  render();
  show(
    "Activate " + role + " · " + data.people[i].name,
    "<p>Private link valid once for 24 hours. Creating a new link cancels the previous one. Share directly with the new joiner.</p><label>Username · " +
      value.username +
      '<textarea readonly onclick="this.select()">' +
      esc(value.link) +
      "</textarea></label>",
  );
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

function accountList(all) {
  return table(
    ["Name", "Department", "Employee login", "Manager login"],
    all
      .filter(
        (p) =>
          !p.exit?.closed &&
          (!p.exit ||
            p.exit.last >=
              new Date(Date.now() + 19800000).toISOString().slice(0, 10)),
      )
      .map((p) => [
        face(p, p.i),
        esc(p.team),
        ...["employee", "manager"].map((role) => {
          if (role === "employee" && p.i === 13) return "employee · Demo";
          const manager = role === "manager",
            state = manager ? p.managerAccount : p.account;
          const name = (manager ? "mgr" : "") + "fc" + (1001 + p.i);
          if (state === "Activated") return tag(name + " · Active");
          return btn(
            (state === "Invited" ? "Renew " : "Create ") + role + " login",
            "issue(" + p.i + ",'" + role + "')",
          );
        }),
      ]),
  );
}
function issue(i, role) {
  const p = person(i);
  if (
    role === "manager" &&
    !confirm("Grant " + p.name + " manager access to " + p.team + "?")
  )
    return;
  invite(i, role);
}
function newTraining() {
  const now = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  trainingForm(
    staff().filter(
      (p) =>
        p.start <= now && !p.exit?.closed && (!p.exit || p.exit.last >= now),
    ),
    show,
    async (v) => {
      await queue;
      if (failed) return;
      try {
        const res = await fetch("/api/train", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...v, revision }),
        });
        const result = await res.json();
        if (!res.ok) return alert(result);
        data = result.data;
        revision = result.revision;
        day = now;
        month = now.slice(0, 7);
        modal.close();
        go(4);
      } catch {
        alert("Refresh to check the assignment before retrying.");
      }
    },
  );
}
async function restoreHosted(){
 await queue
 if(failed)return
 const result=await fetch("/api/workspace",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({reset:true,revision})})
 if(!result.ok)return alert("Refresh before resetting.")
 location.reload()
}
