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
