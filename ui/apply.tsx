import { useState, useEffect, Fragment, FormEvent } from "react";
import { useWorkspace, Row, money } from "./state";
import { calendar } from "./flows";
const jobs = ["Angular Developer", "Full Stack Developer", "HR Executive"];
const criteria = [
  "Angular, TypeScript, RxJS, Git",
  "React, Node.js, SQL, Git",
  "Recruitment, Excel, Payroll, Onboarding",
];
export default function Apply({code}:{code:string}) {
  const s = useWorkspace();
  const [role, choose] = useState(jobs[0]);
  const [p, setRecord] = useState<Row | null>(null);
  const url = location.href;
  function update(action = "status") {
    s.run(async () =>
      setRecord(
        await s.api("candidate", {
          action,
          code,
          date: p?.date,
          start: p?.start,
          pay: p?.pay,
        }),
      ),
    );
  }
  useEffect(() => {
    if (code) update();
  }, [code]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    s.run(async () => {
      const result = await s.api("candidate", {
        action: "apply",
        name: data.get("name"),
        cv: data.get("cv"),
        role,
        sample: data.has("sample"),
      });
      location.hash = result.code;
    });
  }
  return (
    <div className="apply">
      <section>
        <div className="row">
          <div className="logo">
            factori
            <span>.com</span>
            <i />
          </div>
          <a href="/">Staff sign in</a>
        </div>
        <p>Independent HRMS demo · Fictional applications only</p>
      </section>
      <section>
        {!code ? (
          <>
            <h1>Apply for a role</h1>
            <p>
              {" "}
              Practice this workflow with invented details. No application is
              sent to an employer.{" "}
            </p>
            <form onSubmit={submit}>
              <label>
                Role
                <select
                  name="role"
                  value={role}
                  onChange={(e) => choose(e.target.value)}
                >
                  {jobs.map((j: any, $index: number) => {
                    return (
                      <Fragment key={$index}>
                        <option>{j}</option>
                      </Fragment>
                    );
                  })}
                </select>
              </label>
              <p> Skills reviewed · {criteria[jobs.indexOf(role || "")]} </p>
              <label>
                Fictional full name
                <input name="name" maxLength={60} minLength={2} required />
              </label>
              <label>
                Sample résumé text
                <textarea rows={5} name="cv" maxLength={2500} required />
              </label>
              <label className="check">
                <input type="checkbox" name="sample" required />I am using
                fictional information only.
              </label>
              <button disabled={s.busy()} className="primary">
                {" "}
                Submit application{" "}
              </button>
            </form>
          </>
        ) : p ? (
          <>
            <div className="row">
              <h1>{p.role}</h1>
              <button
                onClick={() => {
                  update();
                }}
              >
                Refresh status
              </button>
            </div>
            <p>{p.name}</p>
            <h2>
              {" "}
              {p.closed
                ? "Application closed"
                : [
                    "Application received",
                    "Screened",
                    "Interview scheduled",
                    "Offer review",
                    "Onboarding",
                  ][p.stage]}{" "}
            </h2>
            {!p.closed ? (
              <>
                {p.stage === 2 ? (
                  <>
                    <p>{p.date.replace("T", " ")} IST · 30 minutes</p>
                    <div className="buttons">
                      {!p.confirmed ? (
                        <>
                          <button
                            className="primary"
                            onClick={() => {
                              update("confirm");
                            }}
                          >
                            {" "}
                            Confirm interview{" "}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="badge">Confirmed</span>
                        </>
                      )}
                      <button
                        onClick={() => {
                          calendar(p);
                        }}
                      >
                        Save to calendar
                      </button>
                    </div>
                  </>
                ) : p.stage === 3 && p.start ? (
                  <>
                    <p>
                      Start date · {p.start}　Annual CTC · {money(p.pay)}
                    </p>
                    {!p.decision ? (
                      <>
                        <div className="buttons">
                          <button
                            className="primary"
                            onClick={() => {
                              update("accept");
                            }}
                          >
                            {" "}
                            Accept demo offer
                          </button>
                          <button
                            onClick={() => {
                              update("decline");
                            }}
                          >
                            Decline offer
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p>Offer accepted. HR will prepare your account.</p>
                      </>
                    )}
                  </>
                ) : p.stage === 4 ? (
                  <>
                    <p>
                      {" "}
                      Use the separate employee activation link from HR to start
                      onboarding.{" "}
                    </p>
                  </>
                ) : (
                  <>
                    <p>Check back here for the next update from HR.</p>
                  </>
                )}
              </>
            ) : null}
            <label>
              Private status link · Save for later, valid for 30 days
              <textarea
                readOnly
                value={url}
                onClick={($event) => {
                  $event.currentTarget.select();
                }}
              />
            </label>
          </>
        ) : null}
        {s.error() ? (
          <>
            <p role="alert">{s.error()}</p>
          </>
        ) : null}
      </section>
    </div>
  );
}
