import { useRef, useState } from "react";
import { Brand, Footer } from "./shared.jsx";
import { shrink } from "./shrink.js";

const MARKS = {
  done: "M7 12.5l3.2 3.2L17 9",
  failed: "M8.5 8.5l7 7m0-7l-7 7",
};

/** A tick or cross for a finished file, a spinning ring while it is going. The row text says the same. */
function Mark({ state }) {
  return (
    <svg className={`mark ${state}`} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      {MARKS[state] && <path d={MARKS[state]} />}
    </svg>
  );
}

/** The hero panel of the landing page, holding a heading and one white card. */
function Panel({ label, title, muted, intro, children }) {
  return (
    <div className="page">
      <div className="hero">
        <nav className="wrap">
          <Brand href="/" />
        </nav>
        <main className={`wrap panel${children ? "" : " solo"}`}>
          <header>
            {label && <p className="eyebrow">{label}</p>}
            <h1>
              {title} <span>{muted}</span>
            </h1>
            <p>{intro}</p>
          </header>
          {children}
        </main>
      </div>
      <Footer />
    </div>
  );
}

export function SignIn({ client, host, action, error }) {
  return (
    <Panel
      title="Connect your"
      muted="SplitMyExpenses account"
      intro={
        <>
          <b>{client}</b> ({host}) wants to read and edit your expenses.
        </>
      }
    >
      <form className="card" method="post" action={action}>
        <h2>Sign in</h2>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <label>
          Email <input name="email" type="email" required autoComplete="username" />
        </label>
        <label>
          Password <input name="password" type="password" required autoComplete="current-password" />
        </label>
        <button className="btn dark">Authorize</button>
        <p className="fine">
          Your credentials are stored encrypted and used only to sign in to SplitMyExpenses for you. Google-only
          accounts: set a password in SplitMyExpenses first.
        </p>
      </form>
    </Panel>
  );
}

export function Upload({ max, next }) {
  const slot = useRef(next);
  const [files, setFiles] = useState([]);
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(e) {
    e.preventDefault();
    const form = e.target;
    setBusy(true);
    setStatus("");
    const start = rows.length;
    let done = 0;
    for (const [n, file] of files.entries()) {
      const note = (text, state) =>
        setRows((all) => Object.assign([...all], { [start + n]: { state, text: `${file.name}: ${text}` } }));
      note("uploading", "busy");
      try {
        const body = await shrink(file);
        // a converted photo is a JPEG: name it one, so nothing downstream takes it for HEIC
        const name =
          body !== file && body.type === "image/jpeg" ? file.name.replace(/\.[^.]*$/, "") + ".jpg" : file.name;
        const r = await fetch(`${location.pathname}/${slot.current}?name=${encodeURIComponent(name)}`, {
          method: "PUT",
          headers: { "content-type": body.type },
          body,
        });
        if (!r.ok) throw new Error(await r.text());
        slot.current++;
        done++;
        note("uploaded", "done");
      } catch (err) {
        note(`failed, ${err.message}`, "failed");
      }
    }
    setStatus(`${done} of ${files.length} uploaded.`);
    form.reset();
    setFiles([]);
    setBusy(false);
  }

  return (
    <Panel
      title="Upload your"
      muted="receipts"
      intro={`Up to ${max} images or PDFs, 25MB each. This private link lasts one hour. When you are done, go back to your chat.`}
    >
      <form className="card" onSubmit={upload}>
        <label className="drop">
          <strong>{files.length ? `${files.length} selected` : "Choose files"}</strong>
          <span className="fine">or drop them here</span>
          <input
            type="file"
            multiple
            disabled={busy}
            accept="image/*,.heic,.heif,application/pdf"
            onChange={(e) => setFiles([...e.target.files])}
          />
        </label>
        <button className="btn dark" disabled={busy || !files.length}>
          {busy ? "Uploading" : "Upload"}
        </button>
        <p role="status">{status}</p>
        {rows.length > 0 && (
          <ul className="files">
            {rows.map((row, n) => (
              <li key={n}>
                <Mark state={row.state} />
                <span>{row.text}</span>
              </li>
            ))}
          </ul>
        )}
      </form>
    </Panel>
  );
}

export function Message({ label, heading, detail }) {
  return <Panel label={label} title={heading} intro={detail} />;
}
