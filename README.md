# Nemo — your friendly AI money buddy 🫧

Nemo is a personal finance companion for India. A glossy mint blob named Nemo guides you through onboarding, reads your bank statements, watches your budgets, tracks savings goals and answers questions like *"How much money do I have left this month?"* using **your real numbers** (never invented ones).

Monorepo:

| Folder | What |
| --- | --- |
| `app/` | React Native + Expo (SDK 58, TypeScript, expo-router) mobile app |
| `server/` | Node.js + Express + TypeScript API, SQLite (better-sqlite3), JWT auth |
| `docs/screenshots/` | Screens captured from the web build |

## Features

**Nemo the mascot** (`app/src/components/Nemo.tsx`) — a reusable animated SVG `<Nemo mood="happy|wave|thinking|celebrate|worried|sleepy|listening" size jar />` built with Reanimated: idle breathing/squash, random (sometimes double) blinks, eyes that follow your finger (wrap a screen in `<GazeArea>`; follows the mouse on web) and idle look‑around, waving arm, thinking bubble with bouncing dots, celebrate state with confetti + sparkles + happy eyes + hops, worried sweat drop, sleepy Zzz (he closes his eyes while you type your password), listening rings for voice, optional gold coin jar with a piggy label, and tap reactions with haptics. He appears on the splash, intro, auth, onboarding, dashboard hero and insight cards, chat header and avatars (reacting to each reply's mood), empty/error states, toasts, the raised tab button and the goal-reached celebration.

**App**
- Splash → intro carousel → sign up / log in (with inline validation and a one‑tap demo account).
- Conversational onboarding, one question per screen: personal info, income + sources, expenses by category, savings and debt, top goal + amount, challenges, optional statement upload. Progress bar, back, review screen with tap‑to‑edit, resumes where you left off (step saved server-side), amounts like "45k" / "1.2 lakh" understood.
- Voice mode: questions are read aloud with `expo-speech`; tap the mic to answer — audio is recorded with `expo-audio` and transcribed server-side by Gemini.
- Bank statement import (PDF or CSV): file preview, staged processing status, errors for scanned/locked/empty files, an editable review list (type, category, amount, description, remove), duplicate-safe confirm.
- Dashboard: "left this month" hero (actual vs **estimated** clearly labelled), daily allowance, Nemo insight cards, animated donut breakdown, 6‑month income vs expense bars, budget progress bars, goal rings, recent transactions, floating "Ask Nemo" button, pull‑to‑refresh, skeleton loaders, error and empty states.
- Money tab: add / edit / delete income and expenses (auto-categorised if left empty), filter by period, type and category, grouped by day.
- Goals & Budgets: create/edit/delete goals with emoji, quick top‑ups, monthly pace, full‑screen celebration when a goal is reached. Overall and per‑category budgets with colour‑coded bars.
- Nemo chat: suggestion chips from the brief, animated typing indicator, Nemo avatar reacting per reply, failed‑send retry, conversation history (continue, new, delete), deep link `/chat?q=...`.
- Notifications: local daily log reminder, weekly savings nudge, monthly summary, and a spending‑limit alert when a budget passes 80% (and again at 100%) — once per budget per month. Tapping a notification deep‑links to the right screen. Preferences stored on the server and editable in Settings (with a test button).
- Settings: profile, financial info, notifications, conversation history, privacy (delete chats / delete account), redo onboarding, log out.
- Polish: Plus Jakarta Sans, cream/mint/navy/coral/gold palette, 20–28 px rounded cards, soft shadows, spring press animations, haptics on key taps (no-op on web), INR formatting (₹1,23,456), toasts with Nemo.

**Server**
- Auth (`/auth/signup`, `/auth/login`, `/auth/me`, delete account) with bcrypt + JWT (30 days).
- Profile + onboarding state, transactions CRUD + filters, budgets (overall + category), goals, notification prefs.
- `/dashboard` computed summary: actual vs estimated income/expense, category breakdown, budgets with spent %, goals, 6‑month trend, daily allowance.
- Insights generator (budget 80/100%, top flexible category, subscriptions, savings rate, pace vs last month, goal pace/reached, daily allowance).
- Chat: conversations CRUD, messages; replies come from **Gemini** with the user's profile, this/last month, budgets, goals and recent transactions injected server‑side, falling back to a **deterministic rule engine** (`server/src/ai.ts`) when no key is set or the API fails. It answers "left this month", "where am I spending most", "can I afford ₹X", budgets, goals, subscriptions, saving tips, last‑month comparison, emergency fund — and asks for data when it's missing.
- Statement parsing (`server/src/statement.ts`): pdfjs text extraction rebuilt into rows, regex for common Indian formats (dd/mm/yyyy, dd-MMM-yy, 1,23,456.00, Cr/Dr markers, withdrawal/deposit/balance columns using balance deltas), CSV support, keyword categorisation (Swiggy/Zomato → Food, Uber/Ola → Transport, Netflix/Spotify → Subscriptions, rent, BESCOM electricity → Bills, Groww SIP → Investments, salary → Salary …).

## Run locally

Requirements: Node 20+ (tested on Node 22), npm.

```bash
# 1. API
cd server
cp .env.example .env          # optionally add GEMINI_API_KEY
npm install
npm run seed                  # demo user: demo@nemo.app / demo1234 (3 months of data)
npm run dev                   # http://localhost:4000
./test.sh                     # curl smoke test of every route (API=http://localhost:4000)

# 2. App
cd ../app
npm install
npx expo start                # press a (Android), i (iOS) or w (web); or scan with Expo Go
```

The app finds the API automatically: `EXPO_PUBLIC_API_URL` if set, otherwise the machine serving the Expo bundle on port 4000 (works with Expo Go on the same Wi‑Fi), `10.0.2.2:4000` on the Android emulator and `localhost:4000` on web.

### Environment variables

| Where | Var | Purpose |
| --- | --- | --- |
| server | `PORT` | default 4000 |
| server | `JWT_SECRET` | sign tokens — **set a long random value in production** |
| server | `GEMINI_API_KEY` | optional, free key from https://aistudio.google.com/app/apikey — enables AI chat + voice transcription |
| server | `GEMINI_MODEL` | default `gemini-2.0-flash` |
| server | `DB_PATH` | SQLite file path (default `server/nemo.db`) |
| app | `EXPO_PUBLIC_API_URL` | public URL of the API, e.g. `https://nemo-api.onrender.com` |

Sample statements to try the import: `server/samples/sample-statement.pdf` and `.csv` (regenerate with `npx tsx src/make-sample.ts`).

## Deploy the server (Render)

`render.yaml` is a Blueprint: on Render choose **New → Blueprint**, point it at this repo, and set `GEMINI_API_KEY` when asked. It builds `server/`, seeds the demo user, and keeps SQLite on a 1 GB disk at `/var/data`. (Without a disk — e.g. the free plan — remove the `disk` block and `DB_PATH`; data then resets on each deploy.) Any Node host works: `npm ci && npm run build && npm start`.

## Build the Android APK

```bash
cd app
npm i -g eas-cli            # or use npx eas-cli@latest
eas login                   # your Expo account
eas build:configure         # first time only, links the project
# set your deployed API URL in eas.json → build.preview.env.EXPO_PUBLIC_API_URL
eas build -p android --profile preview
```

The `preview` profile in `app/eas.json` produces an installable `.apk` (`android.buildType: "apk"`). Voice recording and notifications need a real build or Expo Go on a device; on web they degrade gracefully.

## Verify

```bash
cd server && npm run build && ./test.sh
cd app && npx tsc --noEmit && npx expo export -p android && npx expo export -p web
```
