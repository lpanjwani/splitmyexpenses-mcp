import { useEffect, useState } from "react";

const URL_MCP = "https://splitmyexpenses-mcp.lavesh.workers.dev/mcp";

// Every name, amount and message below is made-up example data.
const DEMOS = [
  {
    tab: "Log an expense",
    ask: "Add dinner, AED 119.20, split between me, Sam and Noor.",
    reply: "Done. Dinner is in your group, split three ways.",
    rows: [["You", "39.74"], ["Sam", "39.73"], ["Noor", "39.73"]],
    total: ["Dinner", "AED 119.20"],
  },
  {
    tab: "Read receipts",
    ask: "I uploaded three receipts. Suggest a category for each.",
    reply: "Here are my suggestions. Approve them and I will create the expenses.",
    rows: [["Taxi", "45.00"], ["Groceries", "86.50"], ["Lunch", "62.00"]],
    total: ["3 receipts", "AED 193.50"],
  },
  {
    tab: "Fix a mistake",
    ask: "The taxi was 54, not 45.",
    reply: "Updated. The equal split is recalculated.",
    rows: [["You", "27.00"], ["Sam", "27.00"]],
    total: ["Taxi", "AED 54.00"],
  },
];

const FEATURES = [
  ["Groups and friends", "List your groups with their members, and your friends with balances."],
  ["Expenses", "Create equal or solo expenses, edit the amount, payer or participants, and delete."],
  ["Categories", "Your client looks up the category list and picks one for each expense."],
];

const STEPS = [
  ["Get a private link", "Ask for an upload link. It lasts one hour."],
  ["Drop your receipts", "Up to 50 photos or PDFs, 25MB each. HEIC photos are converted in the browser."],
  ["Approve and attach", "Your client proposes the expenses. After you approve, it creates them and attaches the files."],
];

function CopyButton({ className, children }) {
  const [state, setState] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(URL_MCP);
      setState("Address copied");
    } catch {
      setState("Copy failed");
    }
    setTimeout(() => setState(""), 2000);
  }
  return (
    <button type="button" className={`btn ${className}`} onClick={copy} aria-live="polite">
      {state || children}
    </button>
  );
}

function Demo() {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((i + 1) % DEMOS.length), 5000);
    return () => clearTimeout(t);
  }, [i, held]);
  const d = DEMOS[i];
  return (
    <div onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <div className="tabs" role="group" aria-label="Examples">
        {DEMOS.map((x, n) => (
          <button key={x.tab} type="button" aria-pressed={n === i} onClick={() => (setI(n), setHeld(true))}>
            {x.tab}
          </button>
        ))}
      </div>
      <div className="window">
        <div className="chat" key={i}>
          <p className="me">{d.ask}</p>
          <p className="bot">{d.reply}</p>
        </div>
        <div className="ledger" key={`l${i}`}>
          <p className="eyebrow">Example</p>
          <div className="total">
            <span>{d.total[0]}</span>
            <b>{d.total[1]}</b>
          </div>
          {d.rows.map(([name, amount]) => (
            <div key={name}>
              <span>{name}</span>
              <span>{amount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Heading({ eyebrow, title, muted }) {
  return (
    <header className="heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>
        {title} <span>{muted}</span>
      </h2>
    </header>
  );
}

export default function App() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { threshold: 0.12 },
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div className="hero">
        <nav className="wrap">
          <a className="brand" href="#top">
            <i aria-hidden="true" />
            SplitMyExpenses <small>MCP</small>
          </a>
          <div className="links">
            <a href="#expenses">Expenses</a>
            <a href="#receipts">Receipts</a>
          </div>
          <CopyButton className="light">Copy address</CopyButton>
        </nav>
        <div className="wrap hero-copy" id="top">
          <h1>
            Shared expenses, <span>handled from your AI chat</span>
          </h1>
          <p>An unofficial MCP connector that lets Claude and other clients read and edit your SplitMyExpenses account.</p>
          <div className="actions">
            <CopyButton className="light">Copy connector address</CopyButton>
            <a className="btn ghost" href="#receipts">
              How receipts work
            </a>
          </div>
        </div>
        <div className="wrap">
          <Demo />
        </div>
      </div>

      <p className="clients wrap">
        Setup guides for <b>Claude Desktop</b>, <b>Claude Code</b>, <b>Gemini</b> and <b>OpenAI</b>
      </p>

      <section className="wrap reveal" id="expenses">
        <Heading eyebrow="Expenses" title="Your whole ledger," muted="one message away" />
        <div className="cards">
          {FEATURES.map(([title, text]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap reveal" id="receipts">
        <Heading eyebrow="Receipts" title="Upload the pile," muted="approve the list" />
        <ol className="stage">
          {STEPS.map(([title, text], n) => (
            <li key={title}>
              <span>0{n + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap reveal safety">
        <h3>How your sign-in is handled</h3>
        <p>
          SplitMyExpenses has no token API, so your email and password are stored encrypted and used only to sign in for
          you. Deleting an expense or attachment needs an explicit confirmation. Google-only accounts need to set a
          password in SplitMyExpenses first.
        </p>
      </section>

      <section className="wrap reveal">
        <div className="closing">
          <h2>
            Split the bill. <span>Skip the typing.</span>
          </h2>
          <p>Add the address as a custom connector, then sign in when asked.</p>
          <code>{URL_MCP}</code>
          <CopyButton className="light">Copy address</CopyButton>
        </div>
      </section>

      <footer>
        <div className="wrap">
          <span className="brand">
            <i aria-hidden="true" />
            SplitMyExpenses <small>MCP</small>
          </span>
          <p>Unofficial connector, not affiliated with SplitMyExpenses.</p>
          <a href="https://app.splitmyexpenses.com">Open SplitMyExpenses</a>
        </div>
      </footer>
    </>
  );
}
