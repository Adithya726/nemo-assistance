# Nemo — status and next steps

_Last updated: 2026-12-17_

## Done and verified
- **Server** builds (`npm run build`) and runs; `server/test.sh` exercises every route with curl (auth incl. bad login/duplicate/no token, profile, transaction CRUD + validation + filters, budgets, goals incl. reached flag, dashboard, insights, chat with 4 rule-engine questions, conversation list/delete, statement upload PDF + CSV + bad file, confirm, notification prefs, alerts check, voice without key → 503). The sample PDF parses into 14 transactions with correct credit/debit and categories.
- **App** passes `npx tsc --noEmit`, bundles for Android (`npx expo export -p android`; in this sandbox only with `--no-bytecode` because the Hermes compiler binary is x86-only and the sandbox is ARM — EAS builds are unaffected) and exports for web.
- **Web run-through with Playwright** (screens in `docs/screenshots/`): splash → intro, auth, demo login → dashboard, money, goals, budgets, chat (suggestion tap → typing indicator → data-based reply), add-transaction sheet, statement screen, settings, logout, new sign-up → onboarding (name, age, skip, choice, income "60k" parsed, expenses) → new-user dashboard using labelled estimates. No page errors.

## Partial / not verified
- Not run on a physical Android/iOS device: haptics, notifications (scheduling, 80% alert, tap deep-link), microphone recording and SecureStore are coded against the SDK 58 APIs and type-check, but were not exercised.
- Gemini path (chat + voice transcription) is implemented but untested here because no `GEMINI_API_KEY` was available; the rule engine is the verified path.
- Statement parser verified on the bundled sample PDF/CSV only. Real bank PDFs vary (multi-line narrations, column order); test with HDFC/ICICI/SBI/Axis exports.
- Statement import on web uses the File from expo-document-picker; upload flow was not clicked end-to-end in Playwright.
- No APK built yet (needs the owner's Expo account: `eas build -p android --profile preview`).

## Next tasks (priority order)
1. [ ] Deploy the server (Render blueprint `render.yaml`), set `GEMINI_API_KEY`, put the URL in `app/eas.json` preview env, run `eas build -p android --profile preview`, install the APK and test on a device: notifications + deep links, voice answers, haptics.
2. [ ] Try 2–3 real bank statements; extend `server/src/statement.ts` regexes where rows are missed.
3. [ ] App icon + adaptive icon + splash image of Nemo (currently Expo defaults in `app/assets/`).
4. [ ] Live speech-to-text while recording (needs a dev build with a native STT module) instead of record → upload → transcribe.
5. [ ] Chat: stream Gemini replies; let Nemo propose actions ("Set a ₹5,000 food budget?") with confirm buttons.
6. [ ] Month picker on the dashboard (`/dashboard?month=YYYY-MM` already supported by the API).
7. [ ] Swipe-to-delete on transaction rows; a proper calendar date picker in the transaction sheet.
8. [ ] Recurring transactions (rent, SIPs, subscriptions) and a subscriptions page.
9. [ ] Unit tests for `finance.ts`, `ai.ts` rule engine and `statement.ts`.
10. [ ] Rate limiting + helmet on the API; refresh tokens.

## Known issues
- `BudgetLine` is exported from the `(tabs)/home.tsx` route file and imported by `goals.tsx`; works, but move it to `components/` to keep routes clean.
- Emoji icons are used for tab/category icons; headless browsers without an emoji font show boxes (phones are fine).
- The floating "Ask Nemo" pill on the dashboard can overlap card content while scrolling (by design, but could hide on scroll).
- On web the transaction list FAB of the hidden Home tab stays in the DOM (harmless).
- Free Render instances sleep; the first request after idle can take ~30 s (the app shows a timeout message and retry).

## Useful paths
- Mascot: `app/src/components/Nemo.tsx`; UI kit: `app/src/components/ui.tsx`
- Screens: `app/src/app/` (expo-router; tabs in `(tabs)/`)
- API client / auth / notifications: `app/src/lib/`
- API: `server/src/index.ts` (routes), `finance.ts` (summary + insights), `ai.ts` (Gemini + rule engine), `statement.ts` (parser), `seed.ts`
