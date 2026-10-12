import { useNavigate } from "react-router-dom";
import "./Match.css"

function Match() {
    const navigate = useNavigate();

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
                <button className="control-button" onClick={() => navigate("/")}>CONCEDE</button>
                <button className="control-button">Next Phase</button>
                <button className="control-button">Match Log</button>
            </div>
        </div>
    );
}

export default Match;