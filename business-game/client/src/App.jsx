import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { Auction, Cards, Trade } from "./Extras.jsx";

// TEMP: full App.jsx is being restored. If you see this, refresh after next commit.
export default function App() {
  return <main style={{padding:24,fontFamily:"system-ui",background:"#101a33",color:"#e8f0ff",minHeight:"100vh"}}>
    <h1>Prompt Foundry</h1>
    <p>Game UI restore in progress. Please wait for the next deploy.</p>
  </main>;
}
