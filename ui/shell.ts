import {
  Component,
  inject,
  HostListener,
  ElementRef,
  viewChild,
  effect,
} from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { ReactiveFormsModule } from "@angular/forms";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { State, today, dateLabel } from "./state";
@Component({
  imports: [RouterOutlet, ReactiveFormsModule, MatProgressBarModule],
  templateUrl: "./shell.html",
})
export class Shell {
  s = inject(State);
  date = dateLabel(today());
  modal = viewChild.required<ElementRef<HTMLDialogElement>>("popup");
  constructor() {
    effect(() => {
      let d = this.s.dialog(),
        el = this.modal().nativeElement;
      if (!d) el.close();
      else {
        if (!el.open) el.showModal();
        el.scrollTop = 0;
        setTimeout(() =>
          el.querySelector<HTMLElement>("input,textarea,select")?.focus(),
        );
      }
    });
  }
  get name() {
    return (
      this.s.me().person?.name ||
      this.s.me().managerName ||
      {
        hr: "HR Admin",
        manager: "Team manager",
        ceo: "Executive office",
        employee: "Employee",
      }[this.s.role]
    );
  }
  @HostListener("window:pageshow", ["$event"]) persist(e: PageTransitionEvent) {
    if (e.persisted) location.reload();
  }
  @HostListener("document:keydown", ["$event"]) keys(e: KeyboardEvent) {
    if (e.key === "Escape") this.s.open.set(false);
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "k" &&
      this.s.role === "hr" &&
      !this.s.dialog()
    ) {
      e.preventDefault();
      this.lookup();
    }
  }
  lookup() {
    this.s.ask("Search workspace", [], "", undefined, "", { link: "search" });
  }
  matches(q: string) {
    const entries = this.s.labels.map((label, i) => ({
      label,
      run: () => this.s.go(i),
    }));
    return entries
      .concat(
        this.s.data.people.map((p: any, i: number) => ({
          label:
            p.name +
            " · " +
            p.role +
            " · " +
            (p.stage === 4 ? "FC" + (1001 + i) : "Candidate"),
          run: () => {
            this.s.go(p.stage === 4 ? 10 : 1);
            setTimeout(() => {
              let input =
                document.querySelector<HTMLInputElement>("data-list input");
              if (input) {
                input.value = p.name;
                input.dispatchEvent(new Event("input"));
              }
            });
          },
        })),
      )
      .filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  }
  print() {
    window.print();
  }
}
