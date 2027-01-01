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

Never against the real space. `CLAUDE_API_SECRET=test-<random> LIFE_LOCAL=1 npx next build && … npx next start -p 3190`, then `node tests/life/server.mjs`. Both need the clock on a Monday (`tests/life/clock.mjs` says how). Delete the test spaces afterwards.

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

## The improvements of 26 December 2026, late (these win over anything above)

He asked for research on how to improve the app (`reports/Making Life Right better.md`, not in git) and then for all of it.

- **Backups.** `scripts/backup.mjs` runs at 5am from a Mac job (`scripts/com.hugo.liferight.backup.plist`, installed in `~/Library/LaunchAgents`), or when the Mac wakes. It keeps `backups/nightly/` and a locked copy in iCloud Drive, "Life Right backup". `--check` proves the newest one opens, `--restore <day> --yes` brings a day back (only at his word; it saves what is there first). Settings shows the last one. Without `CLAUDE_API_SECRET` neither the copy nor the pictures can be opened.
- **Nothing he makes is lost.** To-dos on the submit page are kept as he types, like the journal. A recording is locked on the phone (IndexedDB, `talk`) before it is sent, also when the phone locks in the middle, and goes by itself next time or with "Send again".
- Opened on a slow signal, the app keeps asking for the newest and the mark corrects itself. A lift he forgets to finish is finished for him after four hours.
- **Alerts** are checked and mended every time the app opens (`mendAlerts`). Settings says On only after a real check, and can send a test. Vercel Schedules knock at 21:30 and 22:15 London time; on the free plan each can be up to 15 minutes late.
- **TARA:** the first choice is a **real past ten** (`rules/papers.ts`: TSA 2008 to 2023 and BMAT 2011 to 2021, official answers only, the questions stay on the test makers' site). TSA 2022 and 2023 wait until September 2027. He puts in ten letters, they are kept as he goes, and coming back to the app opens straight on them. "Do ten in the app instead" gives Claude's ten, now with tables and charts (`similar` replaced `pattern`). Wrong ones come back after a week, then a month (`missed`). Claude explains the wrong ones from real papers overnight (`save_why`) and he reads that first the next day.
- **TARA booking** counts down on the morning screen once Claude has read the 2027 dates (`set_tara_dates`, looked for from May). He says he has booked on the dates page.
- **Spoken question:** talking points and puzzles take turns (`rules/puzzles.ts`), and the day after an answer Claude's follow-up to it comes first (`review.next`).
- **Photos** are marked **once a week**, from the newest of the week that ended on Sunday, and he sees it on Monday in words against his own usual (`weekWords`). No numbers. Claude can open those two photos for three days after the Sunday and no others.
- **Comeback:** a day he keeps his top habit after missing it gets a crown with rays.
- **Health:** this week's sleep and his usual bedtime with how much it moves. The Shortcut can't make a day's numbers smaller any more.
- **Academics:** the average of his last three timed papers beside the target, and small study bars.
- **YouTube:** he reads and approves the **script**, with a link for each fact, before any voice or picture is made (`state: "script"`; `video-progress.mjs` refuses to go past 30% without it). Views are the channel's full total from its About page. Posted videos are counted beside them.
- **The nightly task** starts with `get_night`, which lists everything owed from the last three days, and ends with `finish_night`. If it hasn't run by seven, the morning screen says so.

## His changes on 27 December 2026 (these win over anything above)

- **TARA** (`rules/tara.ts`, `ui/Tara.tsx`): ten made-up questions a day and nothing else. The real past papers are gone, and so are Claude's explanations of them. He does the ten like the test: a clock from 18 minutes (the real one gives 40 for 22), any order, answers can be changed, and **nothing is marked until he presses Finish**. Then he sees the ones he got wrong. **No hints while he works**: each question he got wrong shows its hint and then why at the end (`h` on each question; `HINTS` stands in for older ones). He turned down a longer 44-question test: ten a day. Six tens are built in for nights Claude's don't come. The clock stops while the app is shut, and past zero it counts what he went over. This is the only timer he wants: study itself is never timed.
- **Four photos a day** (`SHOTS` in `tonight.ts`): front face, side face, front posture, side posture. The red block waits for all four. Claude still opens only last week's newest front face and front standing photo.
- **Subject colours**, everywhere: maths red, economics yellow, physics blue (`SUBJECTS` in `types.ts`, `--maths` and the others in `life.css`). The study graph is stacked by subject: `rate_day` takes `maths_hours`, `physics_hours` and `economics_hours`. Hours Claude can't place are grey, "Other". The school day shades are gone.
- **No phone reminder at 9:30.** He only meant the red block in the app. The knock (`/api/life/nudge`) and Vercel's schedules are gone. Phone alerts are only for a video that is ready for him, and off until he turns them on.
- **Health shows last night** (`lastNight`): hours slept and the sleep score, never an average or an older night. The score and recovery both come from WHOOP (`sleepScore`, `recovery`), which isn't connected, so they are blank until it is.
- The study graph has no key: he knows the colours.
- (Replaced on 31 December, see below.) **The kill list is Daylight** (`ui/Kill.tsx`), his pick from ten moving ideas: black shutters with the sun behind them. Five quick taps on a goal's **own name** split its shutter and the light stays in. A tap anywhere else goes straight on (it used to be the whole row, and he killed one by accident that way). No waiting: one tap on a name goes on after a third of a second. No costumes or props in any look (he gave those 0/10).
- **On a laptop** (900px and wider, the last block of `life.css`) every tab uses the whole width, with the five names along the top; three clicks on Oxford or Health do what they do on the phone. `.side` and `.col` are only real boxes there. The phone is unchanged.
- **Videos** refresh every 8 seconds while the YouTube tab is open (`fresher`). `video-progress.mjs` refuses "script ready" without the script itself.

## His changes on 31 December 2026 (these win over anything above)

- **YouTube is gone from the app**: he is all in on Oxford. The page, the channels and the video alerts are out (`git show d3cdc56:src/life/ui/YouTube.tsx` has it). Nothing was deleted from the database, and the rules, `/api/life/views` and `video-progress.mjs` still work, but nothing in the app shows them and nothing tells his phone.
- **Tabs: Health, To do, Habits, Academics, Oxford.** To-dos have their own page beside Habits, with the same day and the same seven rings on top (`Top` in `ui/Habits.tsx`). Both count the same in the rings and the calendar. If he hasn't written five for today, the empty lines are there to write on.
- **On a laptop** To do and Habits are one page called Today (`LAPTOP` in `ui/Life.tsx`).
- **Room for 15 habits** (`MAX_HABITS`). He adds the other five himself.
- **No second day name** beside today's. Yesterday is behind its ring: a tap opens it, and until midday it can still be ticked and submitted there.
- **The kill list is "Blue sky through white"** (`ui/Kill.tsx`, `ui/Sky.tsx`), his pick ("that is perfect") from 44 drawings. A white page with the goals cut out of it and a live blue sky behind. Five quick taps on a goal's **own name** open its line onto the sky. The rules for tapping are the same as before. Without WebGL the sky is a plain blue. The page is white in every look, on purpose.
- Waiting for him to pick: the landing page (a graph of ticks today against yesterday, with what's left under it) and the laptop layout (that page in the middle, to-dos and habits either side). He doesn't want to land on Habits or on To do: they matter the same.
- **The landing page** (`ui/Landing.tsx`, `rules/week.ts`), his pick from many: the app opens on Today, between To do and Habits. Seven days as columns, each split into habits (bottom) and to-dos (top, paler), then a bar for each with how many are left. No line graph of today against yesterday ("just isn't it"), and no TARA, photos or Oxford answer on it ("I will just remember"). Days before 1 January 2027 stay empty.
- **The laptop's Today** is three pillars: to-dos with the small year calendar under them, the landing page's columns and bars in the middle, habits on the right. All three start and end on the same pixel. Rows share the height there is, so 15 habits and 10 to-dos still fit without scrolling.
- **Quiet nights.** `get_night` notes the night as done itself when nothing is owed. On 31 December Claude had nothing to do and ended without `finish_night`, which would have shown "Claude hasn't run" in the morning.
- **The weather** is never a saved copy, and its word is for what is left of the day, so it can't say rain above "Dry from here".
- **Later that evening** (these win over the lines above):
  - Nothing inside the app reminds him any more: the red block is gone. How many of TARA, photos and the Oxford answer are left is a **red number on the app's icon** (`badge` in `ui/store.ts`), once he turns it on in Settings. It changes only while the app is open, and stays after it is shut.
  - A kill list goal is finished by **holding its name for 30 seconds**, not five taps (he killed Consistent Diet by mistake). The sky fills its line while he holds.
  - **Lifting is out** (Start lift and Stats). `rules/gym.ts` stays, and the pages are in git at `07c6611:src/life/ui/Gym.tsx`.
  - Oxford has **one economics article a day** (`rules/news.ts`, `api/life/news`) from the Guardian's feed, or the BBC's when that fails: title, a few words, and a tap opens it. It took the HEIC talk's place.
  - The coloured line across the top of every tab was the study graph's empty days: `.none` was also the name of the kill list's blank page. Never reuse a short class name without looking for it first.
  - **The passcode is only for opening the app.** Switching tabs or apps doesn't lock it any more (his word). Closing or reloading does. A new day at 4am starts the opening again (morning, year, kill list) without it. An update is taken when he comes back to the app, and asks for the passcode once.
  - **Submit day** shows from **9pm** London time, and is two plain cards: how it went, and tomorrow's to-dos. Still yellow, grey until something is written.
  - **Fifteen to-dos** a day (`SLOTS`).
  - **Face, body and posture are on every morning**, not only Mondays: his last marked week against his own usual, in words, or "Needs a clear photo". They change on Mondays. Still no number: one photo is too rough for one.
  - **His final fifteen habits** and a **kill list of five** (Consistent Diet and Money on Youtube off) are in, at his word.
  - **Triples:** No Gooning always counts three times (`isTriple`), and any to-do can with its ×3 (`todo-triple`). `weights` in `rules/habits.ts` is what rings, columns, the calendar and the app's own mark go by. "Left" and "of" still count things.
  - **Face, body and posture are hard numbers out of 10** every morning (`morningMarks` in `rules/face.ts`), which replaces the words. Face is tired signs only (spots don't count), posture is how straight he stands, both from last week's photo. Body is how many of yesterday's body habits he did. **None of them is a mark for his looks**, and nothing may turn into one.
  - Claude's mark for the day is brutal: an ordinary day is 4 to 6 (`rate_day`, `get_night`).
  - **Submit day has two halves**, each with its own microphone: "For Claude" (`journal`) and "Just for me" (`private`). `withoutPrivate` in `connector.ts` takes the second out before any tool sees a day, and `tests/life/server.mjs` checks it. It is still in the database and the backups, so never open it when working on the app.
  - **The last word that night** (wins over all of the above):
    - The kill list is **green marble**, moving (`FRAG` in `ui/Sky.tsx`). A flat green wasn't it: he wanted the marbling the blue had.
    - **No Submit button and no ×3 badges anywhere.** Drawing an **S twice** opens the submit page (`rules/draw.ts`, `ui/Draw.tsx`), and on a laptop so does pressing S twice. "Write about the day" at the bottom of an open day's page is the way in if the drawing fails.
    - A day **submits itself at 22:00** London time if it has three habits or any words (`submitsItself`). The app does it when it is open, and `get_night` writes it down when it wasn't.
    - **Holding a to-do** for half a second triples it, and its circle goes green. On the submit page a tap on the circle does it. No Gooning has no mark: it just counts three times.
    - Submit is **one talk**: Claude's part first, then he presses Personal and carries on. What was heard before the press stays Claude's, and nothing after it can get there.
    - Without WHOOP, Health uses **Apple Health**: the sleep score is hours slept out of eight and a half, and resting heart rate stands in for recovery. It needs his Shortcut (Settings, "Sleep and steps from your iPhone").

## His change on 1 January 2027

- **What he did today comes off tomorrow's list** (`tickTodo` in `rules/ops.ts`), also when he wrote the list before he ticked it, and from a list still half written (`act` in `ui/store.ts`). What he didn't do stays. Unticking puts it back. It only happens at the tick, so one he writes again for tomorrow after doing it today stays.
- **What he says about his day is kept as sound**, both parts, and plays back on that day's page ("What you said" and "Personal"). `days/*/talks` holds them, one for each go, and the files are locked like the photos. Pressing Personal ends one recording and starts another, so no file holds both. They wait locked on the phone without signal (`talkKeeper`, `talk:<time>`).
  - **iPhones can't record and turn speech into words at once** (WebKit bug 321436), so on an iPhone and in Safari it only records (`canDoBoth` in `ui/talk.ts`), and no words appear as he speaks. Chrome does both.
  - Overnight `get_night` tells Claude to write down his part first (`get_talk`, `save_talk`), and then mark the day. **Personal is never written down**: `withoutPrivate` takes those recordings out, and `tests/life/server.mjs` checks it. Never open or play one when working on the app.

## YouTube

- Views come from each channel's About page (its full total), or its list of the last 15 videos when that page is having a moment. They are looked up when he opens the tab, at most once an hour, and kept once a day in `youtube/views`. A day he doesn't open it has no bar; its views land on the next day he does.
- Claude chats move videos along with `scripts/video-progress.mjs`. At 100 it goes to him for review and his phone is told. Only he can approve, and only he uploads and marks it posted.
- Notifications: `scripts/lib.mjs` (`tell`), only from the Mac. He turns them on in the YouTube tab.
- Claude's weekly use: `scripts/claude-usage.mjs` is Claude Code's status line, so it only updates while Claude Code runs in a terminal. Over 70% the script tells video chats to stop.

## Not built yet

The video pipeline itself (making videos without being asked).

## Live

Live at the app's usual address since 26 December 2026, at Hugo's word. The app before it is tagged `before-life-right`.

Still to do, needs his yes: close off the old data space (its key was in the old page, so anyone who saved that key can still read the old copy): in the Firebase rules require `$key.length >= 40`.
