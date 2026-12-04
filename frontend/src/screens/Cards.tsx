import { Link } from "react-router-dom";
import CardBrowser from "../components/CardBrowser";
import "./Cards.css";

export default function Cards() {
    return (
        <main className="cards-screen">
            <Link className="back-link" to="/">← Home</Link>
            <h1>Cards</h1>
            <CardBrowser />
        </main>
    );
}
