# How Life Right works

The spec is `LIFE-RIGHT-SPEC.md`. This is what was built, and what Hugo changed as he saw it (his later word wins).

## His choices since the spec (26 December 2026)

- Tabs: YouTube, Health, **Habits in the middle**, Academics, Oxford.
- Every opening: passcode, then the year fills the screen, a tap closes it, then Habits. The first time each morning, yesterday's mark comes before the year: just the number.
- The year: neon green for all ten, fading to white. Days not logged are white. No key. A **crown** on days he **kept** his top habit (the spec had a cross for missing it). It stops short of the bottom.
- Neon green is only for the calendar. Ticks, rings and tabs are a calmer mid green. Submit day is yellow.
- Habits: one list, icon, name, tick, all the same size, seven rings on top. No switches, no colouring in, no morning/day/night split.
- To-dos: five or more a day (up to ten fit), written the night before on the submit page. This replaces the three in the spec. Nothing on Habits asks him to write one.
- Submit day only shows after 9:30pm (and for yesterday, until midday). The page just says the day's name, with a big space to write and a button that turns talking into words.

- Settings are hidden: three quick taps on Oxford. There is no button.
- Every month on the calendar reaches the bottom. It starts at 2027; the days before are practice.
- Habit rows are big (43px), so the to-dos are a short scroll down.
- Lock In, study hours and study chats are **removed** (spec section School), and Further Maths is left out until he starts it (`SUBJECTS` in `types.ts`).
- 26 December 2026: he started fresh. Everything before that is under `archive/` in the database and in `backups/`, not deleted.

## Rules

- A day turns at 4am London time and stays open until midday the next day. Anything ticked counts, submitted or not.
- Habits can change freely before 1 January 2027, then only on the 1st of a month. Each list has a start day, so old days keep theirs.
- The mark comes from Claude (`rate_day`), from a cloud task that runs daily at 04:10 UTC. It has to be after 4am in London, when the day turns: before that the app refuses the mark. With none, or if he submitted after it, the app works out its own. Too little logged means no mark at all.
- All of this is in `src/life/rules/`, used by the phone and the server alike. Test with `npm test`.

## How it is kept private

- Only the server talks to the database, in spaces named from `CLAUDE_API_SECRET`. **Never change that secret**: the app would look empty.
- A device is paired once with a one-time code (`node scripts/life.mjs pair`, or Settings on a paired one), then the passcode opens it each time. Both are checked in `src/life/server/auth.ts`.
- The phone keeps a copy locked with the passcode, for no signal. Leaving the app drops everything from the page.
- iOS gives web apps no way to hide the app switcher's picture.

## Health

Photos and recordings are locked in `files/` (`src/life/server/files.ts`) and only reachable through signed links that last ten minutes, on a paired device. The old progress photos need his six-digit code: Health, "From your iPhone", at the bottom. Sleep and steps come from an iPhone Shortcut to `/api/life/health`, whose key can only add. Nothing ever judges his looks, and the connector can't reach photos.

## Testing

Never against the real space. `CLAUDE_API_SECRET=test-<random> LIFE_LOCAL=1 npx next build && … npx next start -p 3190`, then `node tests/life/server.mjs`. Delete the test spaces afterwards.

## His changes on 26 December 2026, evening

- **Ten habits**, not fifteen. Habits and to-dos share one block that never scrolls and never changes height: lines get thinner as he adds to-dos. Submit day sits top right so nothing moves when it appears. The bottom bar is as low as the phone allows.
- YouTube: only three videos worked on at once (`AT_ONCE`, and `video-progress.mjs` refuses a fourth). Channels and notifications are in Settings. The usage bar is gone from the page; the number is still kept, for the pause.
- Health: no check-in and no appointments. Claude marks sleep, energy and skin out of 10 from the day before's **face photo**: he asked for this, and it replaces the spec's "never score". It is never about looks, and body photos and older ones can't be opened (`get_face_photo`). Steps, sleep and heart rate will come from his WHOOP later; until then the iPhone Shortcut can fill them.
- Academics: marks over time, and Claude's guess at hours studied (`ratings/*/study`), which never touches the mark. He wasn't sure about the guess: take it out if he says so.
- Oxford: current projects with a countdown instead of one project a week, and Claude marks his spoken answer overnight (`get_answer`, `mark_answer`).
- The app looks for a newer version every time he comes back to it, and switches on the lock screen.

## His changes on 26 December 2026, later

- **No bar at the bottom.** He swipes between the five tabs (arrow keys on the Mac). Settings: tap the word Oxford three times. It opens a short menu, and adding tests lives there.
- **Nothing scrolls**: every tab fits one screen. Check `scrollHeight` when changing one. An iPhone always shows the time and battery over a Home Screen app; there is no way to hide them.
- Opening it: the morning (first time each day), the calendar, the **kill list** (today's to-dos, skipped when they are all done), then the tabs.
- The morning: the mark **out of 10**, then face, body and posture, then weather (Open-Meteo, asked by the server with a rough place), sun, and the next two tests or projects.
- Face and posture are worked out in `rules/face.ts` from signs Claude counts (0 to 3) in yesterday's photos; Claude never picks the number. Body is **not** judged from a photo: it is lifting, mobility, water, food, sleep and steps. His spec says never to score his looks.
- To-dos count as much as habits in the colour, the rings and the count (`progressOn`).
- Health: all-time average sleep, stress and steps. WHOOP's API gives sleep and `step_count` but no stress, so stress has nothing feeding it yet.
- Oxford: one question after another. The next one comes once the last is marked. Pressing record shows that feedback first; "Done reading" starts the recording.
- Lifting (`rules/gym.ts`, `ui/Gym.tsx`): routines, one exercise on the screen at a time, stats after. A lift in progress opens straight after the passcode. No water, no typing in exercise.
- Study graph: Claude's guess, with an hour on a school day counting for 2.35 (`SCHOOL_HOUR`).
- Oxford: just the number of days (tap it for the official dates), projects, and the question. The reading log and proof list are gone.

## His changes on 26 December 2026, night (these win over anything above)

- **The morning only shows before midday** (`isMorning`).
- **The kill list is his goals for 2027**, not to-dos (`goals`, `ui/Kill.tsx`). It comes after the calendar every time. Five quick taps on one kills it, with the big animation; one tap goes on to Habits. Killed ones stay, ticked, until 2028. He writes them in Settings, Kill list; ticking one there brings it back. Never add one he didn't say.
- **Five places for videos** (`PLACES`), counting the ones waiting for him: those first, then the furthest along on top.
- **Body needs the standing photo too.** He asked for face and body to be judged from the photo. Face already was. Body is now half how he holds himself in the photo (`BODY_SIGNS`) and half what he did that day. It never counts muscle, fat, weight or size: he is in Year 12, and a daily number for that is no good to him.
- WHOOP's **recovery** takes the place of stress. WHOOP isn't connected yet.
- **Compare two days**: three quick taps on the word Health. No button.
- Study graph: real hours, school days in a darker green. The 2.35 is gone from the app; the nightly mark still weighs it.
- Oxford: the days, a line that climbs by one for each answer and each ten questions (`growth`), projects (added and dated in Settings, Projects), a banner to speak and a banner for TARA. One question a day; a new one the day after he answers.
- **Ten TARA questions a day** (`rules/tara.ts`, `ui/Tara.tsx`). Claude writes the next ten overnight (`get_tara`, `save_tara`) once the last have been started. Three sets are built in (`tara-bank.ts`) for the first days and for nights that go wrong. No clock.
- **From 9:30pm a red block** sits on top of every tab until the Oxford answer, TARA and both photos are done (`tonight.ts`). Vercel also knocks on `/api/life/nudge` a few times each evening (`vercel.json`), and the first knock after 9:30 sends one notification. Vercel's free plan is only accurate to about an hour, so it can come late. Alerts have to be on: Settings, Alerts.
- Pictures keep trying until they are on the screen. Before, opening with no signal for a moment left them blank for good.

## YouTube

- Views come from each channel's public list, which only carries its last 15 videos. They are looked up when he opens the tab, at most once an hour, and kept once a day in `youtube/views`. A day he doesn't open it has no bar; its views land on the next day he does.
- Claude chats move videos along with `scripts/video-progress.mjs`. At 100 it goes to him for review and his phone is told. Only he can approve, and only he uploads and marks it posted.
- Notifications: `scripts/lib.mjs` (`tell`), only from the Mac. He turns them on in the YouTube tab.
- Claude's weekly use: `scripts/claude-usage.mjs` is Claude Code's status line, so it only updates while Claude Code runs in a terminal. Over 70% the script tells video chats to stop.

## Not built yet

The video pipeline itself (making videos without being asked).

## Live

Live at the app's usual address since 26 December 2026, at Hugo's word. The app before it is tagged `before-life-right`.

Still to do, needs his yes: close off the old data space (its key was in the old page, so anyone who saved that key can still read the old copy): in the Firebase rules require `$key.length >= 40`.
