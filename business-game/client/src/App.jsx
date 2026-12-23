import { useEffect, useState } from "react";

/** Build-time: fetch-client.sh replaces this with the full client from .parts */
export default function App() {
  const [msg] = useState("Client sources are assembled at build from business-game/client/src/.parts/");
  useEffect(() => {
    console.warn("[business-game] App.jsx is the pre-assemble stub.");
  }, []);
  return (
    <main style={{ padding: 24, color: "#fff", background: "#081326", minHeight: "100vh", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ margin: "0 0 8px" }}>City Empire</h1>
      <p style={{ opacity: 0.85 }}>{msg}</p>
    </main>
  );
}
