import { Fragment, useState, useEffect } from "react";
import { Grid, Stats, Pipeline } from "./shared";
import { useWorkspace, state, cell } from "./state";
import { State, Row, action } from "./state";
import { milestones } from "./flows";
import { row, tasks, results } from "./records";
class Dashboard {
  s = state;
  filters = ["All", "Open", "Overdue", "Complete"];
  filter = cell("All");
  get team(): Row[] {
    return this.s.me().team;
  }
  get milestones() {
    return milestones(this.s, this.team);
  }
  get due() {
    return this.milestones.filter((x) =>
      ["Due today", "Overdue"].includes(x.cells[3]),
    ).length;
  }
  get present() {
    return this.team.filter((p) => p.records[this.s.me().today] === "Present")
      .length;
  }
  get requests() {
    return this.team.flatMap((p) =>
      Object.keys(p.records)
        .filter((k) => p.records[k].endsWith("requested"))
        .map((date) =>
          row(
            [p.name, date, p.records[date]],
            ...[true, false].map((approve) =>
              action(approve ? "Approve" : "Decline", () =>
                this.s.act({ action: "decide", date, i: p.i, approve }),
              ),
            ),
          ),
        ),
    );
  }
  get people() {
    return this.team.map((p) =>
      row([
        p.name,
        p.role,
        p.records[this.s.me().today] || "No record",
        p.score == null ? "Pending" : p.score + "%",
        p.work.filter((w: Row) => !w.done).length,
      ]),
    );
  }
  get all() {
    return tasks(this.s, this.team);
  }
  get open() {
    return this.all.length - this.count("Complete");
  }
  get filtered() {
    return this.all.filter(
      (r) => this.filter() === "All" || r.cells[3] === this.filter(),
    );
  }
  count(f: string) {
    return this.all.filter((r) => f === "All" || r.cells[3] === f).length;
  }
  get courses() {
    return results(this.s, this.team);
  }
}

export default function MANAGER() {
  useWorkspace();
  const [vm] = useState(() => new Dashboard());
  const tab = vm.s.tab();
  return (
    <>
      <div className="row heading">
        <h1>{tab ? vm.s.label : vm.s.me().department + " overview"}</h1>
        <div className="buttons">
          <button
            onClick={() => {
              vm.s.assign(true);
            }}
          >
            ＋ Assign training
          </button>
          <button
            className="primary"
            onClick={() => {
              vm.s.assign();
            }}
          >
            ＋ Assign task
          </button>
        </div>
      </div>
      <Stats
        items={[
          ["Direct reports", vm.team.length],
          ["Present today", vm.present],
          ["Pending decisions", vm.requests.length],
          ["Unfinished tasks", vm.open],
        ]}
      />
      {!tab || tab === 2 ? (
        <>
          <Grid
            title="Approvals"
            people={true}
            columns={["Employee", "Date", "Request"]}
            rows={vm.requests}
          />
        </>
      ) : null}
      {!tab || tab === 1 ? (
        <>
          <Grid
            title="My team"
            people={true}
            columns={[
              "Employee",
              "Role",
              "Attendance",
              "Role assessment",
              "Open tasks",
            ]}
            rows={vm.people}
          />
        </>
      ) : null}
      {!tab || tab === 3 ? (
        <>
          <section>
            <h2>Workload</h2>
            <div className="pipe">
              {vm.filters.slice(1).map((f: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <i
                      style={{
                        flex: vm.count(f),
                        background: ["#1855b9", "#e67c36", "#168873"][$index],
                      }}
                    />
                  </Fragment>
                );
              })}
            </div>
            <div className="filters">
              {vm.filters.map((f: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <button
                      className={vm.filter() === f ? "active" : ""}
                      onClick={() => {
                        vm.filter.set(f);
                      }}
                    >
                      {" "}
                      {f} · {vm.count(f)}{" "}
                    </button>
                  </Fragment>
                );
              })}
            </div>
          </section>
          <Grid
            title="Tasks & reports"
            columns={["Owner", "Task", "Deadline", "Status", "Latest report"]}
            rows={vm.filtered}
          />
        </>
      ) : null}
      {!tab && vm.due ? (
        <>
          <section className="row">
            <b>{vm.due} probation check-ins due</b>
            <button
              onClick={() => {
                vm.s.go(5);
              }}
            >
              Review check-ins
            </button>
          </section>
        </>
      ) : null}
      {tab === 5 ? (
        <>
          <Grid
            title="Probation check-ins"
            columns={["Employee", "Review", "Due", "Status", "Rating"]}
            rows={vm.milestones}
          />
        </>
      ) : null}
      {tab === 4 ? (
        <>
          <Grid
            title="Training & results"
            columns={[
              "Employee",
              "Programme",
              "Due",
              "Lesson",
              "Submitted",
              "Result",
            ]}
            rows={vm.courses}
          />
        </>
      ) : null}
    </>
  );
}
