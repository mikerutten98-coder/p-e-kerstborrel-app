"use client";

import { useEffect, useState } from "react";

type Track = {
  title: string;
  artist: string;
};

type GameCookie = {
  seed: string;
  marked: number[];
};

const COOKIE_NAME = "kerstborrel-bingo-v2";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const CARD_SIZE = 5;
const FREE_CELL = 12;
const TRACKS_PER_CARD = CARD_SIZE * CARD_SIZE - 1;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  row.push(field.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function readTracks(csv: string): Track[] {
  const rows = parseCsv(csv.replace(/^\uFEFF/, ""));
  const headers = rows[0]?.map((header) => header.trim().toLocaleLowerCase()) ?? [];
  const titleIndex = headers.indexOf("track name");
  const artistIndex = headers.indexOf("artist name(s)");

  if (titleIndex < 0 || artistIndex < 0) {
    throw new Error("The included playlist is missing its track or artist columns.");
  }

  const tracks = rows.slice(1).flatMap((cells) => {
    const title = cells[titleIndex]?.trim();
    const artist = cells[artistIndex]?.trim().replace(/;/g, ", ");
    return title ? [{ title, artist: artist ?? "" }] : [];
  });
  const unique = new Map<string, Track>();
  tracks.forEach((track) => {
    const key = `${track.title}\u0000${track.artist}`.toLocaleLowerCase();
    if (!unique.has(key)) unique.set(key, track);
  });

  if (unique.size < TRACKS_PER_CARD) {
    throw new Error(`The included playlist needs at least ${TRACKS_PER_CARD} unique tracks.`);
  }
  return [...unique.values()];
}

function createSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readGameCookie(): GameCookie | null {
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return null;

  try {
    const saved = JSON.parse(decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1))) as Partial<GameCookie>;
    if (
      typeof saved.seed !== "string" ||
      !/^[\da-f]{32}$/i.test(saved.seed) ||
      !Array.isArray(saved.marked) ||
      !saved.marked.every(
        (index) =>
          Number.isInteger(index) &&
          index >= 0 &&
          index < CARD_SIZE * CARD_SIZE &&
          index !== FREE_CELL,
      )
    ) {
      return null;
    }
    return { seed: saved.seed, marked: [...new Set(saved.marked)] };
  } catch {
    return null;
  }
}

function saveGameCookie(game: GameCookie): boolean {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(game))}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  const saved = readGameCookie();
  return saved?.seed === game.seed && saved.marked.length === game.marked.length;
}

function seededShuffle<T>(items: T[], seed: string): T[] {
  let state = Number.parseInt(seed.slice(0, 8), 16) >>> 0;
  const random = () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function getBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? "";
}

export default function Home() {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [game, setGame] = useState<GameCookie | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function initializeGame() {
      try {
        const response = await fetch(`${getBasePath()}/kerstborrel-tracks.csv`);
        if (!response.ok) throw new Error("Could not load the included playlist.");

        const playlistTracks = readTracks(await response.text());
        let savedGame = readGameCookie();

        if (!savedGame) {
          savedGame = { seed: createSeed(), marked: [] };
          if (!saveGameCookie(savedGame)) {
            throw new Error("This browser is blocking cookies, so your card cannot be saved.");
          }
        }

        if (!cancelled) {
          setTracks(playlistTracks);
          setGame(savedGame);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the bingo card.",
          );
        }
      }
    }

    void initializeGame();
    return () => {
      cancelled = true;
    };
  }, []);

  const card = tracks && game
    ? seededShuffle(tracks, game.seed).slice(0, TRACKS_PER_CARD)
    : [];
  const cells: (Track | null)[] = [];
  let trackIndex = 0;
  for (let index = 0; index < CARD_SIZE * CARD_SIZE; index += 1) {
    if (index === FREE_CELL) {
      cells.push(null);
    } else {
      cells.push(card[trackIndex] ?? null);
      trackIndex += 1;
    }
  }

  function toggleTrack(index: number) {
    if (!game) return;
    const marked = new Set(game.marked);
    if (marked.has(index)) marked.delete(index);
    else marked.add(index);

    const nextGame = { ...game, marked: [...marked].sort((a, b) => a - b) };
    if (!saveGameCookie(nextGame)) {
      setError("The card changed, but this browser could not save the update in its cookie.");
    } else {
      setError("");
    }
    setGame(nextGame);
  }

  return (
    <main className="game-shell">
      <header className="game-header">
        <p className="game-kicker">KERSTBORREL · MUZIEKBINGO</p>
        <h1>Song Bingo</h1>
        <p className="game-instructions">Tik een nummer aan zodra het wordt afgespeeld.</p>
      </header>

      {error ? (
        <p className="game-error" role="alert">{error}</p>
      ) : !tracks || !game ? (
        <p className="game-loading" role="status">Je bingokaart wordt klaargezet…</p>
      ) : (
        <section className="bingo-card" aria-label="Your personal bingo card">
          <div className="bingo-letters" aria-hidden="true">
            {["B", "I", "N", "G", "O"].map((letter) => <span key={letter}>{letter}</span>)}
          </div>
          <div className="bingo-grid">
            {cells.map((track, index) => {
              if (!track) {
                return (
                  <div className="bingo-square free-square" key="free">
                    <span>VRIJ</span>
                    <span>VAKJE</span>
                  </div>
                );
              }

              const isMarked = game.marked.includes(index);
              return (
                <button
                  type="button"
                  className={`bingo-square track-square${isMarked ? " is-marked" : ""}`}
                  key={`${index}-${track.title}`}
                  aria-label={`${isMarked ? "Vink uit" : "Kruis aan"}: ${track.title}${track.artist ? ` — ${track.artist}` : ""}`}
                  aria-pressed={isMarked}
                  onClick={() => toggleTrack(index)}
                >
                  <span className="track-title">{track.title}</span>
                  {track.artist && <span className="track-artist">{track.artist}</span>}
                  {isMarked && <span className="marked-check" aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </div>
          <p className="card-progress" aria-live="polite">
            {game.marked.length} van de {TRACKS_PER_CARD} nummers aangekruist
          </p>
        </section>
      )}
    </main>
  );
}
