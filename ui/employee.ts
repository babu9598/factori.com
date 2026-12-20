import { Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { timer, map } from "rxjs";
import {
  State,
  Row,
  field,
  select,
  shift,
  last,
  payroll,
  money,
  dateLabel,
} from "./state";
import { kinds, download } from "./flows";
import { Stats, courses } from "./shared";
@Component({ imports: [Stats], templateUrl: "./employee.html" })
export class Employee {
  s = inject(State);
  money = money;
  dateLabel = dateLabel;
  time = (v: number) =>
    new Date(v).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" });
  clock = toSignal(timer(0, 1000).pipe(map(() => this.time(Date.now()))));
  get p(): Row {
    return this.s.me().person;
  }
  kinds = kinds;
  induction() {
    this.s.ask(
      "Employee induction",
      [],
      "Acknowledge induction",
      () => this.s.workflow({ action: "induction" }),
      "Read your appointment and confidentiality documents in Profile & letters. Use only fictional records, contact your reporting manager for work assignments and log daily attendance. This acknowledgement is for the demo only.",
    );
  }
  sample(kind: string) {
    return [
      "HRMS DEMO ONLY",
      this.p.id,
      kind + " sample",
      "Fictional record · not an identity document",
    ].join("\n");
  }
  getSample(kind: string) {
    download(this.p.id + "-" + kind + ".txt", this.sample(kind));
  }
  async upload(input: HTMLInputElement, kind: string) {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    if (f.size > 200 || (await f.text()) !== this.sample(kind))
      return this.s.error.set(
        "Use only the matching sample file. No document was sent.",
      );
    this.s.ask(
      "Submit " + kind.toLowerCase() + " sample",
      [],
      "Submit for review",
      () =>
        this.s.workflow({ action: "proof", kind, content: this.sample(kind) }),
      this.sample(kind),
    );
  }
  get today() {
    return this.s.me().today;
  }
  get days() {
    return Object.keys(this.p.records).sort().reverse();
  }
  get month() {
    return this.s.month();
  }
  get monthly() {
    return this.days.filter((k) => k.startsWith(this.month));
  }
  get courses() {
    return courses(this.p);
  }
  get reviews() {
    return Object.keys(this.p.reviews).sort().reverse();
  }
  get complete() {
    return this.p.work.filter((w: Row) => w.done).length;
  }
  get leave() {
    return (
      18 -
      this.days.filter(
        (k) =>
          k.startsWith(this.today.slice(0, 4)) &&
          ["Paid leave", "Leave requested"].includes(this.p.records[k]),
      ).length
    );
  }
  get week() {
    return Array.from({ length: 7 }, (_, i) => shift(this.today, i - 6));
  }
  get calendar() {
    const start = this.month + "-01";
    return [
      ...Array(new Date(start).getUTCDay()).fill(""),
      ...Array.from({ length: +last(this.month).slice(-2) }, (_, i) =>
        shift(start, i),
      ),
    ];
  }
  status(k: string) {
    let v = this.p.records[k];
    return !v
      ? ""
      : v === "Present"
        ? "present"
        : v === "Paid leave"
          ? "away"
          : v === "Unpaid leave"
            ? "absent"
            : "waiting";
  }
  hours(k: string) {
    const x = this.p.punches[k];
    if (!x?.end) return "";
    const n = Math.floor((x.end - x.start) / 60000);
    return Math.floor(n / 60) + "h " + (n % 60) + "m";
  }
  request(correct = false) {
    this.s.ask(
      correct ? "Request correction" : "Request leave",
      [
        field(
          "date",
          "Date",
          "date",
          this.today,
          correct
            ? { min: this.p.start, max: this.today }
            : { min: this.today },
        ),
      ],
      "Submit",
      (v) =>
        this.s.act({ action: correct ? "correct" : "leave", date: v.date }),
    );
  }
  report(task: number) {
    const w = this.p.work[task];
    this.s.ask(
      w.title,
      [
        field("note", "Daily report", "textarea", "", { limit: 400 }),
        select(
          "status",
          "Status",
          ["In progress", "Complete"],
          w.done ? "Complete" : "In progress",
        ),
      ],
      "Save report",
      (v) =>
        this.s.act({
          action: "report",
          task,
          note: v.note,
          done: v.status === "Complete",
        }),
      w.reports.join("\n"),
    );
  }
  quiz(m: Row) {
    const j = m.j,
      questions: string[][] =
        j < 0 ? this.p.lesson.slice(2) : [[m.question, ...m.options]];
    const fields = questions.map(([q, ...opts], i) =>
      select(j < 0 ? "q" + i : "answer", q, opts, ""),
    );
    this.s.ask(m.title, fields, "Submit", (v) => {
      let answers = questions.map(
        (a, i) => a.slice(1).indexOf(v[fields[i].name]) + 1,
      );
      this.s.act(
        j < 0
          ? { action: "quiz", answers }
          : { action: "assess", module: j, answer: answers[0] },
        () => {
          let score = (j < 0 ? this.p : this.p.modules[j]).score;
          this.s.ask(
            "Score · " + score + "%",
            [],
            "",
            undefined,
            score === 100
              ? "Certificate ready."
              : "Review the lesson and retry.",
          );
        },
      );
    });
  }
  get pay() {
    return payroll(this.p, this.month, this.p.inputs[this.month]);
  }
  get lines() {
    let r = this.pay;
    return [
      ["Paid days", r.days],
      ["Prorated CTC", money(r.base)],
      ["Incentives", money(r.bonus)],
      ["Deductions", money(r.deduct)],
      ["Estimated total", money(r.total)],
    ];
  }
  get note() {
    return (
      this.pay.missing +
      this.pay.pending +
      " missing or pending days assumed paid. Excludes statutory adjustments."
    );
  }
  slip() {
    this.s.paper(
      "Illustrative payslip",
      [
        this.p.name + " · " + this.p.id + " · " + this.month,
        "",
        ...this.lines.map((x) => x.join("    ")),
        "",
        this.note,
      ].join("\n"),
    );
  }
}
