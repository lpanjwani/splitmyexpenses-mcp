import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import App from "./App.jsx";
import { Message, SignIn, Upload } from "./pages.jsx";
import "./style.css";

// The Worker embeds this on every page it serves; the static "/" has none and shows the landing page.
const data = JSON.parse(document.getElementById("page")?.textContent ?? "null");
const Page = { signin: SignIn, upload: Upload, message: Message }[data?.page] ?? App;

createRoot(document.getElementById("root")).render(<Page {...data} />);
