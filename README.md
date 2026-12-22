# Mono

A companion to help you focus and get stuff done during the day. It learns the
shape of your day, fills the free time with focus blocks, and asks you to name
one thing each block is for.

Local-first: everything lives in your browser. No account, no server, no sync.

```bash
nvm install        # Node 24, read from .nvmrc, the version CI uses
npm install
npm run dev        # http://localhost:5173
npm test           # unit + property tests
npm run test:e2e:dev -- [filters] # Playwright against Vite for fast, targeted feedback
npm run test:e2e   # Playwright, builds and previews first
npm run build      # production bundle + service worker
```

Use `test:e2e:dev` while iterating on UI work. `test:e2e` remains the
production-faithful browser check: it builds the app, serves the bundle, and is
the suite CI runs on every pull request and before deployment.

Documentation is split by audience and ownership:

- **[CLAUDE.md](CLAUDE.md)** — the short repository map and invariants for
  agents.
- **[docs/extension.md](docs/extension.md)** — the current cross-file contract
  for the Chromium extension.
- **[docs/decisions.md](docs/decisions.md)** — why things are the way they
  are: settled decisions, traps, and what was deliberately not built. Read the
  relevant section before changing something that looks odd.
- **[docs/manual-qa.md](docs/manual-qa.md)** — checks that need a real browser,
  audio output, or always-on-top window.

[`docs/requirements.md`](docs/requirements.md) preserves the original brief; it
is not the current specification. Local implementation facts stay in source
docblocks beside the code they describe.

## How it fits together

Two decisions explain most of the code.

**The plan is a pure function, not stored state.** `derivePlan()` in
[src/domain/planner.ts](src/domain/planner.ts) recomputes the entire future from
`(now, regions, commitments, settings, history, overrides)`. Nothing mutates a
schedule; every deviation — a break taken, a commitment added, a block abandoned
— just re-derives. The timer and the timeline render the same derived structure,
so they cannot disagree.

**Timers are absolute timestamps, never accumulated ticks.** Every segment
carries `startedAt` and `endsAt`; the UI renders remaining time from
`endsAt - Date.now()` or elapsed time from `Date.now() - startedAt`. The
one-second tick in [src/hooks/useNow.ts](src/hooks/useNow.ts) exists only to
trigger a re-render, so a throttled or skipped tick makes the display briefly
stale but never wrong.

```
src/domain/      pure: types, event log, planner, state machine, time, vitals
src/store/       the only place that reads the clock, makes ids, persists
src/hooks/       the ticker, reconciliation, notifications
src/ambient/     rooms, procedural sound, theme, controls, shared scene geometry
src/components/  the two panels, the stage prompts, the guide, the tasks, timeline and routine pages, the companion
src/pip/         the always-on-top mini window
src/contract/    the one type the browser extension shares with the app
src/blocking/    publishing what the session is doing, for the extension
extension/       the Chromium site blocker: worker, bridge, interstitial
```

The UI is two panels. The **stage** on the left is the one thing that changes
with the session phase — every question Mono asks happens there, in the space
the timer occupies, not in a modal over the top of it. The **calendar** on the
right lays the same derived timeline out against real hours, so a 45-minute
block looks like 45 minutes and the gaps read as gaps. While a question that
chooses tasks is open — what you are working on today, or what a block is
for — the calendar's column can turn over to **All Tasks**, the whole backlog as
a tree, from a switch in its header: both questions open on it, and the column
is the day again when the question closes.

There is a third surface, and it is deliberately somewhere else. **Pop out**
opens the timer as an always-on-top window — Chromium's document
picture-in-picture — that stays above whatever you switched to. It is a
reduction of the stage rather than a mirror of the app: it shows the phase, the
timer, the purpose, the cat, and the controls for whatever Mono is currently
asking, on whichever question the stage is on. What it declines to answer is
anything that needs the calendar or the backlog beside it — the day's hours and
commitments, today's tasks, a block's tasks — so for those it shows where the
answer stands and hands it back to the tab, keeping the timers today's and the
purpose questions carry.

Click the running timer on the stage or in the pop-out to switch between time
remaining and time spent in the current block or break. Both views switch
together, and the guide's header follows the same choice.

It arrives on its own when a block starts, which is a setting and is on by
default: a block is time you spend somewhere else, and an ambient timer is what
makes that time read as a block rather than an unmarked stretch of afternoon.
That start is also the moment it can reliably arrive. A browser grants the
window in answer to a click; the automatic route Chrome offers is reserved for
pages capturing a camera or microphone or playing audible media, which a timer
that is usually silent cannot count on. So Mono does not pop it up when you
minimise the tab, and does not pretend to.

Both panels edit themselves in place. The calendar's `Hours`, `Break` and
`Commitment` expand under its own heading rather than opening a window over
the page — every one of them asks a question about the day, and the day is
drawn directly below the answer. A commitment or a break can also be dragged
along the axis with a mouse, for the lunch that runs late, and the day grows
under a drag held at its end. **Settings is the only dialog left**, because it
is the only genuine aside. It is sized to the viewport rather than to its
content — the title stays put and the body scrolls — and it closes three ways:
the ×, escape, or a click on the backdrop.

One breakpoint decides who scrolls. From `lg` up the app owns the viewport: the
two columns sit side by side and each scrolls inside itself, so the timer stays
put while you move around the day beside it. Below it the columns stack, and
pinning the height there would mean two short boxes with their own scrollbars
inside a page that does not move — so nothing is pinned, both panels are as tall
as what they hold, and the document scrolls. Every `lg:` in `App`, `DayCalendar`
and `GuidePage` is that one decision.

The **guide** is the exception that proves the rule: it is read rather than
answered, so it is a page at `#/guide` rather than a dialog. `App` swaps the
view while the session and its timers stay mounted, so a block keeps running
while you read it, and the guide's header shows the timer while it does. Its
examples are built from the current settings, so changing a duration changes
the explanation too.
A decision like "do you need a break?" is only answerable while you can see the
rest of the day, so it never gets covered up.

The **tasks page** at `#/tasks` is a page for the guide's reason: you go there
and stay a while. It is the backlog as a board — areas of life, each with an
inbox of the tasks that sit directly under it, then its epics, each epic's
outcomes, and tasks at any of those levels.
Each area is a band split by a rule: epics and the inbox
down the left, and level with each, its outcomes as columns of tasks. Epics and
outcomes are finished by hand; finishing or archiving one hides everything
inside without changing it, and deleting one, or an area, deletes its subtree.
The board shows only work — open tasks, and today's finished ones crossed out
beside them — and an area, an outcome or an epic's own tasks folds down to
what heads it, while an epic folds every column in it and keeps its outcomes
in view, every epic in an area at once if asked; everything done,
dropped or archived is the backlog's other view, **Put away**, from a switch
beside the page's title, laid out as the same board and crossed out.
Areas, epics, outcomes and tasks are put in order by dragging, there or in All
Tasks, or a step at a time from the keyboard, and today's list follows that
order.
The stage sees today's tasks and the tasks a block is for, and lets you write
or find one there; filing and tidying happens on the page, away from the timer.

The **routine page** at `#/routine` is what an ordinary day looks like: the usual
working hours, and the commitments that come round on a schedule — every
weekday, Tuesdays and Thursdays, the first of the month — written once. Each day
derives its own hours and occurrences from it rather than having them copied
in, and can change its own without touching the routine. It is a tool in the
header, and the day's questions about hours and commitments link to it too.

The **timeline page** at `#/timeline` is where epics will be laid out over
time. For now it holds **Later**, what was put down to come back to, waiting to
be filed into an area, epic or outcome as a task, let go or deleted.

Every page has a sun in its bottom-right corner that opens a small card with
two tabs: **Today**, today's tasks grouped under the intentions some of them
are given, and **Draft**, a notepad for working tasks out before they go into
the backlog. It stays open as you move between pages, and the draft is kept on
the device as it is typed.

The header itself is places on the left — **Today**, **Tasks** and
**Timeline** — and tools as icons on the right: Later, the room's swatch, the
pop-out, the routine and Settings, each named on hover. On a phone the places
take a row of their own under the tools. The guide is linked from the top of
Settings.

Session state is a fold over an append-only event log
([src/domain/events.ts](src/domain/events.ts)). The log is persisted and the
rest of the session is rebuilt from it on load. It is also the raw material for
history — completed blocks, the purpose and tasks each one was given, the tasks
each day chose and how it grouped them, and what the companion knows about how
the day has gone.

The backlog is the one thing that is not in the log. Tasks are long-lived
records edited in place, so they live in IndexedDB as current state
([src/store/tasks.ts](src/store/tasks.ts)), and the log refers to them only by
id. What is put down for later lives beside them, for the same reasons
([src/domain/later.ts](src/domain/later.ts)). Export carries all of it.

## Behaviour worth knowing

The full description of how Mono behaves is the guide at `#/guide`, and it is
built from the current settings — change a duration and the explanation changes
with it. That is the copy to trust. These are the rules everything else is
shaped around:

- **Blocks are `deep` (45m) and `short` (20m).** Free time is filled by
  enumerating every combination that fits and ranking it. The default,
  `prefer-deep`, takes one deep block over a free hour rather than shredding it
  into three short ones. `maximise-focus` in settings does the opposite; it wins
  on raw minutes, usually by never scheduling a deep block at all.
- **Working hours are the positive space.** Mono plans inside declared work
  regions and nowhere else, and the end of the last region is the planning
  horizon. An unstructured evening is simply a gap between two regions. With no
  regions there is no plan — an empty day rather than a guess.
- **Margin is always rounded down.** A 50-minute gap holds one block and five
  dead minutes, never more.
- **Breaks are never planned for you.** The timeline shows the maximum focus the
  day can hold, so taking a break is a visible trade — the duration prompt tells
  you what it costs before you commit.
- **A pinned break and a commitment never share a minute**, and the rule is kept
  from both ends: adding or moving a commitment moves the breaks it lands on to
  just after it, and a break cannot be placed or dragged onto one, or onto
  another break, or onto what has already happened. However a log is replayed,
  no rest ends up inside a meeting.
- **Ahead of now the calendar is the plan; behind it, the record.** A
  commitment, and a break taken, can be moved, edited or removed afterwards to
  say what really happened; a block stays as it ran, and whatever is running
  belongs to the stage until it ends. A planned break whose time passes asks
  whether it was taken, and joins the record only when told so.
- **Blocks can be abandoned but not paused.** A paused timer means `endsAt` is
  no longer a fixed instant, which is where timer bugs come from.
- **Coming back after being away never auto-completes a block.** If the app was
  frozen, the machine slept, or the tab was simply closed across a block
  boundary, it asks what happened and records the unaccounted stretch, so the
  day still adds up.
- **The plan resets at midnight**, but never mid-block, and history is kept.
- **The day opens with three questions** on the stage: what is already fixed,
  today's hours, then what you are working on today. Commitments come first
  because they are the part of the day you cannot move, so they decide how much
  is left to declare, and today's tasks come last because they depend on the
  other two. None gates another, all stay reachable between blocks, and the
  calendar follows the hours question as it is typed.
- **A day is answered with tasks; intentions are optional names for some of
  them.** Starting the day needs one task chosen for it, ticked or written in
  All Tasks, the whole backlog in the calendar's column and kept from there; an
  epic or outcome can be ticked whole. Tasks can
  then be dragged into intentions, one at a time or a whole place at once,
  which may be narrower than an outcome or wider than an epic; an epic's or
  outcome's heading in today's list makes it an intention of its own name in
  one press, and its × takes what it heads there out of today. The
  next day offers what was left unfinished, and adds nothing by itself. The
  question carries its own timer, which stops at zero and records nothing.
- **Every focus block is for at least one task**, ticked in All Tasks beside
  the prompt or written on the spot — a task from outside today joins it as
  it is ticked — or a whole intention at once from today's list under it,
  or dragged onto the prompt from either, plus a purpose of its own that
  starts as the tasks' titles, or the intention's name when all of it is
  ticked and it holds more than one. Ticking a task done belongs to the backlog and finishing a block to
  the block; neither writes the other.
- **A block can be written in while it runs.** A log field takes a line about
  how it is going, and a counter counts each urge to leave the task, with a −
  for a mis-tap; both are on the stage and in the pop-out, where pointing at
  the purpose shows the block's tasks. The calendar's column can turn to All
  Tasks while a block runs, where a task can be taken on by the block or let
  go — the only place a running block's tasks change, besides taking one out
  of today, which lets it go too — and never its last one. A task written there waits in the backlog until it is ticked. The calendar draws
  them on the block at the minutes they happened, and pointing at a log's mark
  shows it, to edit or delete. The count is noticing, not a score: nothing else
  in Mono reads it.
- **A tangent is put down, not filed.** `Later` in the header, or `⤴ Later`
  beside `✎ Log` while a block runs, keeps a line that is about no block: an
  idea, a question, something to look into. It waits on the timeline page,
  with what the block was for beside it if it came from one, and is never drawn
  on the calendar. Filing it into an area, epic or outcome makes it a task
  there.
- **Recurring commitments come round by themselves.** A series written on the
  routine page appears among the commitments of every day it falls on.
  Editing or removing it on the day changes that day only; changing the series
  reaches every day still following it, but never anything of it that has
  already begun.
- **Outside working hours Mono says so** and names the next stretch, rather than
  offering a block in time you declared unstructured. The way to work anyway is
  to change the hours.

## Working hours

The routine page holds the recurring daily shape — a list of stretches,
`09:00-18:00` by default. Every day starts seeded from it. Editing a day's hours — from the
opening question, or from the calendar's `Hours` afterwards — overrides that day
only; the midnight reset drops the override so tomorrow starts from the default
again.

Regions do not wrap past midnight — the plan is scoped to a calendar day, so a
late stretch ends at 23:59 rather than running into tomorrow. Moving a
stretch's start moves its end with it, keeping its length up to that 23:59.
Stretches that overlap are planned as one, and the editor says so; one that
ends at or before its start is marked and left out.

## Rooms, ambience and the companion

The header's `Room` menu offers four curated dark rooms: Mono, Hearth, Tide and
Fern, with a palette swatch beside each choice. A room is one coordinated
palette and pixel environment rather than a loose accent picker, and it follows
the timer into the always-on-top window. The rooms are built from one shared
lightness ramp turned to each one's own hue, so they differ in temperature
rather than in how loud they are: every room's walls, edges and text sit at the
same lightness, and only the hue moves. Each one implies its subject rather than
announcing it — Tide is a room you would call black before you called it blue,
and Hearth and Fern are held to that same restraint. Getting there takes less
colour in a brown or a green than in a blue, so those two carry less of their hue
than Tide carries of its own, and Mono carries least of all because it is the one
that should disappear. Mono is the default, and whichever room you pick is
remembered.

Ambient sound is off until it is explicitly chosen. Brown noise, pink noise
and rain are synthesised locally with Web Audio; there are no streamed tracks
or audio files. The speaker at the top-right of the Room menu switches ambience
off, or back on to `Room sound` — the current room's own suggestion — with the
individual choices below it. It fades in only while a focus block
is running and fades away for prompts and breaks. The timer's speaker icon controls a tab-local mute that is separate from the block-end chime. That mute governs automatic block ambience; choosing a sound while idle is an explicit request to hear its six-second preview.

A pixel cat in a small room, in the corner of the stage. It changes with what
Mono is doing, and during a block it walks the room from left to right as the
time passes — so it is the progress indicator as well as the character.

The cat sprite is authored as text, one character per pixel, in
[src/components/Companion/frames.ts](src/components/Companion/frames.ts); the
small room and trail are SVG rendered from shared, DOM-free geometry in
[src/ambient/scene.ts](src/ambient/scene.ts), so the app and visual-QA sheet
cannot drift. What it knows about the day is a fold over the same history the
timeline is drawn from, so there is no companion state to store or migrate. The
app icons are generated from the same frames, which is why the tab icon is the
same animal.

The room around it grows at one, three and six completed focus blocks, while a
small trail keeps the sequence of focus, reflection, rest and honest gaps. Both
are derived from today's history and reset at midnight; neither adds stored
game state or takes anything away after an abandoned block. A break taken off
the record takes its own mark with it. After the final
working region, the same facts become the `Day done` postcard.

The rule it keeps: lively at the seams of a block, dull in the middle of one. It
reacts, it never interrupts, and it stops moving entirely under
`prefers-reduced-motion`. The companion has a few small interactions left for
the user to discover; none writes progress or changes what the day earned.

```bash
npm run companion   # visual QA sheet for rooms, progression and companion frames
npm run icons       # regenerate the favicon and PWA icons from those frames
```

## Blocking sites during a block

There is a Chromium extension in [extension/](extension/) that blocks sites you
name, and only while a focus block is actually running. Build the store version
with `npm run build:ext`, or use `npm run build:ext:dev` when running Mono on
localhost, then load `dist-extension/` unpacked. The blocklist is your own and
nothing is shipped in it.

The interesting part is how little the two halves say to each other. Mono
publishes its current blocking intent when the session changes and when the
extension asks it to republish. A running intent carries an **absolute end
time** — the same instant the timer counts to. The extension never counts down,
never asks whether Mono is still there, and never needs the tab to stay open.
Close it, sleep the machine, let Chrome kill the extension's service worker:
the intended end is still exactly right because it was never a duration. That
is the timer invariant again, one process further out.

What is exact is the timestamp, not the tidying up. Mono's stop message asks the
worker to remove the rules promptly; with Mono closed the extension falls back
to an alarm, and Chrome may delay an alarm by an arbitrary amount. The alarm is
scheduled to retry at one-minute intervals until a successful reconciliation
clears it, but that interval is not a delivery guarantee. Blocking is never
armed before Mono announces a block; removal after `endsAt` is deliberately
best-effort rather than falsely exact.

Several Mono tabs can disagree because each holds its own in-memory session.
The extension orders competing blocks by when they began and scopes ambiguous
messages to the page instance that armed the current one, so a stale tab cannot
silently cancel a newer block. The current arbitration and failure model is in
[docs/extension.md](docs/extension.md), and the reasons behind it are in
[docs/decisions.md](docs/decisions.md). Expiry cleanup has the same best-effort
timing described above.

Mono itself is never blocked, whatever the list says. Blocking ends by asking
Mono to abandon the block, so a rule that caught Mono would block the way out of
itself — and the entry that did it need not even name Mono, since naming a site
covers everything under it. Every rule carves Mono out, so blocking a domain
Mono happens to live under blocks the rest of it and leaves Mono reachable.

Mono does not know whether the extension is installed. It publishes into its own
window and carries on identically either way, which is why there is nothing
about blocking anywhere in the app's interface.

When a blocked site is opened, the extension shows the purpose you typed rather
than an error page — that sentence is the only argument it has worth making. Its
one button ends the block through Mono itself, so the day records a block cut
short exactly as End early would. There is no timed pass, for the same reason
there is no pause.

Showing that page needs Chrome's permission for the site, so site access is
requested one hostname at a time from the click that adds it. Decline and the
site is still blocked — it just gets Chrome's error page instead of the
reminder. No broad site access is granted at install, and removing a site gives
its permission back.

The manifest requires `declarativeNetRequest`, `storage`, and `alarms`. None can
read browsing history. The extension holds no `tabs` permission and watches no
navigation. A content script runs only on Mono's declared origins so the timer
can reach the worker; Chrome may name those origins in the install prompt. The
full permission and authority boundaries are in
[docs/extension.md](docs/extension.md).

## Limitations

If the browser refuses to save — a full quota, or site data blocked — Mono says
so in the header and keeps running on the session it has in memory. The log
and the backlog are the two things here that cannot be rebuilt from anything
else, so the warning leads to Export rather than to a retry. The backlog's
writes are retried with the next one, and the warning clears only once every
task held in memory has reached the disk. There is no cap on the log: a heavy day
is a few kilobytes, and truncating the journal to make room would cost more than
it saves.

Background notifications are best-effort. Without a push server a notification
fired from a frozen tab can be delayed or dropped; the guarantee is the
reconcile-on-wake path, not the notification.

## Verifying by hand

Some of this cannot be tested. A browser test cannot hear a loop seam, and
Playwright is never given a real picture-in-picture window — the e2e specs stand
it in with an iframe. [docs/manual-qa.md](docs/manual-qa.md) is the list of
checks that close that gap: the timer across sleep, the pop-out across monitors,
every ambient sound, reduced motion, the end-of-day card, and the installed
site-blocking extension.
