import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { apiFetch, cardImageUrl } from "../lib/api";
import type { Card } from "../../../shared/src/card";
import type { Deck } from "../../../shared/src/deck";
import { cards, cardsById } from "../../../shared/src/cards/index";
import { RANK_TIERS } from "../../../shared/src/rankTiers";
import CardImage from "../components/CardImage";
import MatchHistory, {
  type MatchHistoryItem,
} from "../components/MatchHistory";
import "./Account.css";

type HoveredCard = { card: Card; anchor: HTMLElement };

function CardHoverPreview({ hovered }: { hovered: HoveredCard }) {
  const rect = hovered.anchor.getBoundingClientRect();
  const previewWidth = 184;
  const placeLeft = rect.right + 12 + previewWidth > window.innerWidth;
  const left = placeLeft
    ? Math.max(12, rect.left - previewWidth - 12)
    : rect.right + 12;
  const top = Math.min(Math.max(12, rect.top), Math.max(12, window.innerHeight - 280));

  return createPortal(
    <div
      className="account-card-hover-preview"
      role="tooltip"
      aria-label={`${hovered.card.name} preview`}
      style={{ top, left }}
    >
      <CardImage card={hovered.card} />
      <div className="account-card-hover-meta">
        <strong>{hovered.card.name}</strong>
        <span>{hovered.card.id}</span>
      </div>
    </div>,
    document.body,
  );
}

//avatar cosmetic returned by the server
type AvatarCosmetic = {
  id: number | string;
  name: string;
  image_url: string;
};

type Statistics = {
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  mostUsedDeckId?: string | null;
};

function isStatistics(value: unknown): value is Statistics {
  return (
    typeof value === "object" &&
    value !== null &&
    "matchesPlayed" in value &&
    typeof value.matchesPlayed === "number" &&
    "wins" in value &&
    typeof value.wins === "number" &&
    "losses" in value &&
    typeof value.losses === "number" &&
    "winRate" in value &&
    typeof value.winRate === "number"
  );
}

type ProfileResponse = {
  username: string;
  description: string | null;
  avatar: AvatarCosmetic | null;
  avatar_id: number | string | null;
  banner: AvatarCosmetic | null;
  banner_id: number | string | null;
  favorite_card_id: string | null;
  favorite_deck_id: string | null;
  showcase_card_ids: string[];
  ranked_points: number | null;
  rank: {
    tier: number | null;
    name: string | null;
    imageUrl: string;
    gamesPlayed: number;
    placementGamesRemaining: number;
  };
  is_public: boolean;
};

function Account() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [draftName, setDraftName] = useState(displayName);
  const [description, setDescription] = useState("");
  const [draftDescription, setDraftDescription] = useState(description);
  const [isEditing, setIsEditing] = useState(false);
  const [avatarId, setAvatarId] = useState<ProfileResponse["avatar_id"]>(null);
  const [avatar, setAvatar] = useState<AvatarCosmetic | null>(null);
  const [banner, setBanner] = useState<AvatarCosmetic | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [isChangingVisibility, setIsChangingVisibility] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [decks, setDecks] = useState<Deck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState("overall");
  const [isProfilePublic, setIsProfilePublic] = useState(true);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryItem[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [rank, setRank] = useState<ProfileResponse["rank"] | null>(null);
  const [rankedPoints, setRankedPoints] = useState<number | null>(null);
  const viewingDeckStatistics = selectedDeckId !== "overall";
  const [favoriteCardId, setFavoriteCardId] = useState<string | null>(null);
  const [favoriteDeckId, setFavoriteDeckId] = useState<string | null>(null);
  const [draftFavoriteCardId, setDraftFavoriteCardId] = useState("");
  const [draftFavoriteDeckId, setDraftFavoriteDeckId] = useState("");
  const [showcaseCardIds, setShowcaseCardIds] = useState<string[]>([]);
  const [draftShowcaseCardIds, setDraftShowcaseCardIds] = useState<string[]>([]);
  const [favoriteCardOpen, setFavoriteCardOpen] = useState(false);
  const [favoriteCardQuery, setFavoriteCardQuery] = useState("");
  const [hoveredFavoriteCard, setHoveredFavoriteCard] = useState<HoveredCard | null>(null);
  const [hoveredShowcaseCard, setHoveredShowcaseCard] = useState<HoveredCard | null>(null);
  const favoriteCardPickerRef = useRef<HTMLDivElement | null>(null);
  const favoriteCard = favoriteCardId ? cardsById[favoriteCardId] : undefined;
  const favoriteDeck = decks.find((deck) => deck.id === favoriteDeckId);
  const mostUsedDeck = statistics?.mostUsedDeckId
    ? (decks.find((deck) => deck.id === statistics.mostUsedDeckId)?.name ??
      "Unknown deck")
    : "No completed matches";
  const hasShowcase = favoriteCardId !== null || favoriteDeckId !== null;
  const rankTierFloor = rank?.tier ? (rank.tier - 1) * 100 : null;
  const nextRankThreshold =
    rank?.tier && rank.tier < RANK_TIERS.length ? rank.tier * 100 : null;
  const pointsIntoTier =
    rankedPoints !== null && rankTierFloor !== null
      ? Math.max(0, rankedPoints - rankTierFloor)
      : null;
  const nextRankName =
    rank?.tier && rank.tier < RANK_TIERS.length
      ? RANK_TIERS[rank.tier].name
      : null;
  const featuredDeckCards = useMemo(
    () => showcaseCardIds.map((cardId) => cardsById[cardId]).filter(Boolean),
    [showcaseCardIds],
  );
  const draftFeaturedDeck = decks.find((deck) => deck.id === draftFavoriteDeckId);
  const draftDeckCardIds = [...new Set(draftFeaturedDeck?.cards.map((entry) => entry.cardId) ?? [])]
    .filter((cardId) => cardsById[cardId]);
  const filteredFavoriteCards = useMemo(() => {
    const q = favoriteCardQuery.trim().toLowerCase();
    const matches = q
      ? cards.filter(
          (card) =>
            card.name.toLowerCase().includes(q) ||
            card.id.toLowerCase().includes(q),
        )
      : cards;
    return matches.slice(0, 120);
  }, [favoriteCardQuery]);

  useEffect(() => {
    if (!favoriteCardOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        favoriteCardPickerRef.current &&
        !favoriteCardPickerRef.current.contains(event.target as Node)
      ) {
        setFavoriteCardOpen(false);
        setHoveredFavoriteCard(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [favoriteCardOpen]);

  useEffect(() => {
    let isCurrent = true;

    async function loadProfile() {
      try {
        //Ask server for the profile and the user's available avatars.
        const response = await apiFetch("/profile");
        const profile: ProfileResponse = await response.json();
        if (!isCurrent) return;

        const name = profile.username ?? "";
        const bio = profile.description ?? "";
        setDisplayName(name);
        setDraftName(name);
        setDescription(bio);
        setDraftDescription(bio);
        setAvatarId(profile.avatar_id);
        setAvatar(profile.avatar);
        setBanner(profile.banner);
        setRank(profile.rank ?? null);
        setRankedPoints(profile.ranked_points ?? null);
        setIsProfilePublic(profile.is_public !== false);
        setFavoriteCardId(profile.favorite_card_id ?? null);
        setFavoriteDeckId(profile.favorite_deck_id ?? null);
        setDraftFavoriteCardId(profile.favorite_card_id ?? "");
        setDraftFavoriteDeckId(profile.favorite_deck_id ?? "");
        setShowcaseCardIds(profile.showcase_card_ids ?? []);
        setDraftShowcaseCardIds(profile.showcase_card_ids ?? []);
      } catch (error) {
        console.error("Could not load account profile:", error);
      } finally {
        if (isCurrent) setIsProfileLoading(false);
      }
    }

    void loadProfile();
    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadMatchHistory() {
      try {
        const response = await apiFetch("/profile/match-history?limit=100", {
          signal: controller.signal,
        });
        const result: { matches?: MatchHistoryItem[] } = await response.json();
        if (!controller.signal.aborted) setMatchHistory(result.matches ?? []);
      } catch {
        if (!controller.signal.aborted) setMatchHistory([]);
      }
    }
    void loadMatchHistory();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadStatistics() {
      try {
        const query =
          selectedDeckId === "overall"
            ? ""
            : `?deckId=${encodeURIComponent(selectedDeckId)}`;
        const response = await apiFetch(`/profile/statistics${query}`, {
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!controller.signal.aborted)
          setStatistics(isStatistics(result) ? result : null);
      } catch {
        if (!controller.signal.aborted) setStatistics(null);
      }
    }
    void loadStatistics();
    return () => controller.abort();
  }, [selectedDeckId]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDecks() {
      try {
        const response = await apiFetch("/decks", {
          signal: controller.signal,
        });
        const result: { decks?: Deck[] } = await response.json();
        if (controller.signal.aborted) return;
        const savedDecks = result.decks ?? [];
        setDecks(savedDecks);
        setSelectedDeckId((current) =>
          current === "overall" ||
          savedDecks.some((deck) => deck.id === current)
            ? current
            : "overall",
        );
      } catch (error) {
        // Deck statistics are supplementary; the profile remains usable if they cannot load.
        if (!controller.signal.aborted) setDecks([]);
      }
    }

    void loadDecks();
    return () => controller.abort();
  }, []);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setSaveError("");

    try {
      //Send the edited fields to the authenticated server for saving
      await apiFetch("/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: draftName.trim(),
          description: draftDescription.trim(),
          avatarId,
          bannerId: banner?.id ?? null,
          favoriteCardId: draftFavoriteCardId || null,
          favoriteDeckId: draftFavoriteDeckId || null,
          showcaseCardIds: draftShowcaseCardIds,
          isPublic: isProfilePublic,
        }),
      });

      setDisplayName(draftName.trim());
      setDescription(draftDescription.trim());
      setFavoriteCardId(draftFavoriteCardId || null);
      setFavoriteDeckId(draftFavoriteDeckId || null);
      setShowcaseCardIds(draftShowcaseCardIds);
      setIsEditing(false);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save profile.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function cancelEditing() {
    //Restore the last saved values if the user cancels their edits.
    setDraftName(displayName);
    setDraftDescription(description);
    setDraftFavoriteCardId(favoriteCardId ?? "");
    setDraftFavoriteDeckId(favoriteDeckId ?? "");
    setDraftShowcaseCardIds(showcaseCardIds);
    setIsEditing(false);
  }

  if (isProfileLoading) {
    return (
      <main className="account-screen">
        <p className="account-profile-loading">Loading profile...</p>
      </main>
    );
  }

  async function changeProfileVisibility() {
    const nextVisibility = !isProfilePublic;
    setIsChangingVisibility(true);
    setSaveError("");
    try {
      await apiFetch("/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: displayName,
          description,
          avatarId,
          bannerId: banner?.id ?? null,
          favoriteCardId,
          favoriteDeckId,
          showcaseCardIds,
          isPublic: nextVisibility,
        }),
      });
      setIsProfilePublic(nextVisibility);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Could not change profile visibility.",
      );
    } finally {
      setIsChangingVisibility(false);
    }
  }

  return (
    <main className="account-screen">
      <div className="account-content">
        <section className="account-card">
          <div className="account-banner" aria-hidden="true">
            {banner && (
              <img
                className="banner-img"
                src={banner.image_url}
                alt=""
              />
            )}
          </div>
          <aside className="account-profile-aside portrait-only">
            <div className="account-avatar">
              {avatar?.image_url ? (
                <img src={avatar.image_url} alt="Profile avatar" />
              ) : (
                <div className="avatar-placeholder" />
              )}
            </div>
          </aside>
          <div className="account-details">
            <div className="account-heading">
              <div className="account-identity">
                <h1>{displayName || "User"}</h1>
                {rank && (
                  <div className="account-rank" aria-label={rank.name ? `Rank: ${rank.name}` : `Unranked, ${rank.gamesPlayed} of 5 placement games played`}>
                    {rank.imageUrl && <img src={rank.imageUrl} alt={rank.name ? "" : "Unranked"} />}
                    <div className="account-rank-info">
                      {rank.name ? (
                        <>
                          <div className="account-rank-title"><strong>{rank.name}</strong><small>Tier {rank.tier}</small></div>
                          {rankedPoints !== null && nextRankThreshold !== null && pointsIntoTier !== null && nextRankName ? (
                            <div className="account-rank-progress">
                              <div className="account-rank-progress-labels">
                                <small>{Math.max(0, nextRankThreshold - rankedPoints)} RP to {nextRankName}</small>
                                <small>{rankedPoints.toLocaleString()} / {nextRankThreshold.toLocaleString()} RP</small>
                              </div>
                              <div className="account-rank-progress-track" role="progressbar" aria-label={`Progress to ${nextRankName}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pointsIntoTier)}>
                                <div style={{ width: `${Math.min(100, pointsIntoTier)}%` }} />
                              </div>
                            </div>
                          ) : rankedPoints !== null ? (
                            <small>{rankedPoints.toLocaleString()} RP · Highest tier</small>
                          ) : null}
                        </>
                      ) : <small>{rank.gamesPlayed}/5 placement games</small>}
                    </div>
                  </div>
                )}
              </div>
              {!isEditing && (
                <div className="account-heading-actions">
                  <button
                    className="account-edit-button"
                    type="button"
                    onClick={() => setIsEditing(true)}
                  >
                    EDIT PROFILE
                  </button>
                </div>
              )}
            </div>
            {description && <p className="account-subtitle">{description}</p>}
            {!isEditing && (
              <div className="account-profile-tools">
                <button
                  className="account-tool-button"
                  type="button"
                  onClick={() => navigate("/inventory")}
                >
                  COSMETICS
                </button>
                <button
                  className="account-tool-button"
                  type="button"
                  aria-pressed={isProfilePublic}
                  disabled={isChangingVisibility}
                  onClick={() => void changeProfileVisibility()}
                >
                  PROFILE:{" "}
                  {isChangingVisibility
                    ? "LOADING..."
                    : isProfilePublic
                      ? "PUBLIC"
                      : "PRIVATE"}
                </button>
                <p className="profile-visibility-note">
                  {isProfilePublic
                    ? "Your profile can appear in player search."
                    : "Your profile is hidden from other players."}
                </p>
                {saveError && <p className="account-error">{saveError}</p>}
              </div>
            )}
            {isEditing && (
              <form className="account-form" onSubmit={saveProfile}>
                <label htmlFor="display-name">DISPLAY NAME</label>
                <input
                  id="display-name"
                  value={draftName}
                  required
                  minLength={3}
                  maxLength={15}
                  pattern="[A-Za-z0-9_]{3,15}"
                  title="Use 3–15 letters, numbers, or underscores."
                  aria-describedby="display-name-help"
                  onChange={(event) => setDraftName(event.target.value)}
                />
                <p id="display-name-help">
                  Use 3–15 letters, numbers, or underscores.
                </p>
                <label htmlFor="profile-description">PROFILE DESCRIPTION</label>
                <textarea
                  id="profile-description"
                  value={draftDescription}
                  maxLength={160}
                  rows={3}
                  onChange={(event) => setDraftDescription(event.target.value)}
                />
                <label htmlFor="favorite-card">FAVORITE CARD</label>
                <div
                  className="favorite-card-picker"
                  ref={favoriteCardPickerRef}
                  onMouseLeave={() => setHoveredFavoriteCard(null)}
                >
                  <button
                    id="favorite-card"
                    type="button"
                    className="favorite-card-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={favoriteCardOpen}
                    onClick={() => {
                      setFavoriteCardOpen((open) => !open);
                      setHoveredFavoriteCard(null);
                    }}
                  >
                    <span>
                      {draftFavoriteCardId && cardsById[draftFavoriteCardId]
                        ? `${cardsById[draftFavoriteCardId].name} (${draftFavoriteCardId})`
                        : "No favorite card"}
                    </span>
                    <span aria-hidden="true">▾</span>
                  </button>
                  {favoriteCardOpen && (
                    <div className="favorite-card-dropdown">
                      <input
                        type="search"
                        aria-label="Search favorite card"
                        placeholder="Search card name or ID..."
                        value={favoriteCardQuery}
                        onChange={(event) => setFavoriteCardQuery(event.target.value)}
                      />
                      <ul
                        role="listbox"
                        aria-label="Favorite card options"
                        className="favorite-card-options"
                      >
                        <li role="option" aria-selected={draftFavoriteCardId === ""}>
                          <button
                            type="button"
                            className={draftFavoriteCardId === "" ? "selected" : ""}
                            onMouseEnter={() => setHoveredFavoriteCard(null)}
                            onFocus={() => setHoveredFavoriteCard(null)}
                            onClick={() => {
                              setDraftFavoriteCardId("");
                              setFavoriteCardOpen(false);
                              setHoveredFavoriteCard(null);
                            }}
                          >
                            No favorite card
                          </button>
                        </li>
                        {filteredFavoriteCards.map((card) => (
                          <li key={card.id} role="option" aria-selected={draftFavoriteCardId === card.id}>
                            <button
                              type="button"
                              className={draftFavoriteCardId === card.id ? "selected" : ""}
                              onMouseEnter={(event) => setHoveredFavoriteCard({ card, anchor: event.currentTarget })}
                              onFocus={(event) => setHoveredFavoriteCard({ card, anchor: event.currentTarget })}
                              onClick={() => {
                                setDraftFavoriteCardId(card.id);
                                setFavoriteCardOpen(false);
                                setHoveredFavoriteCard(null);
                              }}
                            >
                              <span>{card.name}</span>
                              <small>{card.id}</small>
                            </button>
                          </li>
                        ))}
                      </ul>
                      {hoveredFavoriteCard && <CardHoverPreview hovered={hoveredFavoriteCard} />}
                    </div>
                  )}
                </div>
                <label htmlFor="favorite-deck">FAVORITE DECK</label>
                <select
                  id="favorite-deck"
                  value={draftFavoriteDeckId}
                  onChange={(event) =>
                    {
                      setDraftFavoriteDeckId(event.target.value);
                      setDraftShowcaseCardIds([]);
                      setHoveredShowcaseCard(null);
                    }
                  }
                >
                  <option value="">No favorite deck</option>
                  {decks.map((deck) => (
                    <option key={deck.id} value={deck.id}>
                      {deck.name}
                    </option>
                  ))}
                </select>
                <fieldset
                  className="showcase-card-picker"
                  disabled={!draftFeaturedDeck}
                  onMouseLeave={() => setHoveredShowcaseCard(null)}
                >
                  <legend>SHOWCASE CARDS (UP TO 3)</legend>
                  {!draftFeaturedDeck ? (
                    <p>Choose a featured deck first.</p>
                  ) : draftDeckCardIds.length === 0 ? (
                    <p>This deck has no cards to showcase.</p>
                  ) : (
                    draftDeckCardIds.map((cardId) => {
                      const card = cardsById[cardId];
                      const selected = draftShowcaseCardIds.includes(cardId);
                      return (
                        <label
                          key={cardId}
                          onMouseEnter={(event) => setHoveredShowcaseCard({ card, anchor: event.currentTarget })}
                          onFocus={(event) => setHoveredShowcaseCard({ card, anchor: event.currentTarget })}
                          onBlur={() => setHoveredShowcaseCard(null)}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={!selected && draftShowcaseCardIds.length >= 3}
                            onChange={() => setDraftShowcaseCardIds((current) =>
                              selected ? current.filter((id) => id !== cardId) : [...current, cardId],
                            )}
                          />
                          {card.name}
                        </label>
                      );
                    })
                  )}
                  {hoveredShowcaseCard && <CardHoverPreview hovered={hoveredShowcaseCard} />}
                </fieldset>
                {saveError && <p className="account-error">{saveError}</p>}
                <div className="account-form-actions">
                  <button
                    className="account-save"
                    type="submit"
                    disabled={isSaving}
                  >
                    {isSaving ? "SAVING..." : "SAVE"}
                  </button>
                  <button
                    className="account-cancel"
                    type="button"
                    onClick={cancelEditing}
                  >
                    CANCEL
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
        {hasShowcase && (
          <section
            className="account-display-case"
            aria-label="Profile display case"
          >
            {banner && (
              <img
                className="banner-img"
                src={banner.image_url}
                alt=""
                aria-hidden="true"
              />
            )}
            <div className="favorite-card-area">
              <div
                className="favorite-card-slot"
                data-card-color={favoriteCard?.color ?? undefined}
                aria-label="Favorite card slot"
              >
                {favoriteCard?.imageUrl ? (
                  <div className="favorite-card-content">
                    <img src={cardImageUrl(favoriteCard.id)} alt={favoriteCard.name} />
                    <p className="favorite-card-name">{favoriteCard.name}</p>
                  </div>
                ) : (
                  <span>{favoriteCard?.name ?? "No favorite card"}</span>
                )}
              </div>
            </div>
            <h2 className="showcase-title">SHOWCASE</h2>
            <div className="favorite-deck-area">
              <div
                className="favorite-deck-slot"
                aria-label="Favorite deck slot"
              >
                {featuredDeckCards.length > 0 ? (
                  <div className="favorite-deck-content">
                    <div
                      className="favorite-deck-cards"
                      aria-label={`${favoriteDeck?.name} featured cards`}
                    >
                      {featuredDeckCards.map((card, index) =>
                        card.imageUrl ? (
                          <img
                            key={`${card.id}-${index}`}
                            src={cardImageUrl(card.id)}
                            alt={card.name}
                          />
                        ) : (
                          <span key={`${card.id}-${index}`}>{card.name}</span>
                        ),
                      )}
                    </div>
                    <p className="favorite-deck-name">{favoriteDeck?.name}</p>
                    {favoriteDeck && <button className="view-showcase-deck" type="button" onClick={() => navigate(`/decks/${favoriteDeck.id}/view`)}>VIEW DECK</button>}
                  </div>
                ) : (
                  (favoriteDeck?.name ?? "No favorite deck")
                )}
              </div>
            </div>
          </section>
        )}
        <section
          className="account-statistics"
          aria-labelledby="statistics-title"
        >
          <div className="statistics-heading">
            <h2 id="statistics-title">
              {viewingDeckStatistics ? "DECK STATISTICS" : "STATISTICS"}
            </h2>
            <select
              aria-label="Select deck statistics"
              value={selectedDeckId}
              onChange={(event) => setSelectedDeckId(event.target.value)}
            >
              <option value="overall">Overall statistics</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </div>
          <dl className="statistics-grid">
            <div>
              <dt>MATCHES PLAYED</dt>
              <dd>{statistics?.matchesPlayed ?? "—"}</dd>
            </div>
            <div>
              <dt>WIN RATE</dt>
              <dd>{statistics ? `${statistics.winRate}%` : "—"}</dd>
            </div>
            <div>
              <dt>WINS</dt>
              <dd>{statistics?.wins ?? "—"}</dd>
            </div>
            <div>
              <dt>LOSSES</dt>
              <dd>{statistics?.losses ?? "—"}</dd>
            </div>
            <div>
              <dt>MOST USED DECK</dt>
              <dd>{statistics ? mostUsedDeck : "—"}</dd>
            </div>
          </dl>
        </section>
        <section
          className="account-match-history"
          aria-labelledby="match-history-title"
        >
          <h2 id="match-history-title">MATCH HISTORY</h2>
          <MatchHistory matches={matchHistory} />
        </section>
      </div>
      <button
        className="account-home"
        type="button"
        onClick={isEditing ? cancelEditing : () => navigate("/")}
        disabled={isEditing && isSaving}
      >
        {isEditing ? "PROFILE" : "HOME"}
      </button>
    </main>
  );
}

export default Account;
