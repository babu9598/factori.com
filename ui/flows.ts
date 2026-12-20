import { State, last, Row, field, select, shift, today, action } from "./state";
import { row } from "./records";
export const kinds = ["Identity", "Address"];
export function download(name: string, text: string, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function calendar(p: Row) {
  const start = Date.parse(p.date + ":00+05:30");
  const stamp = (ms: number) =>
    new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  download(
    "interview.ics",
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//People demo//HRMS//EN",
      "BEGIN:VEVENT",
      "UID:" + start + "-interview@hrms.invalid",
      "DTSTAMP:" + stamp(Date.now()),
      "DTSTART:" + stamp(start),
      "DTEND:" + stamp(start + 1800000),
      "SUMMARY:Demo interview - " + p.role.replace(/[\r\n,;\\]/g, " "),
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    "text/calendar",
  );
}
export function leadName(s: State, p: Row) {
  let id = p.lead ?? (p.team === "Engineering" ? "manager" : "hr");
  if (id === "manager") return "Engineering manager";
  if (id === "hr") return "HR Admin";
  return (
    s.active.find(
      (a) =>
        "mgr" + a.id.toLowerCase() === id && a.managerAccount === "Activated",
    )?.name || "Reassignment needed"
  );
}
export function assignManager(s: State, p: Row) {
  const choices: Record<string, string> = { "HR Admin": "hr" };
  if (p.team === "Engineering") choices["Engineering manager"] = "manager";
  for (const a of s.active)
    if (a.i !== p.i && a.team === p.team && a.managerAccount === "Activated")
      choices[a.name + " · " + a.id] = "mgr" + a.id.toLowerCase();
  const current = p.lead ?? (p.team === "Engineering" ? "manager" : "hr");
  s.ask(
    current === "hr" ? "Assign manager" : "Change reporting manager",
    [
      select(
        "lead",
        "Reporting manager",
        Object.keys(choices),
        Object.keys(choices).find((x) => choices[x] === current) || "",
      ),
    ],
    "Save assignment",
    (v) => s.workflow({ action: "lead", i: p.i, lead: choices[v.lead] }),
    p.name +
      " · " +
      p.team +
      "\nOnly active manager accounts in this department are listed. HR Admin holds unassigned records.",
  );
}
export function kyc(s: State) {
  return s.staff
    .filter((p) => !p.exit?.closed && (!p.exit || p.exit.last >= today()))
    .flatMap((p) =>
      kinds.map((kind) => {
        const proof = p.proofs?.[kind];
        const pending = proof?.state === "Pending";
        const body = [
          p.name,
          proof?.content,
          proof?.submitted
            ? "Submitted " + proof.submitted + " · Attempt " + proof.attempt
            : "",
          proof?.reviewer
            ? "Reviewed by " + proof.reviewer + " · " + proof.date
            : "",
          proof?.reason,
        ]
          .filter(Boolean)
          .join("\n");
        return row(
          [
            p.name,
            kind,
            proof?.state ||
              (p.done.includes(0) ? "Legacy checklist" : "Awaiting upload"),
            proof?.submitted,
          ],
          ...(proof
            ? [
                action(pending ? "Review proof" : "View proof", () =>
                  s.ask(
                    kind + " · Sample review",
                    [],
                    pending ? "Verify sample" : "",
                    () =>
                      s.workflow({
                        action: "reviewProof",
                        kind,
                        i: p.i,
                        approve: true,
                      }),
                    body,
                    pending
                      ? {
                          extra: action("Return", () =>
                            s.ask(
                              "Return for correction",
                              [
                                field("reason", "Reason", "textarea", "", {
                                  limit: 160,
                                }),
                              ],
                              "Request resubmission",
                              (v) =>
                                s.workflow({
                                  action: "reviewProof",
                                  kind,
                                  i: p.i,
                                  approve: false,
                                  reason: v.reason,
                                }),
                            ),
                          ),
                        }
                      : {},
                  ),
                ),
              ]
            : []),
        );
      }),
    );
}
export function milestones(s: State, people: Row[]) {
  return people
    .flatMap((p) =>
      [30, 60, 90].map((day) => {
        const due = shift(p.start, day - 1),
          r = p.checkins?.[day];
        const status = r
          ? "Submitted"
          : due > today()
            ? "Upcoming"
            : due === today()
              ? "Due today"
              : "Overdue";
        return row(
          [p.name, "Day " + day, due, status, r ? r.rating + " / 5" : "—"],
          ...(r
            ? [
                action("Feedback", () =>
                  s.ask(
                    p.name,
                    [],
                    "",
                    undefined,
                    "Day " +
                      day +
                      " · " +
                      r.by +
                      " · " +
                      r.date +
                      "\n" +
                      r.feedback,
                  ),
                ),
              ]
            : due <= today() && s.role === "manager"
              ? [
                  action("Give feedback", () =>
                    s.ask(
                      "Day " + day + " · " + p.name,
                      [
                        select(
                          "rating",
                          "Rating out of 5",
                          ["1", "2", "3", "4", "5"],
                          "",
                        ),
                        field(
                          "feedback",
                          "Progress and next steps",
                          "textarea",
                          "",
                          { limit: 400 },
                        ),
                      ],
                      "Submit feedback",
                      (v) =>
                        s.workflow({
                          action: "feedback",
                          i: p.i,
                          day,
                          rating: +v.rating,
                          feedback: v.feedback,
                        }),
                    ),
                  ),
                ]
              : []),
        );
      }),
    )
    .sort((a, b) => a.cells[2].localeCompare(b.cells[2]));
}
export function pack(p: Row) {
  const body = (x: string) =>
    "Dear " + p.name + ",\n\n" + x + "\n\nPeople Operations · Independent demo";
  return [
    [
      "Offer",
      "We are pleased to offer you the position of " +
        p.role +
        " in Bengaluru from " +
        p.start +
        ". Annual CTC · ₹" +
        Number(p.pay).toLocaleString("en-IN") +
        ".",
    ],
    [
      "Appointment",
      "Your appointment as " +
        p.role +
        " in " +
        p.team +
        " begins on " +
        p.start +
        ". Please complete induction and role training.",
    ],
    [
      "NDA",
      "Sample confidentiality undertaking. Use internal records only for assigned duties, restrict access to authorised colleagues and report accidental disclosure to HR. This demo is not a signed agreement.",
    ],
  ].map(([title, t]) => ({
    title,
    body: body(t),
    name: p.name,
    employeeId: p.id,
    month: today().slice(0, 7),
  }));
}
export function issues(p: Row, m: string) {
  const end = [p.exit?.last || "9999", today(), last(m)].sort()[0];
  const flags: string[][] = [];
  for (
    let d = p.start > m + "-01" ? p.start : m + "-01";
    d <= end;
    d = shift(d, 1)
  ) {
    const punch = p.punches?.[d],
      v = p.records[d];
    const flag = !v
      ? "Missing attendance"
      : v.endsWith("requested")
        ? "Pending request"
        : punch && v !== "Present"
          ? "Punch conflicts with leave"
          : punch && !punch.end && d < today()
            ? "Missing punch out"
            : punch?.end && punch.end - punch.start > 12 * 3600000
              ? "Shift over 12 hours"
              : "";
    if (flag) flags.push([p.name, d, flag]);
  }
  return flags;
}
export function previewImport(s: State, content: string) {
  const lines = content
    .trim()
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  if (
    lines.shift()?.trim() !== "employeeId,date,in,out" ||
    !lines.length ||
    lines.length > 250
  )
    throw Error("Use employeeId,date,in,out and 1–250 rows.");
  const rows: Row[] = [],
    seen = new Set<string>(),
    errors: string[] = [];
  for (const [i, l] of lines.entries()) {
    const [id, d, a, b, ...extra] = l.split(",").map((x) => x.trim());
    const p = s.staff.find((e) => e.id === id),
      key = id + "/" + d;
    const valid = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
    if (
      !p ||
      extra.length ||
      !/^20\d\d-\d\d-\d\d$/.test(d) ||
      !Number.isFinite(Date.parse(d)) ||
      shift(d, 0) !== d ||
      !d.startsWith(s.month()) ||
      d > today() ||
      d < p.start ||
      p.exit?.closed ||
      d > p.exit?.last ||
      !valid(a) ||
      !valid(b) ||
      a >= b ||
      seen.has(key) ||
      p.records[d] ||
      p.punches?.[d]
    ) {
      errors.push(
        "Line " +
          (i + 2) +
          " · Invalid, duplicate, outside selected period or already recorded.",
      );
      continue;
    }
    seen.add(key);
    const at = (x: string) => Date.parse(d + "T" + x + ":00+05:30");
    if (at(b) > Date.now()) {
      errors.push("Line " + (i + 2) + " · Future punch");
      continue;
    }
    rows.push({ i: p.i, d, start: at(a), end: at(b) });
  }
  if (errors.length) throw Error(errors.slice(0, 8).join("\n"));
  s.ask(
    "Review attendance import",
    [],
    "Import records",
    () =>
      s.save(
        "Imported " + rows.length + " attendance records",
        (data) => {
          for (const r of rows) {
            let p = data.people[r.i];
            p.punches ??= {};
            p.punches[r.d] = { start: r.start, end: r.end };
            p.records[r.d] = "Present";
          }
        },
        rows.length,
      ),
    rows.length + " records · India time\n" + lines.slice(0, 10).join("\n"),
  );
}
