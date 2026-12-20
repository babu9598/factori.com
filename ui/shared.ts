import {
  Component,
  input,
  output,
  signal,
  computed,
  inject,
} from "@angular/core";
import { MatPaginatorModule } from "@angular/material/paginator";
import { Action, State, Row, action } from "./state";
export interface Entry {
  cells: any[];
  actions: Action[];
}
export const row = (cells: any[], ...actions: Action[]): Entry => ({
  cells,
  actions,
});
export const stages = ["Applied", "Screened", "Interview", "Offer", "Hired"];
@Component({
  selector: "data-list",
  imports: [MatPaginatorModule],
  template: ` <section>
    <div class="row">
      <h2>
        {{ title() }} <small>{{ filtered().length }}</small>
      </h2>
      <input
        type="search"
        [id]="directory() ? 'directory' : ''"
        [attr.aria-label]="'Search ' + title()"
        placeholder="Search records"
        [value]="q()"
        (input)="search($event)"
      />
    </div>
    <div class="scroll" [id]="directory() ? 'records' : ''">
      <table>
        <thead>
          <tr>
            @for (h of columns(); track $index) {
              <th>
                <button class="link" (click)="sort($index)">
                  {{ h }}
                  {{ order() === $index ? (reverse() ? "↓" : "↑") : "" }}
                </button>
              </th>
            }
            @if (actions()) {
              <th>Actions</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of visible(); track $index) {
            <tr>
              @for (c of r.cells; track $index) {
                <td>
                  @if ($first && people()) {
                    <span class="avatar">{{ initials(c) }}</span>
                  }
                  <span>{{ c ?? "—" }}</span>
                </td>
              }
              @if (actions()) {
                <td>
                  <div class="buttons">
                    @for (a of r.actions; track $index) {
                      <button (click)="a.run()">{{ a.label }}</button>
                    }
                  </div>
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="columns().length + 1">No matching records</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    @if (filtered().length > 8) {
      <mat-paginator
        [length]="filtered().length"
        [pageSize]="size()"
        [pageSizeOptions]="[8, 16, 32]"
        [pageIndex]="index()"
        (page)="size.set($event.pageSize); page.set($event.pageIndex)"
      />
    }
  </section>`,
})
export class Grid {
  title = input.required<string>();
  columns = input.required<string[]>();
  rows = input.required<Entry[]>();
  directory = input(false);
  people = input(false);
  q = signal("");
  order = signal(-1);
  reverse = signal(false);
  size = signal(8);
  page = signal(0);
  actions = computed(() => this.rows().some((r) => r.actions.length));
  filtered = computed(() => {
    const i = this.order(),
      q = this.q().trim().toLowerCase();
    const list = this.rows().filter((x) =>
      x.cells.join(" ").toLowerCase().includes(q),
    );
    return i < 0
      ? list
      : list.sort(
          (a, b) =>
            String(a.cells[i]).localeCompare(String(b.cells[i]), "en", {
              numeric: true,
            }) * (this.reverse() ? -1 : 1),
        );
  });
  index = computed(() =>
    Math.max(
      0,
      Math.min(
        this.page(),
        Math.ceil(this.filtered().length / this.size()) - 1,
      ),
    ),
  );
  visible = computed(() =>
    this.filtered().slice(
      this.index() * this.size(),
      (this.index() + 1) * this.size(),
    ),
  );
  search(e: Event) {
    this.q.set((e.target as HTMLInputElement).value);
    this.page.set(0);
  }
  sort(i: number) {
    this.reverse.set(this.order() === i && !this.reverse());
    this.order.set(i);
    this.page.set(0);
  }
  initials(c: any) {
    return String(c)
      .split(" · ")[0]
      .split(" ")
      .map((a) => a[0])
      .join("")
      .slice(0, 2);
  }
}
@Component({
  selector: "stat-strip",
  template: `<div class="stats">
    @for (item of items(); track $index) {
      <div>
        <span>{{ item[0] }}</span
        ><strong>{{ item[1] }}</strong
        ><small>{{ item[2] }}</small>
        @if (clickable()) {
          <button
            class="cover"
            [attr.aria-label]="'Open ' + item[0]"
            (click)="pick.emit($index)"
          ></button>
        }
      </div>
    }
  </div>`,
})
export class Stats {
  clickable = input(false);
  pick = output<number>();
  items = input.required<any[][]>();
}
@Component({
  selector: "pipeline-chart",
  template: `<section>
    <div class="row">
      <h2>Hiring pipeline</h2>
      @if (details()) {
        <button class="link" (click)="selectStage.emit(-1)">Hiring →</button>
      }
    </div>
    <p>{{ caption() }}</p>
    @if (details()) {
      <div class="pipe">
        @for (x of counts(); track $index) {
          <i [style.flex]="x" [style.background]="colors[$index]"></i>
        }
      </div>
    } @else {
      <div class="bars">
        @for (x of counts(); track $index) {
          <div>
            <b>{{ x }}</b
            ><i
              [style.height.%]="(80 * x) / max()"
              [style.background]="colors[$index]"
            ></i
            ><small>{{ labels[$index] }} · {{ percent(x) }}%</small>
          </div>
        }
      </div>
    }
    @if (details()) {
      @for (x of counts(); track $index) {
        <div class="row rule">
          <span
            ><i class="dot" [style.background]="colors[$index]"></i>
            @if (details()) {
              <button class="link" (click)="selectStage.emit($index)">
                {{ labels[$index] }}
              </button>
            } @else {
              {{ labels[$index] }}
            }</span
          ><b
            >{{ x }} <small>{{ percent(x) }}%</small></b
          >
        </div>
      }
    }
  </section>`,
})
export class Pipeline {
  details = input(false);
  selectStage = output<number>();
  counts = input.required<number[]>();
  caption = input("Open candidates by stage");
  labels = stages;
  colors = ["#164494", "#367be1", "#87b9ff", "#edb640", "#159880"];
  max() {
    return Math.max(1, ...this.counts());
  }
  percent(n: number) {
    return Math.round(
      (100 * n) /
        Math.max(
          1,
          this.counts().reduce((a, b) => a + b, 0),
        ),
    );
  }
}
export function tasks(s: State, team: Row[]) {
  return team.flatMap((p) =>
    p.work.map((w: Row) =>
      row(
        [
          p.name,
          w.title,
          w.due,
          w.done
            ? "Complete"
            : w.due <
                (s.me().today ||
                  new Date(Date.now() + 19800000).toISOString().slice(0, 10))
              ? "Overdue"
              : "Open",
          w.reports.at(-1) || "No updates",
        ],
        action("Reports", () =>
          s.ask(
            w.title,
            [],
            "",
            undefined,
            w.reports.join("\n") || "No updates yet",
          ),
        ),
      ),
    ),
  );
}
export const courseName: Record<string, string> = {
  "Angular Developer": "Angular templates",
  "Full Stack Developer": "API reliability",
  "HR Executive": "Employee records",
};
export function courses(p: Row): Row[] {
  return [
    ...(p.modules || []).map((m: Row, j: number) => ({ ...m, j })).reverse(),
    {
      title: p.lesson?.[0] || courseName[p.role],
      content: p.lesson?.[1],
      course: p.course,
      score: p.score,
      exam: p.exam,
      j: -1,
    },
  ];
}
export function results(s: State, team: Row[]) {
  return team.flatMap((p) =>
    courses(p).map((m) =>
      row(
        [
          p.name,
          m.title,
          m.due || "Induction",
          m.course || "Pending",
          m.exam || "—",
          m.score == null ? "Pending" : m.score + "%",
        ],
        m.score === 100
          ? action("Certificate", () => s.certificate(p, m, m.j))
          : action("View details", () =>
              s.ask(
                m.title,
                [],
                "",
                undefined,
                [
                  p.name,
                  m.content || "Role induction",
                  m.course
                    ? "Lesson completed · " + m.course
                    : "Lesson pending",
                  m.score == null
                    ? "No submission yet"
                    : "Last score · " + m.score + "%",
                ].join("\n\n"),
              ),
            ),
      ),
    ),
  );
}
