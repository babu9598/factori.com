import { lazy, Suspense, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { state as s, useWorkspace } from "./state";
import { Shell } from "./shell";
import "./app.scss";
const dashboards = {
  hr: lazy(() => import("./hr")),
  ceo: lazy(() => import("./ceo")),
  manager: lazy(() => import("./manager")),
  employee: lazy(() => import("./employee")),
};
const Apply = lazy(() => import("./apply"));
function Login({ hash }: { hash: string }) {
  const invite = hash.match(/^#activate\/((?:mgr)?fc\d+)\/([a-f0-9]{64})$/);
  const [show, toggle] = useState(false);
  return (
    <div className="login">
      <form
        id="auth"
        onSubmit={(event) => {
          event.preventDefault();
          if (hash !== location.hash) return;
          const data = new FormData(event.currentTarget);
          s.run(async () => {
            const response = await s.api(invite ? "activate" : "login", {
              username: invite?.[1] ?? data.get("username"),
              password: data.get("password"),
              code: invite?.[2],
            });
            location.replace("/" + response.role);
          });
        }}
      >
        <div className="logo">
          factori<span>.com</span>
          <i />
        </div>
        <h1>{invite ? "Activate account" : "Sign in"}</h1>
        <p>
          {invite
            ? "Create a password of at least 12 characters."
            : "Use your People Operations account."}
        </p>
        <label>
          Username
          <input
            autoComplete="username"
            name="username"
            defaultValue={invite?.[1]}
            readOnly={!!invite}
            placeholder="Enter username"
            required
          />
        </label>
        <label>
          {invite ? "Create password" : "Password"}
          <input
            name="password"
            autoComplete={invite ? "new-password" : "current-password"}
            type={show ? "text" : "password"}
            required
            minLength={invite ? 12 : 1}
            maxLength={128}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => toggle(e.target.checked)}
          />
          Show password
        </label>
        {s.error() && <p role="alert">{s.error()}</p>}
        <button className="primary" disabled={s.busy()}>
          {invite ? "Activate and sign in" : "Continue"}
        </button>
        <small>For access, contact your HR administrator.</small>
      </form>
      {!invite && (
        <a className="applyLink" href="/apply">
          Apply for a role →
        </a>
      )}
      <small>Independent interview demo · Fictional data only · v3.1.0</small>
    </div>
  );
}
function App() {
  useWorkspace();
  const [hash, setHash] = useState(location.hash);
  const [ready, setReady] = useState(false);
  const apply = location.pathname === "/apply";
  useEffect(() => {
    const update = () => {
      s.error.set("");
      setHash(location.hash);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener("hashchange", update);
    window.addEventListener("pageshow", restore);
    if (!apply && !hash.startsWith("#activate/"))
      s.run(async () => {
        if (location.pathname === "/" && !(await s.api("session")).signedIn)
          return;
        const role = await s.load();
        history.replaceState(null, "", "/" + role);
      }).finally(() => setReady(true));
    else setReady(true);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("pageshow", restore);
    };
  }, [apply, hash]);
  if (apply) return <Apply key={hash} code={hash.slice(1)} />;
  if (!ready) return <progress />;
  if (!s.role || hash.startsWith("#activate/"))
    return <Login key={hash} hash={hash} />;
  const Dashboard = dashboards[s.role];
  return (
    <Shell>
      <Dashboard />
    </Shell>
  );
}
createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<progress />}>
    <App />
  </Suspense>,
);
