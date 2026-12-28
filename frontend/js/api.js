const API =
  window.location.hostname === "localhost" ? "http://localhost:5001" : "/api"; // auth

// The backend allows only a few auth requests (login, signup and refresh
// together) every 15 minutes, so we ask for a new token only when needed.
let refreshRequest = null;

function refreshToken() {
  // two requests at the same time share one refresh
  refreshRequest ??= fetch(`${API}/auth/refresh-token`, {
    method: "POST",
    credentials: "include",
  }).finally(() => {
    refreshRequest = null;
  });
  return refreshRequest;
}

async function fetchWithRefresh(url, options = {}) {
  const response = await fetch(url, options);
  if (response.status !== 401) return response;

  // visitors who never logged in have no token to refresh
  if (!localStorage.getItem("pomodoroIsLoggedIn")) return response;

  const refreshResponse = await refreshToken();
  if (refreshResponse.status === 401) {
    // the login is too old: the user has to log in again
    localStorage.removeItem("pomodoroIsLoggedIn");
  }
  if (!refreshResponse.ok) return response;

  return fetch(url, options);
}

async function login(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

async function signup(name, email, password) {
  const res = await fetch(`${API}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name, email, password }),
  });
  return res.json();
}

async function logout() {
  const res = await fetch(`${API}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  return res.json();
}

// point
async function addpoint() {
  const res = await fetchWithRefresh(`${API}/point/visit`, {
    method: "POST",
    credentials: "include",
  });
  return res.json();
}

async function getPoints() {
  const res = await fetchWithRefresh(`${API}/point/show`, {
    credentials: "include",
  });
  return res.json();
}

export { signup, login, logout, addpoint, getPoints };
