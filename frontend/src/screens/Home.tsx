import { useState , useEffect} from 'react'
import { useNavigate } from 'react-router-dom'
import "./Home.css"

const menuItems = [
    { label: "PLAY", path: "/lobbies" },
    { label: "DECKS", path: "/decks" },
    { label: "CARDS", path: "/cards" },
    { label: "COMMUNITY", path: "/community" },
    { label: "PROFILE", path: "/account" },
    { label: "STORE", path: "/store" },
    { label: "SETTINGS", path: "/settings" },
    { label: "LOG OUT", path: "/logout" }
];

function Home({ onLogout } : {onLogout: () => void}) {
    const navigate = useNavigate();
    const [showSplash, setShowSplash] = useState(true);
    const [activeItem, setActiveItem] = useState(0);
    const activeMenuItem = menuItems[activeItem];

    useEffect(() => {
        const timer = setTimeout(() => setShowSplash(false), 2400);
        return () => clearTimeout(timer);
    }, []);
    if (showSplash) {
        return (
               <div className="splash">
                <h1 className="splash-title">DECKISM</h1> 
                </div>
            );
    }

    return (
        <div className="home">
                <div className="stage">
                    {/*replace later with videos*/}
                    <span className="stage-label">{activeMenuItem.label}</span>
                </div>

                <div className="button-bar">
                    {menuItems.map((item, index) => (
                        <button
                            key={item.path}
                            className="nav-button"
                            onMouseEnter={() => setActiveItem(index)}
                            onClick={() => {
                                if (item.label ==="LOG OUT") {
                                    onLogout();
                                    return;
                                }
                                navigate(item.path);
                                }
                            }> {item.label}
                        </button>
                        ))}
                </div>
        </div>
    );
}        

export default Home;