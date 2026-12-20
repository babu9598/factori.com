async function logoutHR() {
  await queue;
  await fetch("/api/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  location.replace("/");
}
async function invite(i) {
  if (i === 13) return alert("Leela uses the existing employee demo login.");
  await queue;
  if (failed) return;
  let r = await fetch("/api/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ i, revision }),
  });
  let value = await r.json();
  if (!r.ok) return alert(value);
  revision = value.revision;
  show(
    "Activate " + data.people[i].name,
    "<p>Private link valid once for 24 hours. Creating a new link cancels the previous one. Share directly with the new joiner.</p><label>FC" +
      (1001 + i) +
      '<textarea readonly onclick="this.select()">' +
      esc(value.link) +
      "</textarea></label>",
  );
}
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
