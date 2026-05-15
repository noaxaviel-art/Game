import React, { useState } from "react";
import "@/App.css";
import Game from "@/Game";

function App() {
  const [started, setStarted] = useState(false);

  return (
    <div className="app-root">
      {!started ? (
        <div className="menu" data-testid="main-menu">
          <h1 className="title">
            <span className="title-glitch" data-text="WASTELAND">WASTELAND</span>
            <span className="title-sub">RAIDER</span>
          </h1>
          <p className="tagline">
            Survive the waves. Defeat the bosses. Drive the wasteland.
          </p>

          <div className="controls-grid">
            <div className="kbd-row"><kbd>↑ ↓ ← →</kbd><span>Move</span></div>
            <div className="kbd-row"><kbd>SPACE</kbd><span>Shoot</span></div>
            <div className="kbd-row"><kbd>SHIFT</kbd><span>Enter / Exit car</span></div>
            <div className="kbd-row"><kbd>E</kbd><span>Talk to NPC</span></div>
            <div className="kbd-row"><kbd>1-6</kbd><span>Switch weapon</span></div>
            <div className="kbd-row"><kbd>P</kbd><span>Pause</span></div>
            <div className="kbd-row"><kbd>F</kbd><span>Fullscreen</span></div>
            <div className="kbd-row"><kbd>M</kbd><span>Mute</span></div>
            <div className="kbd-row"><kbd>ALT</kbd><span>Free the cursor (hold)</span></div>
            <div className="kbd-row coop-hint"><kbd>2P</kbd><span>Plug a 2nd gamepad to join</span></div>
          </div>

          <button
            data-testid="start-button"
            className="start-btn"
            onClick={() => setStarted(true)}
          >
            ▶ START GAME
          </button>
          <p className="hint">Click the game area to focus, then play.</p>
        </div>
      ) : (
        <Game onExitToMenu={() => setStarted(false)} />
      )}
    </div>
  );
}

export default App;
