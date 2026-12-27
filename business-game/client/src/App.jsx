export default function App() {
  return (
    <main style={{padding:24,fontFamily:"system-ui",background:"#0b1b32",color:"#f4f6fb",minHeight:"100vh"}}>
      <h1>Prompt Foundry</h1>
      <p>Game UI needs restore from last good commit. On your machine run:</p>
      <pre style={{background:"#10223b",padding:12,borderRadius:8,overflow:"auto"}}>{`git fetch origin\ngit checkout 6b81239e8a23f81b09ffd086da00ed4482b32586 -- business-game/client/src/App.jsx\ngit add business-game/client/src/App.jsx\ngit commit -m "RESTORE App.jsx"\ngit push origin main`}</pre>
      <p><a style={{color:"#f0bd67"}} href="https://github.com/ersharaddubey/Prompt-Foundry/blob/6b81239e8a23f81b09ffd086da00ed4482b32586/business-game/client/src/App.jsx">Open good App.jsx on GitHub</a> — copy full file and replace on main if needed.</p>
    </main>
  );
}
