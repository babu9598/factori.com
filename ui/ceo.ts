import { Component, inject } from "@angular/core";
import { State, Row, money } from "./state";
import { Grid, Stats, Pipeline, row, stages } from "./shared";
@Component({
  imports: [Grid, Stats, Pipeline],
  template: ` @let tab = s.tab();
    <div class="heading">
      <h1>{{ tab ? s.label : "Company overview" }}</h1>
    </div>
    <stat-strip
      [items]="[
        ['Active employees', sum('count')],
        ['Monthly CTC', money(sum('cost') / 12)],
        ['Present today', sum('present')],
        ['Pending requests', me.pending],
      ]"
    />
    @if (tab <= 2) {
      <div class="split">
        @if (tab !== 1) {
          <pipeline-chart [counts]="me.pipeline" />
        }
        @if (tab === 1) {
          <section>
            <h2>Role certifications</h2>
            @for (g of me.groups; track g.team) {
              <div class="row rule">
                {{ g.team }}<b>{{ g.certified }} / {{ g.count }}</b>
              </div>
              <progress [value]="g.certified" [max]="g.count"></progress>
            }
          </section>
        }
        <section>
          <h2>{{ tab === 2 ? "Stage distribution" : "Workforce mix" }}</h2>
          <div class="donut" [style.background]="gradient">
            <b>{{ total }}</b>
          </div>
          @for (v of mix; track $index) {
            <div class="row rule">
              <span
                ><i class="dot" [style.background]="colors[$index]"></i
                >{{ v[0] }}</span
              ><b>{{ v[1] }}</b>
            </div>
          }
        </section>
      </div>
    }
    @if (tab <= 1) {
      <data-list
        title="Team performance"
        [columns]="[
          'Department',
          'Employees',
          'Present',
          'Certified',
          'Reviewed',
          'Open tasks',
        ]"
        [rows]="teams"
      />
    }
    <div [class.split]="!tab">
      @if (!tab || tab === 3) {
        <section>
          <h2>People costs</h2>
          @for (g of me.groups; track g.team) {
            <div class="row rule">
              {{ g.team }}<b>{{ money(g.cost / 12) }}</b>
            </div>
          }
          <p>Annual CTC divided by 12. Excludes payroll adjustments.</p>
        </section>
      }
      @if (!tab || tab === 4) {
        <section>
          <h2>Automation · {{ me.today.slice(0, 7) }}</h2>
          <div class="row rule">
            Recorded actions <b>{{ me.events[0] }}</b>
          </div>
          <div class="row rule">
            Generated steps <b>{{ me.events[1] }}</b>
          </div>
          <p>Demo workflow events, including outputs triggered by a person.</p>
        </section>
      }
    </div>`,
})
export class CEO {
  s = inject(State);
  money = money;
  colors = ["#1455bc", "#2bb39e", "#84b8ff", "#efb345"];
  get me() {
    return this.s.me();
  }
  sum(k: string) {
    return this.me.groups.reduce((n: number, g: Row) => n + g[k], 0);
  }
  get teams() {
    return this.me.groups.map((g: Row) =>
      row([g.team, g.count, g.present, g.certified, g.reviewed, g.open]),
    );
  }
  get mix(): [string, number][] {
    return this.s.tab() === 2
      ? this.me.pipeline.map((x: number, i: number) => [stages[i], x])
      : this.me.groups.map((g: Row) => [g.team, g.count]);
  }
  get total() {
    return this.mix.reduce((n, g) => n + g[1], 0);
  }
  get gradient() {
    if (!this.total) return "#eee";
    let n = 0;
    return (
      "conic-gradient(" +
      this.mix
        .map(
          (g, i) =>
            this.colors[i] +
            " " +
            n +
            "% " +
            (n += (g[1] * 100) / this.total) +
            "%",
        )
        .join(",") +
      ")"
    );
  }
}
