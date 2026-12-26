# How Life Right works

The spec is `LIFE-RIGHT-SPEC.md`. This is what was built, and what Hugo changed as he saw it (his later word wins).

## His choices since the spec (26 December 2026)

- Tabs: YouTube, Health, **Habits in the middle**, Academics, Oxford.
- Every opening: passcode, then the year fills the screen, a tap closes it, then Habits. The first time each morning, yesterday's mark comes before the year: just the number.
- The year: neon green for all fifteen, fading to white. Days not logged are white. No key. A **crown** on days he **kept** his top habit (the spec had a cross for missing it). It stops short of the bottom.
- Neon green is only for the calendar. Ticks, rings and tabs are a calmer mid green. Submit day is yellow.
- Habits: one list, icon, name, tick, all the same size, seven rings on top. No switches, no colouring in, no morning/day/night split.
- To-dos: five or more a day (up to ten fit), written the night before on the submit page. This replaces the three in the spec. Nothing on Habits asks him to write one.
- Submit day only shows after 9:30pm (and for yesterday, until midday). The page just says the day's name, with a big space to write and a button that turns talking into words.

## Rules

- A day turns at 4am London time and stays open until midday the next day. Anything ticked counts, submitted or not.
- Habits can change freely before 1 January 2027, then only on the 1st of a month. Each list has a start day, so old days keep theirs.
- The mark comes from Claude (`rate_day`). With none, or if he submitted after it, the app works out its own. Too little logged means no mark at all.
- All of this is in `src/life/rules/`, used by the phone and the server alike. Test with `npm test`.

## How it is kept private

- Only the server talks to the database, in spaces named from `CLAUDE_API_SECRET`. **Never change that secret**: the app would look empty.
- A device is paired once with a one-time code (`node scripts/life.mjs pair`, or Settings on a paired one), then the passcode opens it each time. Both are checked in `src/life/server/auth.ts`.
- The phone keeps a copy locked with the passcode, for no signal. Leaving the app drops everything from the page.
- iOS gives web apps no way to hide the app switcher's picture.

## Testing

Never against the real space. `CLAUDE_API_SECRET=test-<random> LIFE_LOCAL=1 npx next build && … npx next start -p 3190`, then `node tests/life/server.mjs`. Delete the test spaces afterwards.

## Not built yet

Lock In's notification when the hour ends, its iPhone guide and its Chrome extension; Health, Oxford, YouTube and the video pipeline; photos (old ones are still in the old app and the backup); the morning Claude routine is off until he says the app is ready. `scripts/video-progress.mjs` still writes to the old app.

## Going live, once he says so

1. `node scripts/life.mjs import` again, for anything new in the old app.
2. Merge to `main`. The connector's address stays the same.
3. Close off the old space (its key was in the old page): in Firebase rules require `$key.length >= 40`. Ask him first.
4. Point the nightly routine at the new wording and switch it on.
