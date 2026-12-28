import { addpoint } from "../js/api.js";

const timerdisplay = document.getElementById("timerdisplay");
const startbtn = document.getElementById("startbtn");
const resetbtn = document.getElementById("resetbtn");
const pausebtn = document.getElementById("pausebtn");
const titlesession = document.getElementById("titlesession");
const starcount = document.getElementById("starcount");
const skipbtn = document.getElementById("skipbtn");
const progressbar = document.getElementById("progressbar");

const SHAPE_NAMES = ["planet", "nebula", "black hole", "galaxy"];
const GALAXY = 3;

let count = 0;
// 🍅 timeLeft is now set from saved settings via switchSession(), not hardcoded
let timeLeft;
let timeRunning = false;
let timer = null;
let session = "focus";
// when the timer was started, and how many seconds were left then
let startTime;
let duration;
// full length of this session in seconds
let sessionLength;
// which objects are finished in this round of 4 focus sessions
const shapesMade = [false, false, false, false];
let flashStars = false;

//start button
startbtn.addEventListener("click", async () => {
  if (timeRunning) return;
  timeRunning = true;
  startTime = Date.now();
  duration = timeLeft;
  showProgress();
  timer = setInterval(() => {
    if (timeLeft <= 0) {
      clearInterval(timer);
      timeRunning = false;
      if (session === "focus") {
        count++;
        starcount.textContent += "★";
        shapesMade[getShape()] = true;
        flashStars = true;
        if (count === 4) {
          session = "long";
          count = 0;
          starcount.textContent = "";
          playSound();
        } else {
          session = "short";
          playSound();
        }
      } else {
        session = "focus";
      }
      switchSession(session);
      return;
    }

    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    timeLeft = Math.max(0, duration - elapsed);

    // time math this create minutes and second
    let minutes = Math.floor(timeLeft / 60);
    let seconds = timeLeft % 60;
    seconds = seconds < 10 ? "0" + seconds : seconds;
    timerdisplay.textContent = `${minutes}:${seconds}`;
    showProgress();
  }, 1000);

  try {
    const res = await addpoint();
    if (res && typeof window.updatePoints === "function") {
      // backend returns { message, points }
      if (res.points !== undefined) {
        window.updatePoints(res.points);
      }
    }
  } catch (error) {
    console.error(error);
  }
});

// Rest button
resetbtn.addEventListener("click", () => {
  session = "focus";
  // 🍅 timeLeft/display reset now goes through switchSession() below,
  // so reset respects the user's custom timer lengths
  timeRunning = false;
  switchSession(session, false);
  clearInterval(timer);
});
//----
// pause button

pausebtn.addEventListener("click", () => {
  clearInterval(timer);
  timeRunning = false;
  showProgress();
});
// 🍅 formats seconds into m:ss for the settings-driven session lengths below
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s < 10 ? "0" + s : s}`;
}

function switchSession(session, autoStart = true) {
  // 🍅 session lengths now come from user settings instead of hardcoded 1500/300/900
  const s = loadSettings();
  const focusSecs = s.timer.focus * 60;
  const shortSecs = s.timer.short * 60;
  const longSecs = s.timer.long * 60;

  const sessions = {
    focus: {
      time: focusSecs,
      timedisplay: formatTime(focusSecs),
    },
    short: {
      time: shortSecs,
      timedisplay: formatTime(shortSecs),
    },
    long: {
      time: longSecs,
      timedisplay: formatTime(longSecs),
    },
  };

  timeLeft = sessions[session].time;
  sessionLength = sessions[session].time;
  timerdisplay.textContent = sessions[session].timedisplay;
  if (session === "focus") chooseNextShape();
  showProgress();
  if (autoStart) {
    startbtn.click();
  }
}

/* ---------- stars: the object that forms while you focus ---------- */

// after a finished focus session, go to the next object that is not made yet
function chooseNextShape() {
  const isMade = shapesMade[getShape()];
  // count goes back to 0 after 4 sessions, so a new round starts
  if (count === 0) shapesMade.fill(false);
  if (isMade) setShape(shapesMade.indexOf(false));
}

// after a skipped focus session, go to the next object in the row
// planet > nebula > black hole > galaxy > planet, without the finished ones
function skipShape() {
  let shape = getShape();
  do shape = (shape + 1) % shapesMade.length;
  while (shapesMade[shape] && shape !== getShape());
  setShape(shape);
}

// how much of the session is done, from 0 to 1
function getProgress() {
  const secondsLeft = timeRunning
    ? duration - (Date.now() - startTime) / 1000
    : timeLeft;
  return Math.min(1, Math.max(0, 1 - secondsLeft / sessionLength));
}

const hasStarted = () => timeRunning || timeLeft < sessionLength;
const isBuilding = () => session === "focus" && hasStarted();
// the timer is in the center until a focus session starts
const isCentered = () => session === "focus" && !hasStarted();

function getMessage() {
  if (session === "short") return "Break time. Play with the stars";
  if (session === "long") return "Long break. Rest among the stars";

  const name = SHAPE_NAMES[getShape()];
  const percent = Math.floor(getProgress() * 100);
  if (timeRunning) return `${name} ${percent}% formed`;
  if (hasStarted()) return `Paused. ${name} ${percent}% formed`;
  return `Press Start to make a ${name}`;
}

// updates everything around the clock: message, bar and position
function showProgress() {
  titlesession.textContent = getMessage();
  progressbar.style.width = `${getProgress() * 100}%`;
  document.body.dataset.timerPosition = isCentered() ? "center" : "bottom";
}

// background.js calls this for every image it draws
window.getStarView = () => {
  const centered = isCentered();
  const building = isBuilding();
  const isLongBreak = session === "long";
  const shape = isLongBreak ? GALAXY : getShape();

  let zoom = 1.12;
  if (isLongBreak) zoom = 0.7;
  else if (centered) zoom = 1;

  const view = {
    shape,
    formed: building ? 0.05 + 0.95 * getProgress() : 1,
    key: `${shape}-${building ? "building" : "complete"}`,
    zoom,
    up: centered ? 0 : 0.2,
    dim: centered ? 0.88 : 1,
    still: timeRunning && session === "focus",
    flash: flashStars,
  };
  flashStars = false;
  return view;
};

window.addEventListener("shapeChanged", showProgress);

// sound api from browser
function playSound() {
  const audioCtx = new AudioContext();
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.frequency.value = 830;
  oscillator.type = "sine";
  gainNode.gain.setTargetAtTime(0, audioCtx.currentTime, 0.3);
  oscillator.start();
  oscillator.stop(audioCtx.currentTime + 0.5);
}

// skip button: from focus to a short break, from a break back to focus
// a skipped focus session is not counted, but the object changes to the next one
skipbtn.addEventListener("click", () => {
  clearInterval(timer);
  timeRunning = false;
  if (session === "focus") {
    session = "short";
    skipShape();
  } else {
    session = "focus";
  }
  switchSession(session, false);
});

// 🍅 apply saved timer lengths to the display as soon as the page loads
switchSession("focus", false);

// 🍅 "Apply Time" button in settings: refresh the on-screen time right away
// instead of making the user reload the page for the new lengths to show up
window.addEventListener("timerSettingsChanged", () => {
  clearInterval(timer);
  timeRunning = false;
  switchSession(session, false);
});
