export function Brand({ href }) {
  return (
    <a className="brand" href={href}>
      <i aria-hidden="true" />
      SplitMyExpenses <small>MCP</small>
    </a>
  );
}

export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <Brand href="/" />
        <p>Unofficial connector, not affiliated with SplitMyExpenses.</p>
        <a href="https://app.splitmyexpenses.com">Open SplitMyExpenses</a>
      </div>
    </footer>
  );
}
