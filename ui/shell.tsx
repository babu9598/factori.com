import {
  Fragment,
  ReactNode,
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";
import {
  useWorkspace,
  Field,
  state as s,
  today,
  dateLabel,
  staffId,
} from "./state";
function Control({ f }: { f: Field }) {
  const props = {
    name: f.name,
    disabled: f.locked,
    defaultValue: f.value ?? "",
    required: !f.optional,
  };
  return (
    <label className={f.type === "checkbox" ? "check" : ""}>
      {f.label}
      {f.type === "select" ? (
        <select {...props}>
          <option value="" disabled>
            Select
          </option>
          {f.choices?.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
      ) : f.type === "textarea" ? (
        <textarea {...props} maxLength={f.limit || 8000} />
      ) : f.type === "checkbox" ? (
        <input
          name={f.name}
          type="checkbox"
          defaultChecked={!!f.value}
          disabled={f.locked}
        />
      ) : (
        <input
          {...props}
          type={f.type || "text"}
          min={f.min}
          max={f.max}
          maxLength={f.limit || 100}
        />
      )}
    </label>
  );
}
function Search() {
  const [q, set] = useState("");
  const entries = s.labels.map((label, i) => ({ label, run: () => s.go(i) }));
  s.data.people.forEach((p: any, i: number) =>
    entries.push({
      label:
        p.name +
        " · " +
        p.role +
        " · " +
        (p.stage === 4 ? staffId(i) : "Candidate"),
      run: () => {
        s.go(p.stage === 4 ? 10 : 1);
        requestAnimationFrame(() => {
          const input =
            document.querySelector<HTMLInputElement>(".data-list input");
          if (input) {
            input.value = p.name;
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
        });
      },
    }),
  );
  return (
    <>
      <input
        id="lookupInput"
        type="search"
        placeholder="Search people or pages"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div id="results">
        {entries
          .filter((a) => a.label.toLowerCase().includes(q.toLowerCase()))
          .map((a, i) => (
            <button key={i} onClick={a.run}>
              {a.label}
            </button>
          ))}
      </div>
    </>
  );
}
function Modal() {
  const d = s.dialog()!;
  const dialog = useRef<HTMLDialogElement>(null);
  const lines = d.body.split("\n");
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector<HTMLElement>("input,textarea,select")?.focus();
    return () => el.close();
  }, [d]);
  return (
    <dialog ref={dialog} onCancel={() => s.dialog.set(null)}>
      <div className="row">
        <h2>{d.title}</h2>
        <button aria-label="Close" onClick={() => s.dialog.set(null)}>
          Close
        </button>
      </div>
      {d.link === "search" ? (
        <Search />
      ) : d.paper ? (
        <>
          <article className="paper">
            <div className="mast">
              factori.com <span>PEOPLE OPERATIONS</span>
            </div>
            {d.title === "Certificate of completion" ? (
              <div className="award">
                <div className="seal">★</div>
                <h3>{d.title}</h3>
                <p>Presented to</p>
                <strong>{lines[0]}</strong>
                <p>{lines[1]}</p>
                <p>For successfully completing</p>
                <b>{lines[2]}</b>
                <p>{lines[3]}</p>
                <small>{lines[4]}</small>
              </div>
            ) : (
              <>
                <h3>{d.title}</h3>
                <div className="prose">{d.body}</div>
              </>
            )}
            <div className="stamp">
              Bengaluru / Independent demo · Sample only
            </div>
          </article>
          <button className="primary" onClick={() => window.print()}>
            Print / Save PDF
          </button>
        </>
      ) : (
        <>
          {d.body && <p className="detail">{d.body}</p>}
          {d.link && (
            <textarea
              readOnly
              value={d.link}
              onClick={(e) => e.currentTarget.select()}
            />
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (s.busy() || !d.submit) return;
              const values = new FormData(event.currentTarget),
                result: Record<string, unknown> = {};
              for (const f of d.fields) {
                const v = f.locked ? f.value : values.get(f.name);
                if (
                  !f.optional &&
                  f.type !== "checkbox" &&
                  !String(v ?? "").trim()
                )
                  return s.error.set("Check the required fields.");
                result[f.name] =
                  f.type === "checkbox"
                    ? values.has(f.name)
                    : f.type === "number"
                      ? Number(v)
                      : v;
              }
              s.error.set("");
              d.save(result);
            }}
          >
            {d.fields.map((f) => (
              <Control f={f} key={f.name} />
            ))}
            {s.error() && <p role="alert">{s.error()}</p>}
            <div className="buttons">
              {d.submit && (
                <button className="primary" disabled={s.busy()}>
                  {d.submit}
                </button>
              )}
              {d.extra && (
                <button type="button" onClick={() => d.extra?.run()}>
                  {d.extra.label}
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </dialog>
  );
}
const lookup = () =>
  s.ask("Search workspace", [], "", undefined, "", { link: "search" });
export function Shell({ children }: { children: ReactNode }) {
  useWorkspace();
  const d = s.dialog();
  const name =
    s.me().person?.name ||
    s.me().managerName ||
    {
      hr: "HR Admin",
      manager: "Team manager",
      ceo: "Executive office",
      employee: "Employee",
    }[s.role];
  const date = dateLabel(today());
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") s.open.set(false);
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        s.role === "hr" &&
        !s.dialog()
      ) {
        e.preventDefault();
        lookup();
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  return (
    <>
      <div
        className={["workspace", s.open() ? "open" : ""]
          .filter(Boolean)
          .join(" ")}
      >
        <aside>
          <div className="logo">
            {" "}
            fact
            <svg
              viewBox="0 0 20 20"
              stroke="currentColor"
              fill="none"
              width="18"
              height="18"
              aria-label="o"
            >
              <circle cx="10" cy="10" r="9" />
              <ellipse cx="10" cy="10" rx="4.5" ry="9" />
              <path d="M1 10h18M3 5q7 3 14 0M3 15q7-3 14 0" />
            </svg>
            ri
            <span>.com</span>
            <i />
          </div>
          <nav aria-label="Workspace">
            {s.labels.map((l: any, $index: number) => {
              return (
                <Fragment key={$index}>
                  {$index === 0 ||
                  (s.role === "hr" && [1, 6, 13].includes($index)) ? (
                    <>
                      <small>
                        {
                          [
                            "Workspace",
                            "Talent",
                            "",
                            "",
                            "",
                            "",
                            "Operations",
                            "",
                            "",
                            "",
                            "",
                            "",
                            "",
                            "Reports",
                          ][$index]
                        }
                      </small>
                    </>
                  ) : null}
                  <button
                    className={s.tab() === $index ? "active" : ""}
                    onClick={() => {
                      s.go($index);
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path
                        d={
                          [
                            "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
                            "M3 7h18v13H3z M8 7V4h8v3 M3 12h18",
                            "M5 20v-3a5 5 0 0 1 10 0v3 M10 4a3 3 0 1 0 .1 0 M19 6v6m-3-3h6",
                            "M3 20v-4a5 5 0 0 1 10 0v4M8 3a3 3 0 1 0 .1 0M16 9h6m-3-3v6",
                            "M2 8l10-5 10 5-10 5z M6 11v6l6 3 6-3v-6",
                            "M5 4h14v16H5z M8 12l3 3 5-6",
                            "M12 3a9 9 0 1 0 .1 0 M12 7v5l4 2",
                            "M3 5h18v14H3z M12 9a3 3 0 1 0 .1 0",
                            "M3 20V4 M3 20h18 M6 15l5-6 3 3 6-7",
                            "M3 6l2 2 3-4 M11 6h10 M3 15l2 2 3-4 M11 15h10",
                            "M5 3h10l4 4v14H5z M9 11h6 M9 15h6",
                            "M12 2L4 5v7q0 6 8 10 8-4 8-10V5z M8 11l3 3 5-6",
                            "M11 3H4v18h7 M9 12h12l-4-4 M21 12l-4 4",
                            "M14 2L4 14h7l-1 8 10-13h-7z",
                            "M3 6h18M3 12h18M3 18h12",
                          ][$index]
                        }
                      />
                    </svg>
                    {l}{" "}
                  </button>
                </Fragment>
              );
            })}
          </nav>
          <footer>{s.role.toUpperCase()} · Demo v3.0.0</footer>
        </aside>
        <div
          className="shade"
          onClick={() => {
            s.open.set(false);
          }}
        />
        <header>
          <button
            id="toggle"
            aria-label="Toggle sidebar"
            onClick={() => {
              s.open.set(!s.open());
            }}
          >
            {" "}
            ☰{" "}
          </button>
          <span className="trail">
            People operations{" / "}
            <b>{s.label}</b>
          </span>
          {s.role === "hr" ? (
            <>
              <button
                aria-label="Search workspace"
                className="search"
                onClick={() => {
                  lookup();
                }}
              >
                {" "}
                Search <span>people or pages　Ctrl K</span>
              </button>
            </>
          ) : (
            <>
              <small>{date}</small>
            </>
          )}
          <button
            aria-label="Refresh"
            title="Refresh"
            onClick={() => {
              s.refresh();
            }}
          >
            ↻
          </button>
          <b className="who">{name}</b>
          <button
            onClick={() => {
              s.logout();
            }}
          >
            Sign out
          </button>
        </header>
        {s.busy() ? (
          <>
            <progress />
          </>
        ) : null}
        <main inert={s.busy()}>
          {s.error() && !s.dialog() ? (
            <>
              <p role="alert">{s.error()}</p>
            </>
          ) : null}
          {s.message() ? (
            <>
              <div role="status" className="toast">
                {s.message()}
              </div>
            </>
          ) : null}
          {children}
        </main>
      </div>
      {d && <Modal key={d.title + "-" + d.submit} />}
    </>
  );
}
