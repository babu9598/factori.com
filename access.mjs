import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import seed from "./seed.json" with { type: "json" };
const derive = promisify(scrypt);
export const token = () => randomBytes(32).toString("hex");
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export async function hash(s, salt = token()) {
  return salt + ":" + (await derive(s, salt, 32)).toString("hex");
}
export async function verify(s, stored) {
  if (!stored) return false;
  const result = await hash(s, stored.split(":")[0]);
  return (
    result.length === stored.length &&
    timingSafeEqual(Buffer.from(result), Buffer.from(stored))
  );
}
export function must(ok, message = "Access denied", status = 403) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const fresh = () => structuredClone(seed.data);
export const active = (p) =>
  p?.stage === 4 && (!p.exit || p.exit.last >= today()) && !p.exit?.closed;
export const id = (i) => "FC" + (1001 + i);
export const member = (p, i) => ({
  i,
  id: id(i),
  name: p.name,
  role: p.role,
  team: p.team,
  start: p.start,
  records: p.records,
  work: p.work,
  exam: p.exam,
  modules: (p.modules || []).map(({ key, ...m }) => m),
  score: p.score,
  course: p.course,
  punches: p.punches || {},
});
const text = (v, n = 240) => {
  must(
    typeof v === "string" && v.trim() && v.length <= n,
    "Enter a valid value",
    400,
  );
  return v.trim();
};
function date(v) {
  must(
    typeof v === "string" &&
      /^20\d\d-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().startsWith(v),
    "Invalid date",
    400,
  );
  return v;
}
export function view(d, u) {
  let staff = d.people
    .map((p, i) => ({ ...p, i }))
    .filter((p) => active(p) && p.start <= today());
  const base = { role: u.role, username: u.username, today: today() };
  if (u.role === "ceo") {
    let groups = [...new Set(staff.map((p) => p.team))].map((team) => {
      const a = staff.filter((p) => p.team === team);
      return {
        team,
        count: a.length,
        cost: a.reduce((s, p) => s + Number(p.pay), 0),
        certified: a.filter((p) => p.score === 100).length,
        reviewed: a.filter((p) => p.reviews[today().slice(0, 7)]).length,
        open: a.flatMap((p) => p.work).filter((t) => !t.done).length,
        present: a.filter((p) => p.records[today()] === "Present").length,
      };
    });
    return {
      ...base,
      groups,
      pipeline: [0, 1, 2, 3].map(
        (s) => d.people.filter((p) => !p.closed && p.stage === s).length,
      ),
      pending: staff.reduce(
        (s, p) =>
          s +
          Object.values(p.records).filter((x) => x.endsWith("requested"))
            .length,
        0,
      ),
      events: d.events
        .filter((x) => x.month === today().slice(0, 7))
        .reduce((a, e) => [a[0] + 1, a[1] + e.auto], [0, 0]),
    };
  }
  if (u.role === "manager")
    return {
      ...base,
      department: u.department || "Engineering",
      managerName: u.identity ? d.people[u.i].name : null,
      team: staff
        .filter(
          (p) =>
            supervisor(p) === u.username &&
            p.team === (u.department || "Engineering") &&
            (!u.identity || p.i !== u.i),
        )
        .map((p) => ({ ...member(p, p.i), checkins: p.checkins || {} })),
    };
  must(u.role === "employee");
  let p = d.people[u.i];
  must(active(p));
  const lesson = seed.lessons[p.role];
  return {
    ...base,
    person: {
      ...member(p, u.i),
      reportingTo: supervisorName(d, p),
      proofs: p.proofs || {},
      done: p.done,
      pay: p.pay,
      reviews: p.reviews,
      inputs: Object.fromEntries(
        Object.entries(d.inputs)
          .filter(([k]) => k.slice(7) === String(u.i))
          .map(([k, v]) => [k.slice(0, 7), v]),
      ),
      last: p.exit?.last,
      notices: p.notices || [],
      lesson,
      letters: d.letters.filter(
        (l) => l.employeeId === id(u.i) && l.name === p.name,
      ),
    },
  };
}
export function apply(d, u, v) {
  const day = today(),
    now = Date.now();
  const manager = u.role === "manager",
    i = manager ? v.i : u.i;
  must(Number.isInteger(i) && ["employee", "manager"].includes(u.role));
  const p = d.people[i];
  must(
    active(p) &&
      p.start <= day &&
      (!manager ||
        ((u.username === "hr" || supervisor(p) === u.username) &&
          p.team === (u.department || "Engineering") &&
          (!u.identity || i !== u.i))),
  );
  let page = 6,
    msg = "";
  const notice = (s) => {
    p.notices = [day + " · " + s, ...(p.notices || [])].slice(0, 30);
  };
  if (v.action === "train") {
    must(manager);
    const due = date(v.due);
    must(
      due >= day && ["1", "2"].includes(v.key),
      "Check deadline and answer",
      400,
    );
    const title = text(v.title, 100),
      options = [text(v.a, 100), text(v.b, 100)];
    must(options[0] !== options[1], "Provide two different choices", 400);
    p.modules ??= [];
    p.modules.push({
      title,
      due,
      content: text(v.content, 900),
      question: text(v.question, 200),
      options,
      key: +v.key,
      assigned: day,
      by: u.username,
    });
    page = 4;
    msg = "New training · " + title + " · Due " + due;
    notice(msg);
  } else if (manager) {
    if (v.action === "assign") {
      let title = text(v.title, 120),
        due = date(v.due);
      must(due >= day, "Choose today or later", 400);
      p.work.push({ title, due, reports: [], done: false });
      page = 9;
      msg = "New task · " + title;
    } else {
      must(v.action === "decide" && typeof v.approve === "boolean");
      const key = date(v.date),
        previous = p.records[key];
      must(
        ["Leave requested", "Correction requested"].includes(previous),
        "Request already processed",
        409,
      );
      if (v.approve)
        p.records[key] =
          previous === "Leave requested" ? "Paid leave" : "Present";
      else if (p.previous?.[key]) p.records[key] = p.previous[key];
      else delete p.records[key];
      if (p.previous) delete p.previous[key];
      msg =
        key +
        " · " +
        previous.split(" ")[0] +
        (v.approve ? " approved" : " declined");
    }
    notice(msg);
  } else
    switch (v.action) {
      case "in":
      case "out": {
        p.punches ??= {};
        const punch = p.punches[day];
        if (v.action === "in") {
          must(
            !punch && !p.records[day],
            "Day already recorded. Request a correction if needed.",
            409,
          );
          p.punches[day] = { start: now };
          p.records[day] = "Present";
          msg = "Clocked in";
        } else {
          must(punch && !punch.end, "No open shift", 409);
          punch.end = now;
          msg = "Clocked out";
        }
        break;
      }
      case "leave":
      case "correct": {
        let key = date(v.date),
          old = p.records[key];
        must(
          key >= p.start &&
            (!p.exit || key <= p.exit.last) &&
            !old?.endsWith("requested") &&
            old !== "Paid leave",
          "Date unavailable",
          400,
        );
        if (v.action === "leave") {
          must(
            key >= day && !old,
            "Select an unrecorded date from today onwards",
            400,
          );
          must(
            Object.entries(p.records).filter(
              ([k, x]) =>
                k.startsWith(key.slice(0, 4)) &&
                ["Paid leave", "Leave requested"].includes(x),
            ).length < 18,
            "Demo balance used",
            400,
          );
          p.records[key] = "Leave requested";
        } else {
          must(
            key <= day && old !== "Present",
            "Choose a past missing or unpaid day",
            400,
          );
          p.previous ??= {};
          p.previous[key] = old || "";
          p.records[key] = "Correction requested";
        }
        msg = p.records[key] + " · " + key;
        break;
      }
      case "report": {
        must(
          Number.isInteger(v.task) &&
            p.work[v.task] &&
            typeof v.done === "boolean",
        );
        const w = p.work[v.task];
        w.reports.push(day + " · " + text(v.note, 400));
        w.done = v.done;
        page = 9;
        msg = "Task update · " + w.title;
        break;
      }
      case "study":
      case "assess": {
        must(Number.isInteger(v.module));
        const m = p.modules?.[v.module];
        must(m && m.score !== 100, "Assignment unavailable", 409);
        if (v.action === "study") {
          must(!m.course, "Already completed", 409);
          m.course = day;
          page = 4;
          msg = "Lesson completed · " + m.title;
        } else {
          must(
            m.course && [1, 2].includes(v.answer),
            "Complete the lesson and select an answer",
            400,
          );
          m.score = v.answer === m.key ? 100 : 0;
          m.exam = day;
          m.attempts = (m.attempts || 0) + 1;
          page = 5;
          msg = m.title + " · " + m.score + "%";
          notice(msg);
        }
        break;
      }
      case "learn":
        must(!p.course, "Lesson already completed", 409);
        p.course = day;
        p.done = [...new Set([...p.done, 3])];
        page = 4;
        msg = "Lesson completed";
        break;
      case "quiz": {
        must(
          p.score !== 100 &&
            p.course &&
            Array.isArray(v.answers) &&
            v.answers.length === 2 &&
            v.answers.every((a) => [1, 2].includes(a)),
          "Finish the lesson and answer both questions",
          400,
        );
        let k = p.role === "Angular Developer" ? 2 : 1;
        p.score =
          50 * (Number(v.answers[0] === k) + Number(v.answers[1] === 3 - k));
        p.exam = day;
        page = 5;
        msg = "Assessment · " + p.score + "%";
        notice(msg);
        break;
      }
      default:
        must(false);
    }
  d.log.unshift(p.name + " · " + msg);
  d.events.unshift({
    month: day.slice(0, 7),
    page,
    msg: d.log[0],
    auto: manager || page === 5 ? 1 : 0,
  });
}

export const supervisor = (p) =>
  p.lead ?? (p.team === "Engineering" ? "manager" : "hr");
export function supervisorName(d, p) {
  const key = supervisor(p);
  if (key === "manager") return "Engineering manager";
  if (key === "hr") return "HR Admin";
  const lead = d.people[Number(key.slice(5)) - 1001];
  return active(lead) &&
    lead.team === p.team &&
    lead.managerAccount === "Activated"
    ? lead.name
    : "Reassignment needed";
}
export const proofTypes = ["Identity", "Address"];
export const proofText = (i, kind) =>
  [
    "HRMS DEMO ONLY",
    id(i),
    kind + " sample",
    "Fictional record · not an identity document",
  ].join("\n");
function updateCheck(p, index, yes) {
  p.done = p.done.filter((n) => n !== index);
  if (yes) p.done.push(index);
}
export function workflow(d, users, u, v) {
  const i = u.role === "employee" ? u.i : v.i,
    p = d.people[i],
    date = today();
  must(Number.isInteger(i) && active(p));
  let page = 1,
    msg;
  const notify = (message) => {
    p.notices = [date + " · " + message, ...(p.notices || [])].slice(0, 30);
  };
  switch (v.action) {
    case "lead": {
      must(u.role === "hr");
      const key = text(v.lead, 32);
      if (key !== "hr" && key !== "manager") {
        must(/^mgrfc\d+$/.test(key));
        let a = users[key],
          lead = d.people[a?.i];
        must(
          a?.role === "manager" &&
            a.password &&
            active(lead) &&
            lead.start <= date &&
            lead.team === p.team &&
            a.department === p.team,
          "Choose an active manager in this department",
          400,
        );
        let current = a.i,
          seen = new Set([i]);
        while (Number.isInteger(current)) {
          must(
            !seen.has(current),
            "Cannot create a circular reporting line",
            400,
          );
          seen.add(current);
          current = users[supervisor(d.people[current])]?.i;
        }
      } else if (key === "manager") must(p.team === "Engineering");
      const before = supervisorName(d, p);
      p.lead = key;
      page = 14;
      msg = "Reporting manager · " + before + " → " + supervisorName(d, p);
      notify(msg);
      break;
    }
    case "induction": {
      must(u.role === "employee" && !p.done.includes(2));
      updateCheck(p, 2, true);
      msg = "Induction acknowledged";
      break;
    }
    case "proof": {
      must(u.role === "employee" && proofTypes.includes(v.kind));
      must(
        v.content === proofText(i, v.kind),
        "Only the generated sample for this employee is accepted",
        400,
      );
      p.proofs ??= {};
      const old = p.proofs[v.kind];
      must(!old || old.state === "Returned", "Already submitted", 409);
      p.proofs[v.kind] = {
        state: "Pending",
        submitted: date,
        content: v.content,
        attempt: (old?.attempt || 0) + 1,
      };
      updateCheck(p, 0, false);
      p.doc = "";
      msg = v.kind + " sample submitted";
      break;
    }
    case "reviewProof": {
      must(
        u.role === "hr" &&
          proofTypes.includes(v.kind) &&
          typeof v.approve === "boolean",
      );
      const proof = p.proofs?.[v.kind];
      must(
        proof?.state === "Pending" && proof.content === proofText(i, v.kind),
        "No pending sample",
        409,
      );
      Object.assign(proof, {
        state: v.approve ? "Verified" : "Returned",
        date,
        reviewer: u.username,
        reason: v.approve ? "" : text(v.reason, 160),
      });
      const complete = proofTypes.every(
        (k) => p.proofs[k]?.state === "Verified",
      );
      updateCheck(p, 0, complete);
      p.doc = complete ? "DEMO-" + id(i) : "";
      msg = v.kind + " sample · " + proof.state;
      notify(msg + (proof.reason ? " · " + proof.reason : ""));
      break;
    }
    case "feedback": {
      must(
        u.role === "manager" &&
          supervisor(p) === u.username &&
          p.team === (u.department || "Engineering") &&
          (!u.identity || u.i !== i),
      );
      const n = v.day;
      must(
        [30, 60, 90].includes(n) &&
          Date.parse(date) >= Date.parse(p.start) + (n - 1) * 86400000,
        "Check-in is not due",
        400,
      );
      p.checkins ??= {};
      must(!p.checkins[n], "Already submitted", 409);
      must([1, 2, 3, 4, 5].includes(v.rating), "Choose a rating", 400);
      p.checkins[n] = {
        date,
        rating: v.rating,
        feedback: text(v.feedback, 400),
        by: u.username,
      };
      if (n === 30) updateCheck(p, 4, true);
      page = 8;
      msg = "Day " + n + " check-in submitted by " + u.username;
      break;
    }
    default:
      must(false);
  }
  d.log.unshift(p.name + " · " + msg);
  d.events.unshift({ month: date.slice(0, 7), page, msg: d.log[0], auto: 1 });
}
