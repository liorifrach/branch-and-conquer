import { BUILD_INFO } from "../build-info";
import { view } from "../game/session";
import { VersionWatch, fetchLiveRevision } from "../version/version-watch";

/** How often the page asks the watch whether a check is due. */
const POLL_MS = 30_000;

/**
 * Shows "a new version is available" in the status bar (#816), which stays
 * visible on the main menu and during a match. On the menu it offers Reload;
 * during a match it only says so, so a click can never discard a match, and
 * it never pauses or takes focus. The notice inserts its own elements so the
 * shared layout markup is unchanged.
 */
export function bindVersionNotice(): VersionWatch {
  const notice = document.createElement("div");
  notice.id = "version-notice";
  notice.className = "version-notice";
  notice.setAttribute("role", "status");
  notice.hidden = true;
  notice.innerHTML = `<span id="version-notice-text"></span>
    <button id="version-reload" type="button">Reload</button>
    <button id="version-dismiss" type="button" aria-label="Dismiss new version notice">Dismiss</button>`;
  // Before the control-hint toggle, so that button keeps its place at the
  // right end of the bar.
  const bar = document.querySelector(".statusbar");
  bar?.insertBefore(notice, document.getElementById("toggle-control-hint"));
  const text = notice.querySelector<HTMLElement>("#version-notice-text")!;
  const reload = notice.querySelector<HTMLButtonElement>("#version-reload")!;

  /** A match is showing: it has started and the main menu is closed. */
  const inMatch = () =>
    view.started && (document.getElementById("start-screen")?.hidden ?? true);
  const refresh = () => {
    notice.hidden = watch.pending === null;
    if (notice.hidden) return;
    const match = inMatch();
    reload.hidden = match;
    text.textContent = match
      ? "A new version of the game is available. Reload from the main menu to get it."
      : "A new version of the game is available.";
  };

  const watch = new VersionWatch({
    current: BUILD_INFO.revision,
    fetchRevision: () =>
      fetchLiveRevision(`${import.meta.env.BASE_URL}build-info.json`),
    onNewVersion: refresh,
  });
  if (!watch.enabled) return watch;

  reload.addEventListener("click", () => window.location.reload());
  notice.querySelector("#version-dismiss")!.addEventListener("click", () => {
    watch.dismiss();
    refresh();
  });

  const poll = () => void watch.poll(!document.hidden);
  document.addEventListener("visibilitychange", poll);
  window.setInterval(poll, POLL_MS);
  // The menu and a match share this notice: follow which one is showing, so
  // Reload is never offered over a running match.
  window.setInterval(() => {
    if (!notice.hidden) refresh();
  }, 1000);
  active = watch;
  return watch;
}

let active: VersionWatch | null = null;

/** The page's version watch, for the development test hook. */
export function versionWatch(): VersionWatch | null {
  return active;
}
