import {
  Component,
  inject,
  provideZonelessChangeDetection,
  signal,
} from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import {
  HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from "@angular/common/http";
import { catchError, throwError } from "rxjs";
import {
  ActivatedRoute,
  RouterOutlet,
  provideRouter,
  CanActivateFn,
  Routes,
} from "@angular/router";
import { APP_BASE_HREF } from "@angular/common";
import {
  FormControl,
  FormGroup,
  Validators,
  ReactiveFormsModule,
} from "@angular/forms";
import { MatButtonModule } from "@angular/material/button";
import { State, menus, Role } from "./state";
const session: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((e) => {
      if (
        e.status === 401 &&
        location.pathname !== "/" &&
        !request.url.endsWith("/login")
      )
        location.replace("/");
      return throwError(() => e);
    }),
  );
const guard: CanActivateFn = async (route) => {
  const s = inject(State);
  const landing = route.routeConfig?.path === "";
  if (landing && route.fragment?.startsWith("activate/")) return true;
  try {
    if (landing && !(await s.api("session")).signedIn) return true;
    const role = await s.load();
    return role === route.routeConfig?.path || s.router.parseUrl("/" + role);
  } catch {
    if (!landing) s.error.set("Session unavailable. Please sign in again.");
    return landing || s.router.parseUrl("/");
  }
};
@Component({
  imports: [ReactiveFormsModule, MatButtonModule],
  template: ` <div class="login">
    <form id="auth" [formGroup]="form" (ngSubmit)="submit()">
      <div class="logo">factori<span>.com</span><i></i></div>
      <h1>{{ invite ? "Activate account" : "Sign in" }}</h1>
      <p>
        {{
          invite
            ? "Create a password of at least 12 characters."
            : "Use your People Operations account."
        }}
      </p>
      <label
        >Username<input
          autocomplete="username"
          name="username"
          formControlName="username"
          [readOnly]="!!invite"
          placeholder="Enter username"
          required
      /></label>
      <label
        >{{ invite ? "Create password" : "Password" }}<input
          [autocomplete]="invite ? 'new-password' : 'current-password'"
          name="password"
          [type]="show() ? 'text' : 'password'"
          formControlName="password"
          maxlength="128"
          required
      /></label>
      <label class="check"
        ><input type="checkbox" (change)="show.set(!show())" />Show
        password</label
      >
      @if (s.error()) {
        <p role="alert">{{ s.error() }}</p>
      }
      <button mat-flat-button [disabled]="s.busy()">
        {{ invite ? "Activate and sign in" : "Continue" }}
      </button>
      <small>For access, contact your HR administrator.</small>
    </form>
    @if (!invite) {
      <a class="applyLink" href="/apply">Apply for a role →</a>
    }
    <small>Independent interview demo · Fictional data only · v2.1.1</small>
  </div>`,
})
class Login {
  s = inject(State);
  show = signal(false);
  invite = location.hash.match(/^#activate\/((?:mgr)?fc\d+)\/([a-f0-9]{64})$/);
  form = new FormGroup({
    username: new FormControl(this.invite?.[1] || "", Validators.required),
    password: new FormControl("", [
      Validators.required,
      Validators.minLength(this.invite ? 12 : 1),
    ]),
  });
  constructor() {
    // Angular can reuse this component when an invitation changes only the fragment.
    inject(ActivatedRoute).fragment.subscribe(fragment => {
      const next = fragment?.match(/^activate\/((?:mgr)?fc\d+)\/([a-f0-9]{64})$/) ?? null;
      if (this.invite?.[2] === next?.[2] && this.invite?.[1] === next?.[1]) return;
      this.invite = next;
      this.show.set(false);
      this.s.error.set("");
      this.form.controls.password.setValidators([Validators.required, Validators.minLength(next ? 12 : 1)]);
      this.form.reset({username: next?.[1] || "", password: ""});
    });
  }
  submit() {
    if (this.invite && location.hash.slice(1) !== "activate/"+this.invite[1]+"/"+this.invite[2])
      return this.s.error.set("Reopen your latest activation link.");
    if (this.form.invalid)
      return this.s.error.set("Check your username and password.");
    this.s.run(async () => {
      const result = await this.s.api(this.invite ? "activate" : "login", {
        ...this.form.value,
        username: this.invite?.[1] ?? this.form.value.username,
        code: this.invite?.[2],
      });
      await this.s.router.navigateByUrl("/" + result.role, {
        replaceUrl: true,
      });
    });
  }
}
const routes: Routes = [
  {
    path: "apply",
    loadComponent: () => import("./apply").then((m) => m.Apply),
  },
  { path: "", pathMatch: "full", component: Login, canActivate: [guard] },
  ...Object.keys(menus).map((path) => ({
    path,
    canActivate: [guard],
    loadComponent: () => import("./shell").then((m) => m.Shell),
    children: [
      {
        path: "",
        loadComponent: {
          hr: () => import("./hr").then((m) => m.HR),
          employee: () => import("./employee").then((m) => m.Employee),
          manager: () => import("./manager").then((m) => m.Manager),
          ceo: () => import("./ceo").then((m) => m.CEO),
        }[path as Role],
      },
    ],
  })),
  { path: "**", redirectTo: "" },
];
@Component({
  selector: "people-app",
  imports: [RouterOutlet],
  template: "<router-outlet/>",
})
class App {}
bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    { provide: APP_BASE_HREF, useValue: "/" },
    provideHttpClient(withInterceptors([session])),
    provideRouter(routes),
  ],
});
