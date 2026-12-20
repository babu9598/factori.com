import { Fragment, useState, useEffect } from "react";
import { Grid, Stats, Pipeline } from "./shared";
import { useWorkspace, state, cell } from "./state";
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
import { courses } from "./records";
class Dashboard {
  s = state;
  money = money;
  dateLabel = dateLabel;
  time = (v: number) =>
    new Date(v).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" });
  clock = () => this.time(Date.now());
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

export default function EMPLOYEE() {
  useWorkspace();
  const [vm] = useState(() => new Dashboard());
  const t = vm.s.tab();
  const punch = vm.p.punches[vm.today];
  const [, tick] = useState(0);
  useEffect(() => {
    if (t > 1) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [t]);
  return (
    <>
      <div className="row heading">
        <div>
          <h1>{t ? vm.s.label : "Welcome, " + vm.p.name.split(" ")[0]}</h1>
          <p>
            {vm.p.id} · {vm.p.role} · {vm.p.team}
          </p>
        </div>
        {t === 1 || t === 4 ? (
          <>
            <input
              aria-label="Month"
              type="month"
              value={vm.month}
              onChange={($event) => {
                $event.currentTarget.value &&
                  vm.s.month.set($event.currentTarget.value);
              }}
            />
          </>
        ) : null}
      </div>
      {!t ? (
        <>
          {!vm.p.done.includes(0) ||
          !vm.p.done.includes(2) ||
          !vm.p.done.includes(3) ? (
            <>
              <section className="row">
                <b>Complete your joining checklist</b>
                <button
                  onClick={() => {
                    vm.s.go(7);
                  }}
                >
                  Review onboarding
                </button>
              </section>
            </>
          ) : null}
          <Stats
            items={[
              ["Attendance", vm.p.records[vm.today] || "No record"],
              ["Leave balance", vm.leave + " days"],
              ["Tasks complete", vm.complete + " / " + vm.p.work.length],
              [
                "Role assessment",
                vm.p.score == null ? "Pending" : vm.p.score + "%",
              ],
            ]}
          />
        </>
      ) : null}
      <div className={t < 2 ? "split" : ""}>
        {t < 2 ? (
          <>
            <div>
              <section>
                <h2>Attendance today</h2>
                <span className="time">{vm.clock()}</span>
                　IST
                <div className="row rule">
                  {punch ? (
                    <>
                      {" "}
                      In {vm.time(punch.start)}
                      {punch.end ? (
                        <>
                          {" "}
                          · Out {vm.time(punch.end)} · {vm.hours(vm.today)}
                          <span className="badge">Shift complete</span>
                        </>
                      ) : (
                        <>
                          <button
                            className="primary"
                            onClick={() => {
                              vm.s.act({ action: "out" });
                            }}
                          >
                            {" "}
                            Punch out{" "}
                          </button>
                        </>
                      )}
                    </>
                  ) : !vm.p.records[vm.today] ? (
                    <>
                      {" "}
                      No attendance yet
                      <button
                        className="primary"
                        onClick={() => {
                          vm.s.act({ action: "in" });
                        }}
                      >
                        {" "}
                        Punch in{" "}
                      </button>
                    </>
                  ) : (
                    <> {vm.p.records[vm.today]} </>
                  )}
                </div>
                <div className="row rule">
                  {" "}
                  Time off
                  <button
                    onClick={() => {
                      vm.request();
                    }}
                  >
                    Request leave
                  </button>
                </div>
              </section>
              <section>
                <div className="row">
                  <h2>{t ? "Attendance calendar" : "Last 7 days"}</h2>
                  {!t ? (
                    <>
                      <button
                        onClick={() => {
                          vm.s.go(1);
                        }}
                      >
                        Calendar
                      </button>
                    </>
                  ) : null}
                </div>
                <div className="cal">
                  {t ? (
                    <>
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                        (n: any, $index: number) => {
                          return (
                            <Fragment key={$index}>
                              <small>{n}</small>
                            </Fragment>
                          );
                        },
                      )}
                    </>
                  ) : null}
                  {(t ? vm.calendar : vm.week).map((k: any, $index: number) => {
                    return (
                      <Fragment key={$index}>
                        {k ? (
                          <>
                            <span
                              title={vm.p.records[k] || "No record"}
                              className={[
                                vm.status(k),
                                k === vm.today ? "today" : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {k.slice(-2)}
                            </span>
                          </>
                        ) : (
                          <>
                            <i />
                          </>
                        )}
                      </Fragment>
                    );
                  })}
                </div>
                <small>
                  Green · present　Purple · paid leave　Gold · pending　Coral ·
                  unpaid
                </small>
              </section>
              {!t ? (
                <>
                  <section>
                    <div className="row">
                      <h2>My learning</h2>
                      <button
                        onClick={() => {
                          vm.s.go(3);
                        }}
                      >
                        Open
                      </button>
                    </div>
                    {vm.courses.map((m: any, $index: number) => {
                      return (
                        <Fragment key={$index}>
                          <div className="row rule">
                            {" "}
                            {m.title}
                            <b>{m.score == null ? "Pending" : m.score + "%"}</b>
                          </div>
                        </Fragment>
                      );
                    })}
                  </section>
                </>
              ) : null}
            </div>
          </>
        ) : null}
        <div>
          {t === 1 ? (
            <>
              <section>
                <div className="row">
                  <h2>Monthly records</h2>
                  <button
                    onClick={() => {
                      vm.request(true);
                    }}
                  >
                    Request correction
                  </button>
                </div>
                {vm.monthly.map((k: any, $index: number) => {
                  return (
                    <Fragment key={$index}>
                      <div className="row rule">
                        {" "}
                        {k} {vm.hours(k)}
                        <span className="badge">{vm.p.records[k]}</span>
                      </div>
                    </Fragment>
                  );
                })}
                <p>Annual demo allowance · 18 days</p>
              </section>
            </>
          ) : null}
          {!t || t === 2 ? (
            <>
              <section>
                <h2>Assigned tasks</h2>
                {vm.p.work.length === 0 ? (
                  <>
                    <p>No assigned tasks</p>
                  </>
                ) : (
                  vm.p.work.map((w: any, $index: number) => {
                    return (
                      <Fragment key={$index}>
                        <div className="row rule">
                          <div>
                            <b>{w.title}</b>
                            <p>
                              {" "}
                              Due {w.due} ·{" "}
                              {w.done
                                ? "Completed"
                                : vm.today > w.due
                                  ? "Overdue"
                                  : "In progress"}{" "}
                            </p>
                            <small>{w.reports.at(-1)}</small>
                          </div>
                          <button
                            onClick={() => {
                              vm.report($index);
                            }}
                          >
                            Daily report
                          </button>
                        </div>
                      </Fragment>
                    );
                  })
                )}
              </section>
            </>
          ) : null}
          {!t || t === 6 ? (
            <>
              <section>
                <h2>Notifications</h2>
                {vm.p.notices.slice(0, t ? 30 : 4).length === 0 ? (
                  <>
                    <p>No updates yet</p>
                  </>
                ) : (
                  vm.p.notices
                    .slice(0, t ? 30 : 4)
                    .map((n: any, $index: number) => {
                      return (
                        <Fragment key={$index}>
                          <div className="rule">{n}</div>
                        </Fragment>
                      );
                    })
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
      {t === 3 ? (
        <>
          {vm.courses.map((m: any, $index: number) => {
            return (
              <Fragment key={$index}>
                <section>
                  <h2>{m.title}</h2>
                  {m.due ? (
                    <>
                      <p>
                        Due {m.due} · Assigned by {m.by}
                      </p>
                    </>
                  ) : null}
                  <div style={{ whiteSpace: "pre-wrap" }}>{m.content}</div>
                  <div className="row rule">
                    {" "}
                    Lesson
                    {m.course ? (
                      <>
                        <span className="badge">{m.course}</span>
                      </>
                    ) : (
                      <>
                        <button
                          className="primary"
                          onClick={() => {
                            vm.s.act(
                              m.j < 0
                                ? { action: "learn" }
                                : { action: "study", module: m.j },
                            );
                          }}
                        >
                          {" "}
                          Complete lesson{" "}
                        </button>
                      </>
                    )}
                  </div>
                  <div className="row rule">
                    {" "}
                    Assessment {m.score == null ? "" : " · " + m.score + "%"}
                    {m.score === 100 ? (
                      <>
                        <button
                          onClick={() => {
                            vm.s.certificate(vm.p, m, m.j);
                          }}
                        >
                          View certificate
                        </button>
                      </>
                    ) : m.course ? (
                      <>
                        <button
                          onClick={() => {
                            vm.quiz(m);
                          }}
                        >
                          {" "}
                          {m.score == null ? "Take test" : "Retry test"}{" "}
                        </button>
                      </>
                    ) : (
                      <>
                        <small>Complete lesson first</small>
                      </>
                    )}
                  </div>
                </section>
              </Fragment>
            );
          })}
        </>
      ) : null}
      {t === 4 ? (
        <>
          <div className="split">
            <section>
              <h2>Monthly pay estimate</h2>
              {vm.lines.map((r: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <div className="row rule">
                      {" "}
                      {r[0]}
                      <b>{r[1]}</b>
                    </div>
                  </Fragment>
                );
              })}
              <p>{vm.note}</p>
              <button
                onClick={() => {
                  vm.slip();
                }}
              >
                Print payslip
              </button>
            </section>
            <section>
              <h2>Performance</h2>
              {vm.reviews.length === 0 ? (
                <>
                  <p>No reviews recorded.</p>
                </>
              ) : (
                vm.reviews.map((k: any, $index: number) => {
                  const r = vm.p.reviews[k];
                  return (
                    <Fragment key={$index}>
                      <div className="row rule">
                        {" "}
                        {k} · {r.goal} · {r.actual} / {r.target}
                        <b>{vm.money(r.bonus)}</b>
                      </div>
                    </Fragment>
                  );
                })
              )}
            </section>
          </div>
        </>
      ) : null}
      {t === 7 ? (
        <>
          <section>
            <h2>Joining checklist</h2>
            <p>Reporting manager · {vm.p.reportingTo}</p>
            {[
              "KYC review",
              "Account activation",
              "Induction & NDA",
              "Role training",
              "Day 30 review",
            ].map((l: any, $index: number) => {
              return (
                <Fragment key={$index}>
                  <div className="row rule">
                    {" "}
                    {l}
                    <span className="badge">
                      {vm.p.done.includes($index) ? "Complete" : "Pending"}
                    </span>
                  </div>
                </Fragment>
              );
            })}
            <div className="buttons">
              <button
                onClick={() => {
                  vm.s.go(5);
                }}
              >
                Open letters
              </button>
              <button
                onClick={() => {
                  vm.s.go(3);
                }}
              >
                Role training
              </button>
              {!vm.p.done.includes(2) ? (
                <>
                  <button
                    className="primary"
                    onClick={() => {
                      vm.induction();
                    }}
                  >
                    {" "}
                    Complete induction{" "}
                  </button>
                </>
              ) : null}
            </div>
          </section>
          <section>
            <h2>Document review</h2>
            <p>
              {" "}
              Use only the sample text files generated below. Never enter real
              identity or address details. HR reviews these fictional
              submissions.{" "}
            </p>
            {vm.kinds.map((kind: any, $index: number) => {
              const proof = vm.p.proofs[kind];
              return (
                <Fragment key={$index}>
                  <div className="row rule">
                    <div>
                      <b>{kind} proof</b>
                      <p>
                        {proof?.state || "Awaiting upload"} {proof?.reason}
                      </p>
                    </div>
                    {!proof || proof.state === "Returned" ? (
                      <>
                        <div className="buttons">
                          <button
                            onClick={() => {
                              vm.getSample(kind);
                            }}
                          >
                            {" "}
                            Download {kind} sample{" "}
                          </button>
                          <label>
                            Upload {kind} sample
                            <input
                              type="file"
                              accept=".txt"
                              onChange={($event) => {
                                vm.upload($event.currentTarget, kind);
                              }}
                            />
                          </label>
                        </div>
                      </>
                    ) : null}
                  </div>
                </Fragment>
              );
            })}
          </section>
        </>
      ) : null}
      {t === 5 ? (
        <>
          <div className="split">
            <section>
              <h2>My profile</h2>
              {[
                ["Employee ID", vm.p.id],
                ["Username", vm.s.me().username],
                ["Department", vm.p.team],
                ["Joining date", vm.p.start],
                ["Reporting line", vm.p.reportingTo],
              ].map((r: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <div className="row rule">
                      {" "}
                      {r[0]}
                      <b>{r[1]}</b>
                    </div>
                  </Fragment>
                );
              })}
            </section>
            <section>
              <h2>Documents</h2>
              {vm.p.letters.length === 0 ? (
                <>
                  <p>No letters issued yet.</p>
                </>
              ) : (
                vm.p.letters.map((l: any, $index: number) => {
                  return (
                    <Fragment key={$index}>
                      <div className="row rule">
                        {" "}
                        {l.title} · {l.month}
                        <button
                          onClick={() => {
                            vm.s.paper(l.title, l.body);
                          }}
                        >
                          View
                        </button>
                      </div>
                    </Fragment>
                  );
                })
              )}
            </section>
          </div>
        </>
      ) : null}
    </>
  );
}
