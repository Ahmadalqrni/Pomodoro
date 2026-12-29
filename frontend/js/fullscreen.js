// Full screen button on the timer page.
// The class "fullscreen" on <body> hides everything except the timer, the
// tasks and the stars (see css/Timer.css).
const fullscreenbtn = document.getElementById("fullscreenbtn");
const fullscreenText = document.getElementById("fullscreenText");

let screenLock = null; // the browser's "keep the screen on" lock
let askingForLock = false;

function shouldStayAwake() {
  return (
    document.body.classList.contains("fullscreen") &&
    document.visibilityState === "visible"
  );
}

function releaseScreenLock() {
  screenLock?.release();
  screenLock = null;
}

// Keeps the screen on in full screen, and lets it sleep again after.
async function updateScreenLock() {
  if (!shouldStayAwake()) return releaseScreenLock();
  if (!navigator.wakeLock || askingForLock) return; // old browsers cannot do it
  if (screenLock && !screenLock.released) return;

  askingForLock = true;
  try {
    screenLock = await navigator.wakeLock.request("screen");
  } catch (error) {
    // the browser can say no, for example when the battery is low
    console.warn("Cannot keep the screen on:", error.message);
  }
  askingForLock = false;

  // the user may have left full screen while we were waiting
  if (!shouldStayAwake()) releaseScreenLock();
}

function showFullscreen(on) {
  document.body.classList.toggle("fullscreen", on);
  const text = on ? "Exit full screen" : "Full screen";
  fullscreenText.textContent = text;
  fullscreenbtn.setAttribute("aria-label", text);
  updateScreenLock();
}

fullscreenbtn.addEventListener("click", async () => {
  const on = !document.body.classList.contains("fullscreen");
  showFullscreen(on);

  // Some phones (iPhone) do not allow real full screen.
  // The page still hides everything else there.
  try {
    if (on) await document.documentElement.requestFullscreen();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch (error) {
    console.warn("Full screen is not available:", error.message);
  }
});

// the user can also leave with the Escape key
document.addEventListener("fullscreenchange", () => {
  showFullscreen(document.fullscreenElement !== null);
});

// The browser drops the lock when the user changes tab, so ask again after.
document.addEventListener("visibilitychange", updateScreenLock);
