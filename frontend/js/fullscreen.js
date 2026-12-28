// Full screen button on the timer page.
// The class "fullscreen" on <body> hides everything except the timer, the
// tasks and the stars (see css/Timer.css).
const fullscreenbtn = document.getElementById("fullscreenbtn");
const fullscreenText = document.getElementById("fullscreenText");

function showFullscreen(on) {
  document.body.classList.toggle("fullscreen", on);
  const text = on ? "Exit full screen" : "Full screen";
  fullscreenText.textContent = text;
  fullscreenbtn.setAttribute("aria-label", text);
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
