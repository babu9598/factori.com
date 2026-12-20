import { Component, inject, signal } from "@angular/core";
import { State, Row, action } from "./state";
import { milestones } from "./flows";
import { Grid, Stats, row, tasks, results } from "./shared";
@Component({
  imports: [Grid, Stats],
  template: `
    @let tab = s.tab();
    <div class="row heading">
      <h1>{{ tab ? s.label : s.me().department + " overview" }}</h1>
      <div class="buttons">
        <button (click)="s.assign(true)">＋ Assign training</button
        ><button class="primary" (click)="s.assign()">＋ Assign task</button>
      </div>
    </div>
    <stat-strip
      [items]="[
        ['Direct reports', team.length],
        ['Present today', present],
        ['Pending decisions', requests.length],
        ['Unfinished tasks', open],
      ]"
    />
    @if (!tab || tab === 2) {
      <data-list
        title="Approvals"
        [people]="true"
        [columns]="['Employee', 'Date', 'Request']"
        [rows]="requests"
      />
    }
    @if (!tab || tab === 1) {
      <data-list
        title="My team"
        [people]="true"
        [columns]="[
          'Employee',
          'Role',
          'Attendance',
          'Role assessment',
          'Open tasks',
        ]"
        [rows]="people"
      />
    }
    @if (!tab || tab === 3) {
      <section>
        <h2>Workload</h2>
        <div class="pipe">
          @for (f of filters.slice(1); track f) {
            <i
              [style.flex]="count(f)"
              [style.background]="['#1855b9', '#e67c36', '#168873'][$index]"
            ></i>
          }
        </div>
        <div class="filters">
          @for (f of filters; track f) {
            <button [class.active]="filter() === f" (click)="filter.set(f)">
              {{ f }} · {{ count(f) }}
            </button>
          }
        </div>
      </section>
      <data-list
        title="Tasks & reports"
        [columns]="['Owner', 'Task', 'Deadline', 'Status', 'Latest report']"
        [rows]="filtered"
      />
    }
    @if (!tab && due) {
      <section class="row">
        <b>{{ due }} probation check-ins due</b
        ><button (click)="s.go(5)">Review check-ins</button>
      </section>
    }
    @if (tab === 5) {
      <data-list
        title="Probation check-ins"
        [columns]="['Employee', 'Review', 'Due', 'Status', 'Rating']"
        [rows]="milestones"
      />
    }
    @if (tab === 4) {
      <data-list
        title="Training & results"
        [columns]="[
          'Employee',
          'Programme',
          'Due',
          'Lesson',
          'Submitted',
          'Result',
        ]"
        [rows]="courses"
      />
    }
  `,
})
export class Manager {
  s = inject(State);
  filters = ["All", "Open", "Overdue", "Complete"];
  filter = signal("All");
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
