import { slugFromHash } from "../lib/hash";

const SEEN_KEY = "board-lit";

// The rows are <details>, so they open and close without this script. It keeps the URL in step.
function setUpBoard(board: HTMLElement) {
  const rows = new Map<string, HTMLDetailsElement>();

  for (const li of board.querySelectorAll<HTMLElement>("li[data-slug]")) {
    const slug = li.dataset.slug!;
    const row = li.querySelector("details")!;
    rows.set(slug, row);
    // The click comes before the row toggles, so an open row is about to close.
    row.querySelector("summary")!.addEventListener("click", () => {
      const url = row.open ? location.pathname + location.search : `#${slug}`;
      history.replaceState(null, "", url);
    });
  }

  const fromHash = slugFromHash(location.hash, [...rows.keys()]);
  if (fromHash) rows.get(fromHash)!.open = true;

  window.addEventListener("board:open", (event) => {
    const { slug } = (event as CustomEvent<{ slug: string }>).detail;
    const row = rows.get(slug);
    if (!row) return;
    row.open = true;
    history.replaceState(null, "", `#${slug}`);
    const motion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.parentElement?.scrollIntoView({
      block: "nearest",
      behavior: motion ? "auto" : "smooth",
    });
  });
}

// The rows light up on the first visit of a session only.
function lightUpOnce(board: HTMLElement) {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return;
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    return;
  }
  board.classList.add("lighting");
}

const board = document.querySelector<HTMLElement>("[data-board]");
if (board) {
  setUpBoard(board);
  lightUpOnce(board);
}
