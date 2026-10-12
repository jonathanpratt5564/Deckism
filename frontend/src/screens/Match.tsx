import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Match.css"

function Match() {
    const navigate = useNavigate();
    const [showConcedeDialog, setShowConcedeDialog] = useState(false);
    const [matchEnded, setMatchEnded] = useState(false);

    if (matchEnded) {
        return (
            <main className="match-end-screen">
                <section className="match-end-card">
                    <p className="match-end-label">MATCH ENDED</p>
                    <h1>YOU CONCEDED</h1>
                    <p>The opponent wins this match.</p>
                    <button className="end-primary" onClick={() => navigate("/lobbies")}>RETURN TO LOBBIES</button>
                    <button className="back-button" onClick={() => setMatchEnded(false)}>VIEW BOARD</button>
                </section>
            </main>
        );
    }

    return (
        <div className="match">
            {/* Opponnent's side */}
            <div className="player-head">
                <div className="who">
                    <div className="avatar">OP</div>
                <div>
                <div className="name">Opponent</div>
                <div className="sub">Hand 4 , Deck 41</div>
                </div>
                </div>
                <div className="life">
                    <span className="sub">Life</span>
                    <div className="pips">
                        {[1,1,1,1,1,0,0].map((on, i) => (
                            <span key={i} className={"pip op" + (on ? "" : " off")} />
                        ))}
                    </div>
                </div>
            </div>
            {/* Opponent Field */}
            <div className="field">
                <div className="row-label">Energy Line</div>
                <div className="cards">
                     <div className="slot energy" /><div className="slot energy" /><div className="slot energy" /><div className="slot empty" />
                </div>
                <div className="row-label">Front Line</div>
                <div className="cards">
                    <div className="slot front" /><div className="slot empty" /><div className="slot empty" /><div className="slot empty" />
                </div>
            </div>
            {/*Phase Progressions */}
            <div className="phase-rail">
                <span className="phase">Start</span>
                <span className="phase">Movement</span>
                <span className="phase">Main</span>
                <span className="phase">Attack</span>
                <span className="phase">End</span>
                <span className="phase turn">Your Turn</span>
            </div>
            {/* Player Field */}
            <div className="field">
                <div className="row-label">Front Line</div>
                <div className="cards">
                     <div className="slot front" /><div className="slot front" /><div className="slot empty" /><div className="slot empty" />
                </div>
                <div className="row-label">Energy Line</div>
                <div className="cards">
                    <div className="slot energy" /><div className="slot energy" /><div className="slot energy" /><div className="slot empty" />
                </div>
            </div>
            {/* Player's side */}
            <div className="player-head bottom">
                <div className="life">
                    <span className="sub">Life</span>
                    <div className="pips">
                        {[1,1,1,1,1,0,0].map((on, i) => (
                            <span key={i} className={"pip you" + (on ? "" : " off")} />
                        ))}
                    </div>
                </div>
                <div className="resources">
                    <span className="chip">Energy +3</span>
                    <span className="chip">AP 2/3</span>
                </div>
            </div>
            {/* Player Hand */}
            <div className="hand">
                <div className="card" />
                <div className="card" />
                <div className="card" />
                <div className="card" />
            </div>
            {/* Controls */}
            <div className="controls">
                <button className="control-button concede-button" onClick={() => setShowConcedeDialog(true)}>CONCEDE</button>
                <button className="control-button">Next Phase</button>
                <button className="control-button">Match Log</button>
            </div>
            {showConcedeDialog && (
                <div className="concede-overlay" role="dialog" aria-modal="true" aria-labelledby="concede-title">
                    <section className="concede-dialog">
                        <p className="match-end-label">CONFIRM CONCEDE</p>
                        <h2 id="concede-title">Concede this match?</h2>
                        <p>You will lose the match and return to the lobby menu.</p>
                        <div className="concede-actions">
                            <button className="concede-confirm" onClick={() => setMatchEnded(true)}>CONCEDE MATCH</button>
                            <button className="control-button" onClick={() => setShowConcedeDialog(false)}>CANCEL</button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}

export default Match;
