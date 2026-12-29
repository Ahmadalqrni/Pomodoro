# 🍅 Study With Me — Pomodoro Productivity App

![HTML](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

## 🌐 Live Demo

[👉 Visit the website](https://pomodoro-khaki-seven.vercel.app)

A calm study app in space, with a Pomodoro timer, a to-do list, accounts, and daily points.

## 🌙 About

Study With Me is a student productivity website featuring a Pomodoro
timer, to-do list, and a calm space theme. While you focus, stars slowly
gather into a planet, a nebula, a black hole or a galaxy.

Users create an account, and every day they start a focus session they
earn a point — so the number tracks days actually studied, not just visits.

## 📄 Pages

- 🏠 **Home** — Welcome page
- ⏱️ **Timer** — The Pomodoro timer and your to-do list on one page
- 👤 **Login / Sign up** — Your account
- ℹ️ **About** — What the Pomodoro Technique is

## ✨ Features

**Timer**

- Each focus session forms one object out of stars: a planet, a nebula, a black hole or a galaxy
- Breaks start by themselves, with a long break after 4 focus sessions
- **Skip** jumps to the break and changes to the next object
- **Full screen** hides everything except the timer, the tasks and the stars, and keeps
  the screen on
- Focus, short break and long break lengths can be changed in Settings

**To-do list**

- Click "What are you working on?" above the clock to write your tasks
- The current task stays above the clock; when you finish it, the next one appears
- Tasks are saved in the browser

**Look and sound**

- Moving star background on every page, drawn with WebGL 2. The pointer stirs the stars
- The chosen object sets the accent color of the whole site
- Ocean and rain sounds, each with its own volume
- Works on phones, and respects the "reduce motion" setting

**Accounts**

- Sign up and log in with secure authentication
- Daily points: one point per day you study
- Protected API routes; users only access their own data

## 🛠️ Built With

- **Frontend:** HTML5, CSS3, JavaScript and WebGL 2, with no framework and no build step
- **Backend:** Node.js, Express, Prisma, PostgreSQL (Neon)
- **Auth:** JWT in httpOnly cookies, bcrypt password hashing
- **Validation:** Joi
- **Deployed on:** Vercel (frontend) + Render (backend)

## 📁 Frontend Structure

| File or folder                   | What it does                                           |
| -------------------------------- | ------------------------------------------------------ |
| `css/theme.css`                  | Colors, fonts, buttons and panels shared by every page |
| `js/timer.js`                    | The timer, and how much of the object has formed       |
| `js/tasks.js`                    | The to-do list                                         |
| `js/fullscreen.js`               | The full screen button                                 |
| `js/setting.js`, `js/sound.js`   | Settings window and background sounds                  |
| `js/background.js`, `js/stars/`  | The star background                                    |
| `js/api.js`                      | All requests to the backend                            |
| `js/auth.js`, `js/authStatus.js` | Login and sign up form, and the login or logout links  |

## 🏗️ Backend Architecture

The API is built as a layered request pipeline:

- **Validation layer** (Joi) — rejects malformed requests before they reach any controller
- **Auth middleware** — verifies the JWT and attaches the user id to the request
- **Rate limiting** — caps failed signup and login attempts per email to slow
  brute-force attempts; token refresh has its own limit
- **Centralized error handling** — controllers throw; one handler decides the
  response, keeping internal errors out of client responses

## 🔌 API

| Method | Route                 | Auth           | Description                     |
| ------ | --------------------- | -------------- | ------------------------------- |
| POST   | `/auth/signup`        | –              | Create an account               |
| POST   | `/auth/login`         | –              | Log in and set auth cookies     |
| POST   | `/auth/refresh-token` | Refresh cookie | Issue a new access-token cookie |
| POST   | `/auth/logout`        | –              | Clear both auth cookies         |
| POST   | `/point/visit`        | ✓              | Award today's point             |
| GET    | `/point/show`         | ✓              | Get current points              |

## 🚀 Running Locally

**Backend**

```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Create a `.env` file in `backend/`:

```env
DATABASE_URL=
JWT_SECRET=
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=
JWT_REFRESH_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

The server runs on port 5001. `CLIENT_URL` must be the address of the frontend.

Set `REFRESH_TOKEN_SECRET` to a separate, long random secret; do not reuse
`JWT_SECRET`. Signup and login set an access-token cookie and a longer-lived
refresh-token cookie. When a points request gets a `401`, the frontend calls
`POST /auth/refresh-token` once and retries the request. Refresh tokens are
verified as JWTs and are not stored in the database.

**Frontend**

```bash
cd frontend
npx serve -l 5173
```

Then open `http://localhost:5173`. Use `localhost`, not `127.0.0.1`, so the
frontend finds the local backend.

## 📜 Credits

The [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) font is used
under the SIL Open Font License. See `frontend/fonts/FONT_LICENSE.txt`.
