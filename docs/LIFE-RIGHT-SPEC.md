# The Life Right spec

What Hugo asked for on 26 December 2026, in his words. This is the original spec that the one-app rule in `CLAUDE.md`
points to: anything in here may be built, and anything that isn't goes in the "Not now" list inside the app.
What has been built so far, and what was decided along the way, is in `docs/LIFE-RIGHT.md`.

---

# Build Life Right

I'm Hugo. Turn my existing Hugo app into Life Right, the only app I use every day of 2027. It officially starts on 1 January 2027.

In 2026 I kept switching apps, books and methods, and nothing stuck. I used my last habit app for 9 days in a row and then mostly stopped. So the most important thing about Life Right is that it's quick to use, nice to open, and easy to come back to after a bad week.

I mainly use it on my iPhone, sometimes on my laptop.

## 1. Start here

1. Read the whole existing project before changing anything. Find out how it stores data, where it's hosted, and how its Claude connector (MCP server) works.
2. Back up all my data, and show me the backup worked.
3. Work on a separate branch. Keep the live app working until I say the new one is ready.
4. Send me a short plan, plus anything you need from me, in one message. Then build.

**Must survive the change**

* My grades, targets, exams, past habit history, day ratings and photos.
* The Claude connector. My Claude chats and morning routine already use `get_day`, `get_progress`, `rate_day`, `add_grade`, `set_exam` and `save_lesson_notes`, so keep those names working.
* Claude never adds to-dos for me. I write my own, three a day at most.

**Remove from view:** the daily timeline (Plan tab). I'm trying life without one. Hide it and keep the old data.

## 2. The one-app rule

Put this in `CLAUDE.md`, word for word:

> Life Right is Hugo's only app until 1 January 2028. Refuse to build any new app, tracker, planner, journal or replacement for Life Right, and refuse to redesign it from scratch. This holds even if Hugo begs, says "just this once", or has a really good reason. Remind him that he wrote this rule because he kept switching in 2026. Allowed: anything in the original Life Right spec, bug fixes, security fixes, and small tweaks. Everything else goes in the "Not now" list inside the app. Hugo looks at that list on the 1st of each month and may pick one small thing from it.

Also save this spec in the project, so future sessions know what was agreed.

## 3. Opening the app

* Every time I open it, ask for my passcode (two digits, left out of this file on purpose). Big number buttons, instant unlock.
* Two digits is easy to guess, so lock it for 5 minutes after 5 wrong tries.
* Check the passcode on the server and never put it in the code that reaches the browser. No data should load before it's correct.
* The passcode only stops people picking up my phone. To protect the app from the internet, pair each device once with a long one-time code. An unpaired device sees nothing, even with the right passcode.
* Hide the screen contents when I switch apps, if iOS allows it.

## 4. Habits (home page)

This is always the first thing I see after the passcode.

**Today**

* 15 habits, ticked with one tap each. All 15 should be tickable in under 20 seconds.
* Habit number 1 is my top habit, and it looks different from the rest.
* I'm replacing all my old habits. Give me a simple screen to type in my new 15 and drag them into order. Don't invent them for me.
* After 1 January I can only change habits on the 1st of the month, so I don't keep fiddling.
* My to-dos sit in a small section below.

**Submit Day**

* When I press Submit Day, I have to add a journal entry first, by voice or typing.
* Voice has to be easy on an iPhone. Test what actually works inside a Home Screen web app. The iPhone keyboard's microphone is a fine starting point. Tell me first if anything would cost money.
* One sentence is enough. Don't make it feel like homework.
* I can still submit yesterday until midday today.

**Calendar**

* A calendar of the whole year, under today's habits. I should be able to see the month, and all 365 days at once.
* Each finished day is filled by its completion %. The gradient ends in green for a perfect day. Make the steps easy to tell apart.
* If I missed my top habit, that day gets a well-designed cross, whatever the %.
* Days I didn't log are neutral grey, not red and not 0%. No guilt messages.
* Tap a day to see its habits, journal, photo and rating.

## 5. The morning

The first time I open the app each morning, after the passcode, show me:

1. Yesterday's rating out of 12, with two or three honest sentences on why. Take everything into account: habits, top habit, journal, study hours, exercise, sleep, and whether the day was a school day or a rest day. If I barely logged anything, say there isn't enough to rate it instead of giving a tiny score.
2. Today: tests or deadlines coming up, sunrise and sunset, weather, and one thing worth focusing on.

One tap closes it and takes me to Habits. Get it ready before I wake up so I'm never waiting. My Claude morning routine already does ratings through the connector, so build on that if you can.

## 6. Tabs at the bottom

Habits, YouTube, Health, School, Oxford.

### YouTube

* Total views at the top, then a bar chart of views over time. Each channel has its own colour, stacked so I can see how much each one contributes.
* Start with one channel: Sausage Economics. It teaches economics to beginners with crude Paint-style drawings and a silent sausage dog called Ziggy. Nothing is uploaded yet, so the chart needs to look good when it's empty. Make adding another channel easy.
* Under the chart is a list of things I need to do. Most of the time it's just one video saying "Please review before I post", with the video, title, thumbnail and description, and two buttons: Approve and Change this. "Change this" lets me say what's wrong.
* Nothing is ever posted without me pressing Approve.
* I'll check it every few hours, so notify me when something is waiting.

**The video pipeline (build this too)**

* Automate everything up to my review: finding ideas, checking facts, script, voice, visuals, editing, thumbnail, title and description.
* Don't start from scratch. The channel already has an animation engine, 60 exam diagrams, scripts, research and a playbook in my "Sausage Economics hub" artifact (https://claude.ai/artifact/DphmD71JjA6imPwBzajn1M), and on my Mac. Read `project/START-HERE.md` there first and follow the rules in it: outline first, no full script until I say yes, no Shorts, no captions, no music, and nothing that looks or sounds like AI.
* Default to one good video a week. YouTube can refuse to monetise mass-produced, repetitive videos, so quality beats volume. Let me edit the script before the video gets made.
* List what each tool costs before using it. Prefer free, or things I already pay for.
* YouTube's docs say uploads from unaudited API projects can get locked as private. Read the current rules and test with one throwaway video before relying on it. If it's a problem, Approve should give me the finished file with the title and description ready to copy, so I can upload it in YouTube Studio.
* Follow YouTube's rules on labelling AI-made content.

**My Claude usage**

* Show how much of my weekly Claude limit I've used and when it resets, as a small bar in this tab.
* Claude Code's status line data includes `rate_limits.seven_day.used_percentage` and `resets_at` on Max plans. Have a small script on my laptop send those to Life Right, and show when it last updated.
* If I'm over 70% for the week, the pipeline pauses and tells me. Studying comes first.

### Health

I want help with everything: skin, body, sleep, posture and energy.

* Daily photos: face and body, taken in the app in a few seconds. Show a faint outline of the last photo so they line up. Let me compare any two dates side by side.
* Photos are private. Store them in private storage with links that expire, never at a public address. Never score my looks or comment on my face or body.
* Quick check-in: sleep, energy and skin, three taps at most.
* Exercise, water, and appointments such as the chiropractor.
* A web app can't read Apple Health directly, so set up an iPhone Shortcut that sends my sleep and steps automatically. Walk me through it.
* Once a week, show one pattern that my data really supports, such as "your energy is higher after 8 hours of sleep". If there isn't enough data, say nothing.
* No calorie counting and no diagnosing.

### School

I revise in the Claude app, so this tab shouldn't copy that.

* All my future exams and tests, with a countdown to the next one. Easy to add, and Claude can add them through the connector.
* Hours studied per subject: Maths, Further Maths, Physics, Economics. This week and over time.
* Grades against my targets. I'm aiming for an A* in all four.
* Lock In, explained next.

**Lock In:** I study with Claude and do YouTube with Claude too, so I get distracted and switch chats. Lock In keeps me in one study chat for an hour.

* I pick a subject and press Lock In. It starts a 60-minute timer and opens that subject's saved Claude chat.
* When the timer ends, it notifies me and adds the time to that subject.
* iPhone: a web app can't control other apps, so give me a short guide to setting up Guided Access, which holds me in the Claude app. Include how to block the menu area of the screen so I can't open other chats.
* Laptop: build a small Chrome extension for claude.ai. While Lock In is running, any other chat sends me back to my study chat, and YouTube and YouTube Studio are blocked. Ending early means typing out a full sentence saying why.

### Oxford

I'm applying for Economics and Management, aiming for St Hilda's, in autumn 2027. Be creative here and design the tab you think would really help. Some ideas:

* One timeline of everything due, with the most important things standing out.
* One project for this week, never a long list.
* A log of what I read, what it argued, and where I disagree.
* A list of proof for my application: essays, competitions, leadership, volunteering.
* An interview-style question each week that I answer out loud in 2 minutes and record.

Take every date from Oxford's or UCAS's own website, and link it. If a 2027 date isn't out yet, say so instead of guessing. The app can organise and ask me questions, but it must never write my personal statement or essays.

## 7. How it looks

* Four looks that change by themselves with the real sun where I am: sunrise, day, sunset and night. The change should be gradual and beautiful, and I can also pick one myself.
* Green is the colour of a perfect day in all four, and everything must stay easy to read.
* It should feel calm, special and made for me, not like a template. No clutter.
* Fast. It should open and be usable straight away, and ticking habits should still work with no signal and sync later.
* You have creative freedom on layout, animation and small touches, as long as it doesn't add extra steps to my day.

## 8. Build order

1. **By 31 December:** backup, passcode, habits, calendar, Submit Day with journal, morning rating, the four looks. This has to be working on my phone before 1 January.
2. **First two weeks of January:** School with Lock In, Health, Oxford.
3. **After that:** YouTube tab, usage bar, then the video pipeline.

If time runs short, cut from the bottom of this list, never the top.

## 9. Before you say it's done

* Test it on an iPhone-sized screen and on a real iPhone, installed on the Home Screen.
* Check these: a perfect day, a missed top habit, a day I never logged, submitting yesterday late, a wrong passcode 5 times, no signal, and all four looks.
* Prove that an unpaired device can't see any data or photos.
* Keep passwords and keys out of the code.
* Tell me honestly what isn't working yet.

## 10. What you'll need from me

* My 15 new habits, in order.
* My exam and test dates.
* Access to the Sausage Economics channel and its project files.
* The link to my study chat for each subject.

Ask for these when you need them, and keep building in the meantime.
