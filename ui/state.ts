import { inject, Injectable, signal } from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { FormControl, FormGroup, Validators } from "@angular/forms";
import { Router } from "@angular/router";
export type Role = "hr" | "ceo" | "manager" | "employee";
export type Row = Record<string, any>;
export type Values = Record<string, string>;
export type Field = {
  name: string;
  label: string;
  type?: string;
  value?: any;
  choices?: string[];
  optional?: boolean;
  min?: any;
  max?: any;
  limit?: number;
  locked?: boolean;
};
export type Action = { label: string; run: () => unknown };
export const action = (label: string, run: () => unknown): Action => ({
  label,
  run,
});
export const field = (
  name: string,
  label: string,
  type = "text",
  value: any = "",
  extra: Partial<Field> = {},
): Field => ({ name, label, type, value, ...extra });
export const select = (
  name: string,
  label: string,
  choices: string[],
  value = choices[0],
) => field(name, label, "select", value, { choices });
export const num = (
  name: string,
  label: string,
  value = 0,
  min = 0,
  max = 99999999,
) => field(name, label, "number", value ?? 0, { min, max });
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const last = (m: string) =>
  new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);
export const money = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
export const dateLabel = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
export const staffId = (i: number) => "FC" + (1001 + i);
export function payroll(p: Row, m: string, inputs: Row = {}) {
  let days = 0,
    missing = 0,
    pending = 0;
  const end = p.exit?.last || p.last;
  for (let d = m + "-01"; d <= last(m); d = shift(d, 1)) {
    if (d < p.start || (end && d > end)) continue;
    let s = p.records[d];
    if (!s) missing++;
    if (s?.endsWith("requested")) pending++;
    if (s !== "Unpaid leave") days++;
  }
  const bonus = Number(inputs.extra || 0) + Number(p.reviews[m]?.bonus || 0),
    deduct = Number(inputs.deduct || 0),
    base = Math.round((p.pay * days) / (12 * Number(last(m).slice(-2))));
  const status =
    [p.start.startsWith(m) ? "Joiner" : "", end?.startsWith(m) ? "Exit" : ""]
      .filter(Boolean)
      .join(" + ") || "Existing";
  return {
    status,
    days,
    missing,
    pending,
    bonus,
    deduct,
    base,
    total: base + bonus - deduct,
  };
}
export const menus: Record<Role, string[]> = {
  hr: [
    "Overview",
    "Hiring",
    "Onboarding",
    "User accounts",
    "Training",
    "Assessments",
    "Time & leave",
    "Payroll inputs",
    "Performance",
    "Tasks",
    "Letters & records",
    "Compliance",
    "Exits",
    "Automation",
    "Activity",
  ],
  ceo: [
    "Overview",
    "Workforce",
    "Hiring pipeline",
    "People costs",
    "Automation",
  ],
  manager: [
    "Overview",
    "My team",
    "Approvals",
    "Tasks & reports",
    "Training",
    "Probation",
  ],
  employee: [
    "My day",
    "Attendance & leave",
    "My tasks",
    "Learning",
    "Pay & reviews",
    "Profile & letters",
    "Notifications",
    "Onboarding & KYC",
  ],
};
interface Prompt {
  title: string;
  body: string;
  fields: Field[];
  submit: string;
  save: (v: any) => unknown;
  paper?: boolean;
  link?: string;
  extra?: Action;
}
@Injectable({ providedIn: "root" })
export class State {
  http = inject(HttpClient);
  router = inject(Router);
  me = signal<Row>({});
  workspace = signal<Row>({});
  busy = signal(false);
  error = signal("");
  message = signal("");
  dialog = signal<Prompt | null>(null);
  form = new FormGroup<Record<string, FormControl>>({});
  tab = signal(0);
  open = signal(false);
  month = signal(today().slice(0, 7));
  day = signal(today());
  get role(): Role {
    return this.me().role;
  }
  get labels() {
    return menus[this.role] || [];
  }
  get label() {
    return this.labels[this.tab()];
  }
  get data() {
    return this.workspace().data;
  }
  get staff(): Row[] {
    return this.data.people
      .map((p: Row, i: number) => ({ ...p, i, id: staffId(i) }))
      .filter((p: Row) => p.stage === 4);
  }
  get active() {
    return this.staff.filter(
      (p) =>
        p.start <= today() &&
        !p.exit?.closed &&
        (!p.exit || p.exit.last >= today()),
    );
  }
  go(n: number) {
    if (this.busy()) return;
    this.dialog.set(null);
    this.open.set(false);
    this.error.set("");
    if (this.role === "hr" && n === 0) {
      this.day.set(today());
      this.month.set(today().slice(0, 7));
    }
    this.tab.set(n);
    window.scrollTo(0, 0);
  }
  api(path: string, v?: Row): Promise<Row> {
    return firstValueFrom(
      this.http.request<Row>(
        v ? (path === "workspace" ? "PUT" : "POST") : "GET",
        "/api/" + path,
        { body: v },
      ),
    );
  }
  async load() {
    let me = await this.api("me");
    if (me.role === "hr") this.workspace.set(await this.api("workspace"));
    this.me.set(me);
    return me.role;
  }
  async run(fn: () => Promise<unknown>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    this.message.set("");
    try {
      await fn();
    } catch (e) {
      this.error.set(
        e instanceof HttpErrorResponse
          ? typeof e.error === "string"
            ? e.error
            : "Service unavailable. Try refreshing."
          : e instanceof Error
            ? e.message
            : "Try again.",
      );
    } finally {
      this.busy.set(false);
    }
  }
  async logout() {
    await this.run(async () => {
      await this.api("logout", {});
      location.replace("/");
    });
  }
  refresh() {
    return this.run(async () => {
      if ((await this.load()) !== location.pathname.slice(1))
        location.replace("/");
    });
  }
  saved() {
    this.dialog.set(null);
    this.message.set("Changes saved");
    setTimeout(() => this.message.set(""), 2400);
  }
  workflow(v: Row) {
    return this.run(async () => {
      const target = this.role === "hr" ? this.workspace : this.me;
      target.set(
        await this.api("people", { ...v, revision: target().revision }),
      );
      this.saved();
    });
  }
  act(v: Row, after?: () => void) {
    return this.run(async () => {
      this.me.set(
        await this.api("action", { ...v, revision: this.me().revision }),
      );
      this.saved();
      after?.();
    });
  }
  save(msg: string, update: (data: Row) => void, auto = 0, after?: () => void) {
    return this.run(async () => {
      let { revision, data } = structuredClone(this.workspace());
      update(data);
      data.log.unshift(msg);
      data.events.unshift({
        month: this.month(),
        page: [3, 0, 1, 14, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 2][this.tab()],
        msg,
        auto,
      });
      const result = await this.api("workspace", { revision, data });
      this.workspace.set({ data, revision: result.revision });
      this.saved();
      after?.();
    });
  }
  ask(
    title: string,
    fields: Field[] = [],
    submit = "",
    save: (v: any) => unknown = () => {},
    body = "",
    props: Partial<Prompt> = {},
  ) {
    this.error.set("");
    this.form = new FormGroup<Record<string, FormControl>>(
      Object.fromEntries(
        fields.map((f) => {
          let rules =
            f.optional || f.type === "checkbox"
              ? []
              : [Validators.required, Validators.pattern(/\S/)];
          if (f.type === "number")
            rules.push(Validators.min(f.min), Validators.max(f.max));
          return [
            f.name,
            new FormControl(
              { value: f.value ?? "", disabled: !!f.locked },
              rules,
            ),
          ];
        }),
      ),
    );
    this.dialog.set({ title, fields, submit, save, body, ...props });
  }
  submit() {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.error.set("Check the required fields.");
      return;
    }
    this.error.set("");
    this.dialog()?.save(this.form.getRawValue());
  }
  paper(t: string, body: string) {
    this.ask(t, [], "", undefined, body, { paper: true });
  }
  certificate(p: Row, m: Row, j: number) {
    if (m.score === 100)
      this.paper(
        "Certificate of completion",
        [
          p.name,
          p.role + " · " + p.id,
          m.title,
          "Score 100% · " + (m.exam || m.course),
          "Record " + p.id + "-" + (j < 0 ? "ROLE" : "T" + (j + 1)),
        ].join("\n"),
      );
  }
  assign(train = false) {
    const people: Row[] = this.role === "hr" ? this.active : this.me().team;
    if (!people.length)
      return this.ask(
        "No employees",
        [],
        "",
        undefined,
        "No eligible employees in this team.",
      );
    const fields = [
      select(
        "i",
        "Employee",
        people.map((p) => p.id + " · " + p.name),
        "",
      ),
      field("title", train ? "Programme title" : "Task", "text", "", {
        limit: train ? 100 : 120,
      }),
      field("due", "Due date", "date", "", { min: today() }),
    ];
    if (train)
      fields.push(
        field("content", "Lesson", "textarea", "", { limit: 900 }),
        field("question", "Knowledge check", "text", "", { limit: 200 }),
        field("a", "Option A"),
        field("b", "Option B"),
        select("key", "Correct answer", ["A", "B"], ""),
      );
    const label = train ? "Assign training" : "Assign task";
    this.ask(label, fields, label, (v) => {
      const person = people.find((p) => p.id === v.i.split(" ")[0])!;
      const payload = {
        ...v,
        i: person.i,
        action: train ? "train" : "assign",
        key: v.key === "A" ? "1" : "2",
      };
      if (this.role === "manager") return this.act(payload);
      if (train)
        return this.run(async () => {
          this.workspace.set(
            await this.api("train", {
              ...payload,
              revision: this.workspace().revision,
            }),
          );
          this.saved();
        });
      return this.save("Assigned " + v.title + " to " + person.name, (d) => {
        const p = d.people[person.i];
        p.work.push({ title: v.title, due: v.due, reports: [], done: false });
        p.notices = ["New task · " + v.title, ...(p.notices || [])].slice(
          0,
          30,
        );
      });
    });
  }
}
