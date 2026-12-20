import { Component, inject, signal } from "@angular/core";
import {
  ReactiveFormsModule,
  FormGroup,
  FormControl,
  Validators,
} from "@angular/forms";
import { State, money, Row } from "./state";
import { calendar } from "./flows";
@Component({
  imports: [ReactiveFormsModule],
  template: ` <div class="apply">
    <section>
      <div class="row">
        <div class="logo">factori<span>.com</span><i></i></div>
        <a href="/">Staff sign in</a>
      </div>
      <p>Independent HRMS demo · Fictional applications only</p>
    </section>
    <section>
      @if (!code) {
        <h1>Apply for a role</h1>
        <p>
          Practice this workflow with invented details. No application is sent
          to an employer.
        </p>
        <form [formGroup]="form" (ngSubmit)="submit()" ngNativeValidate>
          <label
            >Role<select formControlName="role" name="role">
              @for (j of jobs; track j) {
                <option>{{ j }}</option>
              }
            </select></label
          >
          <p>
            Skills reviewed ·
            {{ criteria[jobs.indexOf(form.value.role || "")] }}
          </p>
          <label
            >Fictional full name<input
              formControlName="name"
              name="name"
              maxlength="60"
              minlength="2"
              required
          /></label>
          <label
            >Sample résumé text<textarea
              rows="5"
              formControlName="cv"
              name="cv"
              maxlength="2500"
              required
            ></textarea>
          </label>
          <label class="check"
            ><input type="checkbox" formControlName="sample" required />I am
            using fictional information only.</label
          >
          <button class="primary" [disabled]="s.busy()">
            Submit application
          </button>
        </form>
      } @else if (record(); as p) {
        <div class="row">
          <h1>{{ p.role }}</h1>
          <button (click)="update()">Refresh status</button>
        </div>
        <p>{{ p.name }}</p>
        <h2>
          {{
            p.closed
              ? "Application closed"
              : [
                  "Application received",
                  "Screened",
                  "Interview scheduled",
                  "Offer review",
                  "Onboarding",
                ][p.stage]
          }}
        </h2>
        @if (!p.closed) {
          @if (p.stage === 2) {
            <p>{{ p.date.replace("T", " ") }} IST · 30 minutes</p>
            <div class="buttons">
              @if (!p.confirmed) {
                <button class="primary" (click)="update('confirm')">
                  Confirm interview
                </button>
              } @else {
                <span class="badge">Confirmed</span>
              }
              <button (click)="calendar(p)">Save to calendar</button>
            </div>
          } @else if (p.stage === 3 && p.start) {
            <p>Start date · {{ p.start }}　Annual CTC · {{ money(p.pay) }}</p>
            @if (!p.decision) {
              <div class="buttons">
                <button class="primary" (click)="update('accept')">
                  Accept demo offer</button
                ><button (click)="update('decline')">Decline offer</button>
              </div>
            } @else {
              <p>Offer accepted. HR will prepare your account.</p>
            }
          } @else if (p.stage === 4) {
            <p>
              Use the separate employee activation link from HR to start
              onboarding.
            </p>
          } @else {
            <p>Check back here for the next update from HR.</p>
          }
        }
        <label
          >Private status link · Save for later, valid for 30 days<textarea
            readonly
            #link
            (click)="link.select()"
            [value]="url"
          ></textarea>
        </label>
      }
      @if (s.error()) {
        <p role="alert">{{ s.error() }}</p>
      }
    </section>
  </div>`,
})
export class Apply {
  s = inject(State);
  money = money;
  calendar = calendar;
  record = signal<Row | null>(null);
  jobs = ["Angular Developer", "Full Stack Developer", "HR Executive"];
  criteria = [
    "Angular, TypeScript, RxJS, Git",
    "React, Node.js, SQL, Git",
    "Recruitment, Excel, Payroll, Onboarding",
  ];
  code = location.hash.slice(1);
  url = location.href;
  form = new FormGroup({
    name: new FormControl("", Validators.required),
    role: new FormControl(this.jobs[0]),
    cv: new FormControl("", Validators.required),
    sample: new FormControl(false, Validators.requiredTrue),
  });
  constructor() {
    if (this.code) this.update();
  }
  submit() {
    if (this.form.invalid) return;
    this.s.run(async () => {
      const r = await this.s.api("candidate", {
        action: "apply",
        ...this.form.value,
      });
      this.code = r.code;
      this.url = location.origin + "/apply#" + this.code;
      history.replaceState(null, "", this.url);
      await this.read("status");
    });
  }
  async read(action: string) {
    const p = this.record();
    this.record.set(
      await this.s.api("candidate", {
        code: this.code,
        action,
        date: p?.date,
        pay: p?.pay,
        start: p?.start,
      }),
    );
  }
  update(action = "status") {
    this.s.run(() => this.read(action));
  }
}
