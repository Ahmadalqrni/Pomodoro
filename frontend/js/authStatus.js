// Shows Login and Sign up to visitors, and Logout to users who are logged in.
import { getPoints, logout } from "./api.js";

const linkList = document.querySelector("#login_box ul");
const isLoginPage = document.getElementById("authbox") !== null;

// set after login, so the links are right before the backend answers
const hasLoginFlag = () => localStorage.getItem("pomodoroIsLoggedIn") !== null;

function showLinks(isLoggedIn) {
  // css/theme.css hides Login and Sign up while <html> has this class
  document.documentElement.classList.toggle("logged-in", isLoggedIn);

  if (isLoggedIn) {
    linkList.innerHTML = `<li><a href="#" id="logoutLink">Logout</a></li>`;
    document.getElementById("logoutLink").addEventListener("click", onLogout);
  } else {
    linkList.innerHTML = `
      <li><a href="auth.html">Login</a></li>
      <li><a href="auth.html?mode=signup">Sign up</a></li>
    `;
  }
}

async function onLogout(event) {
  event.preventDefault();
  try {
    await logout();
  } catch (error) {
    // log out on this device, also when the backend does not answer
  }
  localStorage.removeItem("pomodoroPoints");
  localStorage.removeItem("pomodoroIsLoggedIn");
  window.location.href = "index.html";
}

// asks the backend if the login is still good
async function checkLogin() {
  try {
    const res = await getPoints();
    if (res?.points !== undefined) {
      localStorage.setItem("pomodoroIsLoggedIn", "1");
      window.updatePoints?.(res.points);
      showLinks(true);
      // no need to log in again
      if (isLoginPage) window.location.replace("timer.html");
      return;
    }
  } catch (error) {
    // the backend does not answer: keep what we know
  }
  // api.js removes the flag when the login is too old
  if (!hasLoginFlag()) showLinks(false);
}

showLinks(hasLoginFlag());
checkLogin();
