import { useEffect, useState } from "react";

/** Temporary UI stub. Replace with the full game client under business-game/client/src/. */
export default function App() {
  const [msg] = useState("Game UI stub — commit the full client under business-game/client/src/.");
  useEffect(() => {
    console.warn("[business-game] App.jsx is still the temporary stub.");
  }, []);
  return (
    <main style={{ padding: 24, color: "#fff", background: "#081326", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ margin: "0 0 8px" }}>City Empire</h1>
      <p style={{ opacity: 0.85 }}>{msg}</p>
    </main>
  );
}
