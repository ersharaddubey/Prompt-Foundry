import { useEffect, useState } from "react";

/**
 * Temporary stub until full City-Empire client is committed.
 * Run from repo root (with the zip extracted):
 *   cp /path/to/City-Empire-main/client/src/{App.jsx,board.css,style.css,main.jsx} business-game/client/src/
 *   git add business-game/client/src && git commit -m "chore(business-game): full City-Empire client" && git push
 */
export default function App() {
  const [msg] = useState("City Empire client not fully synced yet. Push client/src from the City-Empire zip.");
  useEffect(() => {
    console.warn("[City Empire] App.jsx is still the temporary stub.");
  }, []);
  return (
    <main style={{ padding: 24, color: "#fff", background: "#081326", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ margin: "0 0 8px" }}>City Empire</h1>
      <p style={{ opacity: 0.85 }}>{msg}</p>
    </main>
  );
}
