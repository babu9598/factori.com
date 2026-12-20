import { Fragment, useState, useEffect } from "react";
import { Grid, Stats, Pipeline } from "./shared";
import { useWorkspace, state, cell } from "./state";
import { State, Row, money } from "./state";
import { row, stages } from "./records";
class Dashboard {
  s = state;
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

export default function CEO() {
  useWorkspace();
  const [vm] = useState(() => new Dashboard());
  const tab = vm.s.tab();
  return (
    <>
      <div className="heading">
        <h1>{tab ? vm.s.label : "Company overview"}</h1>
      </div>
      <Stats
        items={[
          ["Active employees", vm.sum("count")],
          ["Monthly CTC", vm.money(vm.sum("cost") / 12)],
          ["Present today", vm.sum("present")],
          ["Pending requests", vm.me.pending],
        ]}
      />
      {tab <= 2 ? (
        <>
          <div className="split">
            {tab !== 1 ? (
              <>
                <Pipeline counts={vm.me.pipeline} />
              </>
            ) : null}
            {tab === 1 ? (
              <>
                <section>
                  <h2>Role certifications</h2>
                  {vm.me.groups.map((g: any, $index: number) => {
                    return (
                      <Fragment key={$index}>
                        <div className="row rule">
                          {" "}
                          {g.team}
                          <b>
                            {g.certified} / {g.count}
                          </b>
                        </div>
                        <progress value={g.certified} max={g.count} />
                      </Fragment>
                    );
                  })}
                </section>
              </>
            ) : null}
            <section>
              <h2>{tab === 2 ? "Stage distribution" : "Workforce mix"}</h2>
              <div className="donut" style={{ background: vm.gradient }}>
                <b>{vm.total}</b>
              </div>
              {vm.mix.map((v: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <div className="row rule">
                      <span>
                        <i
                          className="dot"
                          style={{ background: vm.colors[$index] }}
                        />
                        {v[0]}
                      </span>
                      <b>{v[1]}</b>
                    </div>
                  </Fragment>
                );
              })}
            </section>
          </div>
        </>
      ) : null}
      {tab <= 1 ? (
        <>
          <Grid
            title="Team performance"
            columns={[
              "Department",
              "Employees",
              "Present",
              "Certified",
              "Reviewed",
              "Open tasks",
            ]}
            rows={vm.teams}
          />
        </>
      ) : null}
      <div className={!tab ? "split" : ""}>
        {!tab || tab === 3 ? (
          <>
            <section>
              <h2>People costs</h2>
              {vm.me.groups.map((g: any, $index: number) => {
                return (
                  <Fragment key={$index}>
                    <div className="row rule">
                      {" "}
                      {g.team}
                      <b>{vm.money(g.cost / 12)}</b>
                    </div>
                  </Fragment>
                );
              })}
              <p>Annual CTC divided by 12. Excludes payroll adjustments.</p>
            </section>
          </>
        ) : null}
        {!tab || tab === 4 ? (
          <>
            <section>
              <h2>Automation · {vm.me.today.slice(0, 7)}</h2>
              <div className="row rule">
                {" "}
                Recorded actions
                <b>{vm.me.events[0]}</b>
              </div>
              <div className="row rule">
                {" "}
                Generated steps
                <b>{vm.me.events[1]}</b>
              </div>
              <p>
                Demo workflow events, including outputs triggered by a person.
              </p>
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}
