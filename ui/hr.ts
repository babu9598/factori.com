import { Component, inject, signal } from "@angular/core";
import {
  State,
  Row,
  action,
  field,
  select,
  num,
  staffId,
  money,
  payroll,
  today,
  last,
  shift,
  dateLabel,
} from "./state";
import {
  kyc,
  leadName,
  assignManager,
  pack,
  milestones,
  calendar,
  previewImport,
  issues,
} from "./flows";
import { Grid, Stats, Pipeline, row, stages, results, tasks } from "./shared";
const skills: Record<string, string[]> = {
  "Full Stack Developer": ["React", "Node.js", "SQL", "Git"],
  "Angular Developer": ["Angular", "TypeScript", "RxJS", "Git"],
  "HR Executive": ["Recruitment", "Excel", "Payroll", "Onboarding"],
};
const checks = [
  "Verify joining documents",
  "Provision company accounts",
  "Complete induction",
  "Finish role training (employee)",
  "Hold day 30 review",
];
const areas = ["PF", "ESI", "Professional tax", "Statutory registers"];
const letters = [
  "Appointment",
  "Confirmation",
  "Promotion",
  "Increment",
  "Warning",
  "Experience",
  "Relieving",
  "Appraisal",
];
@Component({ imports: [Grid, Stats, Pipeline], templateUrl: "./hr.html" })
export class HR {
  s = inject(State);
  team = signal("All teams");
  inbox = signal(0);
  stage = signal(-1);
  stages = stages;
  money = money;
  dateLabel = dateLabel;
  today = today;
  get reporting() {
    return this.s.staff
      .filter((p) => !p.exit?.closed && (!p.exit || p.exit.last >= today()))
      .map((p) =>
        row(
          [p.name, p.id, p.team, leadName(this.s, p)],
          action("Assign manager", () => assignManager(this.s, p)),
        ),
      );
  }
  get proofs() {
    return kyc(this.s);
  }
  get setupDue() {
    return this.s.staff.filter(
      (p) =>
        !p.exit?.closed &&
        (!p.exit || p.exit.last >= today()) &&
        (!p.done.includes(1) || p.lead === "hr"),
    ).length;
  }
  get pendingProofs() {
    return this.proofs.filter((r) => r.cells[2] === "Pending").length;
  }
  get milestones() {
    return milestones(this.s, this.s.active);
  }
  get exceptions() {
    return this.paid.flatMap((p) =>
      issues(p, this.m).map((c) =>
        row(
          c,
          action("Open day", () => {
            this.s.day.set(c[1]);
            this.s.go(6);
          }),
        ),
      ),
    );
  }
  async punches(input: HTMLInputElement) {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    try {
      if (f.size > 30000) throw Error("Maximum file size 30 KB.");
      previewImport(this.s, await f.text());
    } catch (e) {
      this.s.ask("Import stopped", [], "", undefined, (e as Error).message);
    }
  }
  get m() {
    return this.s.month();
  }
  get day() {
    return this.s.day();
  }
  get d() {
    return this.s.data;
  }
  get active() {
    return this.s.active.filter(
      (p) => this.team() === "All teams" || p.team === this.team(),
    );
  }
  get candidates(): Row[] {
    return this.d.people
      .map((p: Row, i: number) => ({ ...p, i }))
      .filter((p: Row) => p.cv);
  }
  get pipeline() {
    const list = this.candidates.filter(
      (p) =>
        (this.team() === "All teams" ||
          (p.role === "HR Executive" ? "People" : "Engineering") ===
            this.team()) &&
        !p.closed &&
        (p.stage !== 4 || p.start?.startsWith(today().slice(0, 7))),
    );
    return stages.map((_, i) => list.filter((p) => p.stage === i).length);
  }
  get requests() {
    return this.pending(this.active, today().slice(0, 7));
  }
  pending(team: Row[], month: string) {
    return team
      .flatMap((p) =>
        Object.keys(p.records)
          .filter(
            (k) => k.startsWith(month) && p.records[k].endsWith("requested"),
          )
          .map((k) => ({ p, k })),
      )
      .sort((a, b) => a.k.localeCompare(b.k));
  }
  get joins() {
    return this.active.filter((p) => p.done.length < 5);
  }
  get open() {
    return tasks(this.s, this.active)
      .filter((r) => r.cells[3] !== "Complete")
      .sort((a, b) => a.cells[2].localeCompare(b.cells[2]));
  }
  get stats() {
    let a = this.active;
    return [
      [
        "Employees",
        a.length,
        a.filter((p) => p.records[today()] === "Present").length +
          " present today",
      ],
      ["Onboarding", this.joins.length, "Incomplete checklists"],
      [
        "Certified",
        a.filter((p) => p.score === 100).length + " / " + a.length,
        "Role assessments",
      ],
      [
        "Open tasks",
        this.open.length,
        this.open.filter((x) => x.cells[3] === "Overdue").length + " overdue",
      ],
    ];
  }
  metric(i: number) {
    if (i === 0) return document.getElementById("directory")?.focus();
    if (i === 2) return this.s.go(5);
    this.inbox.set(i === 1 ? 1 : 2);
  }
  get incomplete() {
    return this.active.filter((p) => !p.course).length;
  }
  get due() {
    return this.active.filter((p) => !p.reviews[today().slice(0, 7)]).length;
  }
  get directory() {
    return this.active.map((p) =>
      row(
        [
          p.name,
          p.id,
          p.role,
          p.team,
          p.records[today()] || "Unrecorded",
          p.score === 100 ? "Certified" : "In progress",
          p.work.filter((w: Row) => !w.done).length,
        ],
        action("View file", () => this.profile(p)),
      ),
    );
  }
  profile(p: Row) {
    this.s.paper(
      "Employee record",
      [
        p.name + " · " + p.id,
        p.role + " · " + p.team,
        "Joined " + p.start,
        p.doc || "Document pending",
        p.done.includes(0) ? "Verification confirmed" : "Unverified",
        p.account,
        "Interview notes · " + (p.feedback || "No notes"),
        "Reporting manager · " + leadName(this.s, p),
        "Training · " + (p.course || "Pending"),
        "Score · " + (p.score ?? "Pending"),
      ].join("\n"),
    );
  }
  get hiring() {
    return this.candidates
      .filter((p) => this.stage() < 0 || p.stage === this.stage())
      .map((p) =>
        row(
          [
            p.name,
            p.role,
            p.closed
              ? "Closed"
              : p.stage === 4
                ? "Hired"
                : p.decision ||
                  (p.stage === 2 && p.confirmed
                    ? "Interview confirmed"
                    : stages[p.stage]),
            Math.round((100 * this.match(p).length) / skills[p.role].length) +
              "% · " +
              this.match(p).length +
              " / " +
              skills[p.role].length,
            p.date?.replace("T", " ") || "—",
          ],
          ...(p.closed
            ? []
            : p.stage === 4
              ? [action("File", () => this.profile({ ...p, id: staffId(p.i) }))]
              : [
                  action(
                    ["Screen", "Schedule", "Evaluate", "Offer"][p.stage],
                    () => this.process(p),
                  ),
                  action("Message", () => this.draft(p)),
                  ...(p.stage === 2
                    ? [
                        action("Calendar", () => calendar(p)),
                        action("Reschedule", () =>
                          this.s.ask(
                            "Reschedule interview",
                            [
                              field(
                                "date",
                                "Interview time (IST)",
                                "datetime-local",
                                p.date,
                              ),
                            ],
                            "Change time",
                            (v) =>
                              this.s.save(
                                "Rescheduled · " + p.name,
                                (d) => (d.people[p.i].date = v.date),
                              ),
                            "A new time requires fresh confirmation from the applicant.",
                          ),
                        ),
                      ]
                    : []),
                  ...(!p.decision
                    ? [
                        action("Close", () =>
                          this.s.ask(
                            "Close application",
                            [],
                            "Confirm closure",
                            () =>
                              this.s.save(
                                "Application closed · " + p.name,
                                (d) => (d.people[p.i].closed = true),
                              ),
                            p.name + " · This ends the candidate workflow.",
                          ),
                        ),
                      ]
                    : []),
                ]),
        ),
      );
  }
  match(p: Row) {
    return skills[p.role].filter((x) =>
      p.cv.toLowerCase().includes(x.toLowerCase()),
    );
  }
  add() {
    this.s.ask(
      "Add candidate",
      [
        field("name", "Full name", "text", "", { limit: 60 }),
        select("role", "Role", Object.keys(skills)),
        field("cv", "Sample résumé text", "textarea"),
      ],
      "Check skills",
      (v) => {
        const i = this.d.people.length,
          p = { ...v, name: v.name.trim(), stage: 0, done: [] };
        this.s.save(
          "Added " + p.name,
          (d) => d.people.push(p),
          1,
          () => {
            this.stage.set(-1);
            this.s.tab.set(1);
            this.process({ ...p, i });
          },
        );
      },
    );
  }
  draft(p: Row) {
    this.s.paper(
      "Candidate message",
      "Hi " +
        p.name +
        ",\n\n" +
        [
          "Thank you for applying. Your application is under review.",
          "Please share your availability for an interview.",
          "Your interview is scheduled for " +
            p.date?.replace("T", " ") +
            " IST. Please confirm your availability.",
          "Please review your draft offer and confirm your joining date.",
        ][p.stage] +
        "\n\nRole · " +
        p.role +
        "\nPeople Operations",
    );
  }
  process(p: Row) {
    const n = p.stage;
    const next = (v: Row = {}) =>
      this.s.save(
        stages[n + 1] + " · " + p.name,
        (d) => {
          let a = d.people[p.i];
          Object.assign(a, v, { stage: n + 1 });
          if (n === 3)
            Object.assign(a, {
              team: p.role === "HR Executive" ? "People" : "Engineering",
              course: false,
              records: {},
              reviews: {},
              work: [],
              doc: "",
              account: "Awaiting activation",
              lead: "hr",
            });
          if (n === 3) d.letters.unshift(...pack({ ...a, id: staffId(p.i) }));
        },
        n === 3 ? 5 : 1,
        () => {
          this.stage.set(-1);
          if (n === 3) {
            this.s.tab.set(2);
            this.checklist(this.s.staff.find((a) => a.i === p.i)!);
          }
        },
      );
    if (n === 0)
      return this.s.ask(
        p.name,
        [],
        "Confirm screening",
        () => next(),
        p.role +
          " · Keyword check only\n\n" +
          p.cv +
          "\n\n" +
          skills[p.role]
            .map(
              (x) =>
                x +
                " · " +
                (this.match(p).includes(x) ? "Found" : "Needs review"),
            )
            .join("\n"),
      );
    if (n === 1)
      return this.s.ask(
        "Schedule · " + p.name,
        [
          field(
            "date",
            "Interview time (IST)",
            "datetime-local",
            p.date ||
              new Date(Math.ceil(Date.now() / 1800000) * 1800000 + 21600000)
                .toISOString()
                .slice(0, 16),
          ),
        ],
        "Schedule interview",
        next,
        "30 minutes · IST. Save a calendar file after scheduling. No email is sent.",
      );
    if (n === 2 && p.application && !p.confirmed)
      return this.s.ask(
        "Awaiting confirmation",
        [],
        "",
        undefined,
        "Ask the applicant to confirm the interview on their private application page.",
      );
    if (n === 2)
      return this.s.ask(
        "Evaluate · " + p.name,
        [
          field("feedback", "Interview feedback"),
          num("pay", "Annual CTC (₹)", +p.pay || 600000, 1),
          field(
            "start",
            "Joining date",
            "date",
            p.start >= p.date.slice(0, 10) ? p.start : p.date.slice(0, 10),
            { min: p.date.slice(0, 10) },
          ),
        ],
        "Generate draft offer",
        next,
        p.date.replace("T", " ") + " IST",
      );
    const offer =
      "Dear " +
      p.name +
      ",\n\nWe are pleased to offer you the position of " +
      p.role +
      " in Bengaluru.\n\nStart date · " +
      p.start +
      "\nAnnual CTC · " +
      money(p.pay) +
      "\n\nPlease confirm your acceptance and joining date.\n\nPeople Operations";
    if (p.application && !p.released)
      return this.s.ask(
        "Draft offer",
        [],
        "Release offer",
        () =>
          this.s.save(
            "Offer released · " + p.name,
            (d) => (d.people[p.i].released = true),
          ),
        offer,
        {
          extra: action("Print / PDF", () =>
            this.s.paper("Offer of employment", offer),
          ),
        },
      );
    if (p.application && !p.decision)
      return this.s.ask(
        "Awaiting candidate",
        [],
        "",
        undefined,
        "The offer is available on the private application page.",
      );
    this.s.ask(
      "Draft offer",
      [],
      p.application ? "Start onboarding" : "Simulate acceptance",
      () => next(),
      offer,
      {
        extra: action("Print / PDF", () =>
          this.s.paper("Offer of employment", offer),
        ),
      },
    );
  }
  get joining() {
    return this.s.staff.map((p) =>
      row(
        [
          p.name,
          p.start,
          shift(p.start, 29),
          p.done.length === 5
            ? "Complete"
            : [0, 1, 2, 3].every((j) => p.done.includes(j))
              ? "Day 30 pending"
              : p.done.length + " / 5",
          p.account,
        ],
        action("Checklist", () => this.checklist(p)),
        action("Assign manager", () => assignManager(this.s, p)),
        action("Documents", () => this.s.go(10)),
      ),
    );
  }
  checklist(p: Row) {
    const tasks = checks
      .map((l, j) => (p.done.includes(j) ? "✓ " : "○ ") + l)
      .join("\n");
    this.s.ask(
      p.name,
      [],
      "",
      undefined,
      [
        p.role + " · " + p.id,
        "Starts " + p.start + " · Day 30 " + shift(p.start, 29),
        "Manager · " + leadName(this.s, p),
        tasks,
        "KYC and induction are completed through the employee portal. Manager feedback closes day 30.",
      ].join("\n\n"),
      p.account === "Activated"
        ? { extra: action("Assign manager", () => assignManager(this.s, p)) }
        : {
            extra: action("Create activation link", () =>
              this.invite(p, "employee"),
            ),
          },
    );
  }
  get accounts() {
    return this.s.staff
      .filter((p) => !p.exit?.closed && (!p.exit || p.exit.last >= today()))
      .map((p) => {
        let labels: string[] = [],
          buttons = [];
        for (const role of ["employee", "manager"]) {
          if (role === "employee" && p.i === 13) {
            labels.push("employee · Demo");
            continue;
          }
          let status = role === "manager" ? p.managerAccount : p.account;
          const name = (role === "manager" ? "mgr" : "") + p.id.toLowerCase();
          labels.push(
            status === "Activated"
              ? name + " · Active"
              : status === "Invited"
                ? "Invited"
                : "Not created",
          );
          if (status !== "Activated")
            buttons.push(
              action(
                (status === "Invited" ? "Renew " : "Create ") + role + " login",
                () => this.invite(p, role),
              ),
            );
        }
        return row([p.name, p.team, ...labels], ...buttons);
      });
  }
  invite(p: Row, role: string) {
    if (role === "employee" && p.i === 13)
      return this.s.ask(
        "Existing login",
        [],
        "",
        undefined,
        "Leela uses the employee demo login.",
      );
    if (
      role === "manager" &&
      !confirm("Grant " + p.name + " manager access to " + p.team + "?")
    )
      return;
    this.s.run(async () => {
      const result = await this.s.api("invite", {
        role,
        i: p.i,
        revision: this.s.workspace().revision,
      });
      const data = structuredClone(this.d);
      data.people[p.i][role === "manager" ? "managerAccount" : "account"] =
        "Invited";
      this.s.workspace.set({ data, revision: result.revision });
      this.s.ask(
        "Activate " + role + " · " + p.name,
        [],
        "",
        undefined,
        "Username · " +
          result.username +
          "\nOpen in a private window and create a new password (12+ characters). This single-use link expires in 24 hours. A new link replaces the previous one.",
        { link: result.link },
      );
    });
  }
  get results() {
    return results(this.s, this.s.active);
  }
  get tasks() {
    return tasks(this.s, this.s.staff);
  }
  get requestsTable() {
    return this.pending(this.s.staff, this.m).map(({ p, k }) =>
      row(
        [p.name, k, p.records[k]],
        ...[true, false].map((yes) =>
          action(yes ? "Approve" : "Decline", () => this.decide(p, k, yes)),
        ),
      ),
    );
  }
  review(p: Row, k: string) {
    this.s.ask(
      p.name,
      [],
      "Approve",
      () => this.decide(p, k, true),
      p.records[k] + " · " + k,
      { extra: action("Decline", () => this.decide(p, k, false)) },
    );
  }
  decide(p: Row, k: string, yes: boolean) {
    const msg = k + (yes ? " request approved" : " request declined");
    this.s.save(
      p.name + " · " + msg,
      (d) => {
        const a = d.people[p.i];
        if (yes)
          a.records[k] =
            a.records[k] === "Leave requested" ? "Paid leave" : "Present";
        else if (a.previous?.[k]) a.records[k] = a.previous[k];
        else delete a.records[k];
        if (a.previous) delete a.previous[k];
        a.notices = [today() + " · " + msg, ...(a.notices || [])].slice(0, 30);
      },
      1,
    );
  }
  get time() {
    return this.s.staff
      .filter(
        (p) => p.start <= this.day && (!p.exit || p.exit.last >= this.day),
      )
      .map((p) => {
        const count = (x: string) =>
          Object.keys(p.records).filter(
            (k) => k.startsWith(this.m) && p.records[k] === x,
          ).length;
        return row(
          [
            p.name,
            p.records[this.day] || "Missing",
            count("Present"),
            count("Paid leave"),
          ],
          action("Record", () =>
            this.s.ask(
              p.name,
              [
                select(
                  "status",
                  "Day status",
                  [
                    "Present",
                    "Paid leave",
                    "Unpaid leave",
                    "Leave requested",
                    "Correction requested",
                  ],
                  p.records[this.day] || "Present",
                ),
              ],
              "Save day",
              (v) =>
                this.s.save(
                  p.name + " · " + this.day + " · " + v.status,
                  (d) => (d.people[p.i].records[this.day] = v.status),
                  1,
                ),
              this.day,
            ),
          ),
        );
      });
  }

  get paid() {
    return this.s.staff.filter(
      (p) =>
        p.start <= last(this.m) && (!p.exit || p.exit.last >= this.m + "-01"),
    );
  }
  pay(p: Row, m = this.m) {
    return payroll(p, m, this.d.inputs[m + p.i]);
  }
  get total() {
    return this.paid.reduce((n, p) => n + this.pay(p).total, 0);
  }
  get payroll() {
    return this.paid.map((p) => {
      const r = this.pay(p),
        key = this.m + p.i,
        a = this.d.inputs[key];
      return row(
        [
          p.name,
          r.status,
          r.days,
          r.missing + " / " + r.pending,
          money(r.bonus),
          money(r.deduct),
          money(r.total),
        ],
        action("Edit", () =>
          this.s.ask(
            p.name,
            [
              num("extra", "Additional incentive", a?.extra),
              num("deduct", "Other deductions", a?.deduct),
            ],
            "Save inputs",
            (v) =>
              this.s.save(
                "Updated payroll · " + p.name,
                (d) => (d.inputs[key] = v),
                1,
              ),
          ),
        ),
      );
    });
  }
  get performance() {
    return this.paid.map((p) => {
      const r = p.reviews[this.m];
      return row(
        [
          p.name,
          r?.goal || "No goal",
          r ? r.actual + " / " + r.target : "—",
          money(r?.bonus || 0),
        ],
        action(r ? "Edit review" : "Set goal", () => this.appraise(p, r)),
        ...(r ? [action("Letter", () => this.letter(p, 3))] : []),
      );
    });
  }
  appraise(p: Row, r: Row) {
    this.s.ask(
      "Review · " + p.name,
      [
        field("goal", "Goal", "text", r?.goal),
        num("target", "Target", r?.target || 10, 1),
        num("actual", "Achieved", r?.actual),
        num("cap", "Maximum incentive", r?.cap ?? 5000),
        num("increase", "Proposed annual increment (%)", r?.increase ?? 5),
      ],
      "Approve demo review",
      (v) =>
        this.s.save(
          "Review approved · " + p.name,
          (d) =>
            (d.people[p.i].reviews[this.m] = {
              ...v,
              bonus: Math.round(Math.min(1, v.actual / v.target) * v.cap),
            }),
          1,
        ),
      Object.entries(p.checkins || {})
        .map(
          ([day, x]: [string, any]) =>
            "Day " + day + " · " + x.rating + "/5 · " + x.feedback,
        )
        .join("\n"),
    );
  }
  get files() {
    return this.s.staff.map((p) =>
      row(
        [p.name, p.id, p.role, p.start],
        action("View file", () => this.profile(p)),
        action("Generate letter", () =>
          this.s.ask(
            p.name,
            [select("type", "Letter type", letters)],
            "Continue",
            (v) => this.letter(p, letters.indexOf(v.type)),
          ),
        ),
      ),
    );
  }
  get drafts() {
    return this.d.letters.map((l: Row) =>
      row(
        [l.name, l.title, l.month],
        action("Open", () => this.s.paper(l.title + " letter", l.body)),
      ),
    );
  }
  letter(p: Row, k: number) {
    const r = p.reviews[this.m];
    if ([3, 7].includes(k) && !r)
      return this.s.ask(
        "Review required",
        [],
        "",
        undefined,
        "Approve a review for " + this.m + " first.",
      );
    if (k === 6 && !p.exit?.closed)
      return this.s.ask(
        "Exit pending",
        [],
        "",
        undefined,
        "Complete exit clearances first.",
      );
    this.s.ask(
      letters[k],
      [2, 4].includes(k)
        ? [field("detail", k === 2 ? "New role" : "Concern and next steps")]
        : [],
      "Generate",
      (v) => {
        const text = [
          "Your appointment as " +
            p.role +
            " starts on " +
            p.start +
            " at an annual CTC of " +
            money(p.pay) +
            ".",
          "Your employment as " +
            p.role +
            " is confirmed effective " +
            this.day +
            ".",
          "Your promotion to " +
            v.detail +
            " takes effect on " +
            this.day +
            ".",
          "Your proposed annual CTC for " +
            this.m +
            " is " +
            money(p.pay * (1 + Number(r?.increase) / 100)) +
            " (" +
            r?.increase +
            "% increase).",
          "Please address the following concern and discuss your response with your manager.\n" +
            v.detail,
          "This confirms your service as " +
            p.role +
            " from " +
            p.start +
            " to " +
            (p.exit?.last || this.day) +
            ".",
          "Your clearances have been recorded. Your last working day was " +
            p.exit?.last +
            ".",
          "Goal · " +
            r?.goal +
            "\nAchievement · " +
            r?.actual +
            " / " +
            r?.target +
            "\nIncentive · " +
            money(r?.bonus || 0),
        ][k];
        const body =
          "Dear " +
          p.name +
          ",\n\n" +
          text +
          "\n\nPeople Operations · factori.com";
        this.s.save(
          letters[k] + " draft · " + p.name,
          (d) =>
            d.letters.unshift({
              name: p.name,
              employeeId: p.id,
              title: letters[k],
              month: this.m,
              body,
            }),
          1,
          () => this.s.paper(letters[k] + " letter", body),
        );
      },
      p.name + " · " + this.m,
    );
  }
  get compliance() {
    return areas.map((x, i) => {
      const key = this.m + i,
        r = this.d.register[key] || {};
      return row(
        [
          x,
          r.owner,
          r.due,
          r.ref,
          r.ref ? "Recorded" : r.due && r.due < today() ? "Overdue" : "Pending",
        ],
        action("Update", () =>
          this.s.ask(
            x,
            [
              field("owner", "Review owner", "text", r.owner),
              field("due", "Internal due date", "date", r.due || last(this.m)),
              field(
                "ref",
                "Evidence reference · leave blank if pending",
                "text",
                r.ref,
                { optional: true },
              ),
            ],
            "Save review",
            (v) =>
              this.s.save(x + " review updated", (d) => (d.register[key] = v)),
          ),
        ),
      );
    });
  }
  get exits() {
    return this.s.staff.map((p) =>
      row(
        [
          p.name,
          p.exit?.date,
          p.exit?.last,
          p.exit
            ? Math.max(
                0,
                Math.round(
                  (Date.parse(p.exit.last) - Date.parse(this.day)) / 86400000,
                ),
              ) + " days"
            : "—",
        ],
        action(
          p.exit?.closed ? "Statement" : p.exit ? "Clearance" : "Record exit",
          () => this.exit(p),
        ),
      ),
    );
  }
  exit(p: Row) {
    const x = p.exit;
    if (!x)
      return this.s.ask(
        "Resignation · " + p.name,
        [
          field("date", "Resignation date", "date", this.day, { min: p.start }),
          num("days", "Notice days", 30, 0, 365),
        ],
        "Start exit",
        (v) =>
          this.s.save(
            "Notice calculated · " + p.name,
            (d) =>
              (d.people[p.i].exit = { ...v, last: shift(v.date, +v.days) }),
            1,
          ),
      );
    if (x.closed) return this.s.paper("Full & final estimate", x.statement);
    const r = this.pay(p, x.last.slice(0, 7));
    this.s.ask(
      "Exit · " + p.name,
      [
        ...["Assets returned", "Accounts disabled", "Manager sign-off"].map(
          (t, i) => field("c" + i, t, "checkbox", !!x["c" + i]),
        ),
        num("dues", "Other dues payable", x.dues),
        num("recover", "Recoveries", x.recover),
        select("action", "Action", ["Save clearance", "Close demo exit"]),
      ],
      "Save",
      (v) => {
        const closed = v.action === "Close demo exit";
        if (
          closed &&
          (!v.c0 || !v.c1 || !v.c2 || this.day < x.last || r.pending)
        )
          return this.s.error.set(
            "Complete all checks, resolve pending requests and select the last day or later.",
          );
        const statement = [
          p.name + " · " + x.last,
          "Estimated month " +
            money(r.total) +
            " + dues " +
            money(v.dues) +
            " − recoveries " +
            money(v.recover),
          "Estimated settlement " +
            money(r.total + Number(v.dues) - Number(v.recover)),
          "Missing attendance days assumed paid · " + r.missing,
          "Simulation only. No payment issued.",
        ].join("\n");
        this.s.save(
          "Exit checklist · " + p.name,
          (d) => (d.people[p.i].exit = { ...x, ...v, closed, statement }),
          closed ? 1 : 0,
          () => {
            if (closed) this.s.paper("Full & final estimate", statement);
          },
        );
      },
      "Last day " +
        x.last +
        " · Estimated final month " +
        money(r.total) +
        " · " +
        r.missing +
        " missing days, " +
        r.pending +
        " requests pending.",
    );
  }
  get events(): Row[] {
    return this.d.events.filter((e: Row) => e.month === this.m);
  }
  get automation() {
    return this.s.labels.map((l, i) => {
      let a = this.events.filter(
        (e) => e.page === [3, 0, 1, 14, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 2][i],
      );
      let n = a.reduce((s, e) => s + e.auto, 0);
      return row([
        l,
        a.length,
        n,
        n + a.length ? Math.round((n * 100) / (n + a.length)) + "%" : "—",
      ]);
    });
  }
  get history() {
    return this.events.map((e) => row([e.month, e.msg, e.auto]));
  }
  get log() {
    return this.d.log.map((msg: string) => row([msg]));
  }
  export() {
    const t = this.s.tab();
    let rows: any[][] =
      t === 6
        ? [
            ["Employee", "Date", "Status"],
            ...this.s.staff.flatMap((p) =>
              Object.keys(p.records)
                .filter((k) => k.startsWith(this.m))
                .map((k) => [p.name, k, p.records[k]]),
            ),
          ]
        : t === 7
          ? [
              [
                "Employee",
                "Joined",
                "Last day",
                "Month",
                "Status",
                "Paid days",
                "Missing",
                "Pending",
                "Incentives",
                "Deductions",
                "Base",
                "Estimate INR",
              ],
              ...this.paid.map((p) => [
                p.name,
                p.start,
                p.exit?.last,
                this.m,
                ...Object.values(this.pay(p)),
              ]),
            ]
          : [
              ["Area", "Month", "Owner", "Due", "Evidence"],
              ...this.compliance.map((r) => [
                r.cells[0],
                this.m,
                ...r.cells.slice(1, 4),
              ]),
            ];
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^\s*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv" }),
    );
    a.download = "DEMO-" + this.s.label + "-" + this.m + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.s.save("Generated " + this.s.label + " CSV", () => {}, 1);
  }
  reset() {
    this.s.ask(
      "Restore sample data?",
      [],
      "Reset demo",
      () =>
        this.s.run(async () => {
          await this.s.api("workspace", {
            revision: this.s.workspace().revision,
            reset: true,
          });
          location.reload();
        }),
      "This removes all changes and new accounts for everyone in this shared demo.",
    );
  }
}
