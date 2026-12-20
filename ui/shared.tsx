import { useState } from "react";
import { Entry, stages } from "./records";
export function Grid({
  title,
  columns,
  rows,
  directory,
  people,
}: {
  title: string;
  columns: string[];
  rows: Entry[];
  directory?: boolean;
  people?: boolean;
}) {
  const [query, search] = useState(""),
    [page, go] = useState(0),
    [size, resize] = useState(8),
    [order, sort] = useState(-1),
    [descending, reverse] = useState(false);
  const list = rows.filter((r) =>
    r.cells.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (order >= 0)
    list.sort(
      (a, b) =>
        String(a.cells[order]).localeCompare(String(b.cells[order]), "en", {
          numeric: true,
        }) * (descending ? -1 : 1),
    );
  const pages = Math.ceil(list.length / size),
    index = Math.max(0, Math.min(page, pages - 1));
  const actions = rows.some((r) => r.actions.length);
  return (
    <div className="data-list">
      <section>
        <div className="row">
          <h2>
            {title} <small>{list.length}</small>
          </h2>
          <input
            type="search"
            id={directory ? "directory" : undefined}
            aria-label={"Search " + title}
            placeholder="Search records"
            value={query}
            onInput={(e) => {
              search(e.currentTarget.value);
              go(0);
            }}
          />
        </div>
        <div className="scroll" id={directory ? "records" : undefined}>
          <table>
            <thead>
              <tr>
                {columns.map((h, i) => (
                  <th key={i}>
                    <button
                      className="link"
                      onClick={() => {
                        reverse(order === i && !descending);
                        sort(i);
                        go(0);
                      }}
                    >
                      {h} {order === i ? (descending ? "↓" : "↑") : ""}
                    </button>
                  </th>
                ))}
                {actions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {list.slice(index * size, (index + 1) * size).map((r, i) => (
                <tr key={i}>
                  {r.cells.map((c, j) => (
                    <td key={j}>
                      {people && j === 0 && (
                        <span className="avatar">
                          {String(c)
                            .split(" · ")[0]
                            .split(" ")
                            .map((a) => a[0])
                            .join("")
                            .slice(0, 2)}
                        </span>
                      )}
                      <span>{c ?? "—"}</span>
                    </td>
                  ))}
                  {actions && (
                    <td>
                      <div className="buttons">
                        {r.actions.map((a, k) => (
                          <button
                            key={k}
                            className={
                              a.label === "Assigned" ? "assigned" : undefined
                            }
                            title={
                              a.label === "Assigned"
                                ? "Change reporting manager"
                                : undefined
                            }
                            onClick={() => a.run()}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {!list.length && (
                <tr>
                  <td colSpan={columns.length + 1}>No matching records</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {list.length > 8 && (
          <div className="pager">
            <select
              aria-label="Rows per page"
              value={size}
              onChange={(e) => {
                resize(+e.target.value);
                go(0);
              }}
            >
              {[8, 16, 32].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <button disabled={!index} onClick={() => go(index - 1)}>
              Previous
            </button>
            {index + 1} / {pages}
            <button disabled={index + 1 >= pages} onClick={() => go(index + 1)}>
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
export function Stats({
  items,
  pick,
  clickable,
}: {
  items: any[][];
  pick?: (index: number) => void;
  clickable?: boolean;
}) {
  return (
    <div className="stats">
      {items.map(([label, value, note], i) => (
        <div key={i}>
          <span>{label}</span>
          <strong>{value}</strong>
          <small>{note}</small>
          {clickable && (
            <button
              className="cover"
              aria-label={"Open " + label}
              onClick={() => pick?.(i)}
            />
          )}
        </div>
      ))}
    </div>
  );
}
const colors = ["#164494", "#367be1", "#87b9ff", "#edb640", "#159880"];
export function Pipeline({
  counts,
  details,
  selectStage,
  caption = "Open candidates by stage",
}: {
  counts: number[];
  details?: boolean;
  selectStage?: (index: number) => void;
  caption?: string;
}) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="pipeline-chart">
      <section>
        <div className="row">
          <h2>Hiring pipeline</h2>
          {details && (
            <button className="link" onClick={() => selectStage?.(-1)}>
              Hiring →
            </button>
          )}
        </div>
        <p>{caption}</p>
        {details ? (
          <div className="pipe">
            {counts.map((x, i) => (
              <i key={i} style={{ flex: x, background: colors[i] }} />
            ))}
          </div>
        ) : null}
        <div className={details ? "" : "bars"}>
          {counts.map((x, i) =>
            details ? (
              <div className="row rule" key={i}>
                <span>
                  <i className="dot" style={{ background: colors[i] }} />
                  <button className="link" onClick={() => selectStage?.(i)}>
                    {stages[i]}
                  </button>
                </span>
                <b>
                  {x} <small>{Math.round((x * 100) / total)}%</small>
                </b>
              </div>
            ) : (
              <div key={i}>
                <b>{x}</b>
                <i
                  style={{
                    height: (80 * x) / Math.max(1, ...counts) + "%",
                    background: colors[i],
                  }}
                />
                <small>
                  {stages[i]} · {Math.round((x * 100) / total)}%
                </small>
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
}
