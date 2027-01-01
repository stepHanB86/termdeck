# TARVI

**A fullscreen tiling dashboard for your terminals, built for working with AI coding agents.**

TARVI puts all your terminals into one window as tiles that always fill the whole window. It opens maximized and remembers its size, position and fullscreen state (`F11`).
Drag a tile to move it, drag a divider to resize it, pull it out into its own window and dock it back later.
It sees which tiles run **Claude Code** or **Codex**: each tile shows the model, the context size and whether
the agent is working. A bar at the top shows your **session and weekly usage limits for every account** you have
used with each provider, including several accounts per provider.

![TARVI with four tiles: a Claude Code session, a Codex session, git and a dev server](docs/screenshot.png)

---

## Why

If you run several AI agents side by side, you end up with a pile of overlapping terminal windows:
some half off-screen, some buried, and no quick way to tell which agent is busy, which one waits for you
and how much of your plan is left. TARVI replaces that with one tidy, keyboard-friendly dashboard.

## Features

### Tiling that always uses the whole screen
- Every terminal is a tile in a split layout. There are no gaps and no overlapping windows.
- **Resize:** drag the divider between two tiles. Double-click a divider to reset it to 50/50.
- **Move:** drag a tile's title bar onto another tile. Drop it on an **edge** to dock it on that side, or in the
  **center** to swap the two tiles. A highlight shows where it will land.
- **New terminal:** splits the focused tile along its longer side and opens in the **same working directory**.
- **Arrange:** one click lays out all tiles as an even grid.
- **Zoom:** double-click a title bar to maximize a tile temporarily.

### Detach and dock
- Drag a tile to the top edge (a drop zone appears), or click **⇱**, to move it into its **own window**.
- The shell keeps running, and the screen contents and scrollback go with it.
- In the detached window, **⇲** docks it back into the dashboard.

### Pull in terminals from other windows
**⇲ Übernehmen** (*take over*) lists everything running outside TARVI:
- **Claude Code sessions** with their title, folder, status, model and context size.
  - **Idle:** one click ends the old process, closes its terminal tab and continues the session in a new tile
    with `claude --resume <id>`, with the full conversation history, the same folder and the same CLI flags.
  - **Busy:** *"when done"* waits until the agent is idle and then takes it over by itself. *"Now"* interrupts it.
- **Plain shells:**
  - **Idle:** opened in a new tile in the same folder, and the old window is closed.
  - **Running a program:** only the folder is opened, so nothing gets killed.

### AI agent status per tile
Tiles running an AI agent show a badge in the title bar:

```
● CLAUDE  opus 5.5   63k ctx · 8k out
● CODEX   gpt-6-astra  48k/258k ctx · 3k out
```

- Green dot: idle. Pulsing amber: working.
- `ctx`: the current context size (out of the window size where known). `out`: output tokens generated in this session.
- **Click the badge to switch the model.** For Claude Code you pick Opus, Sonnet, Haiku or Fable, and TARVI
  types `/model <id>` into that session. For Codex it opens Codex's own `/model` picker.
- The top bar sums it up: number of agents, how many are working, total context.

### Team view: lead your agents like a company
Switch with **Terminals | Team** in the top bar or `Ctrl+Shift+E`. Every agent becomes a member of staff in a department.

- **Org chart:** departments, their staff, what each one is doing right now, the plan and its progress, and
  sub-agents below the agent that started them. Whoever needs an answer is listed at the top.
- **Delegate:** write to one agent, hire a new one with a task, or drag a task from the list onto a card.
- **Hand over:** drag one card onto another. The result goes along. If the first agent is still working, the
  hand-over waits and runs by itself when the result is there.
- **Colleagues talk:** both sides of a hand-over speak one short sentence. If the receiver is missing something, it asks
  the sender, whose real session answers. After two questions it comes to you instead.
- **Step in:** answer questions with one click, stop an agent, or open its terminal on top of the chart.
  TARVI never types into an open dialog or over a half-written line. The order waits instead.
- **Zentrale:** a coordinator you can talk to. It knows the reports of all departments, your tasks and the open
  points from your meeting minutes. It suggests steps and carries them out only after you confirm.
- **Servers and commands:** see which servers each agent started (test server, database, test browser), their address,
  whether they are reachable from the network, and how long they have been running. Open or stop them with a click.
  Servers whose agent is gone are listed as left over.
- **Background work stays visible:** an agent whose command or sub-agent is still running keeps a moving border, a dotted
  line and a row per command with its running time.
- **Voice:** click the sphere, press `Ctrl+Shift+Space` in the team view, or say it. Speech recognition runs locally. Speech
  output is local with Piper (`./install-speech.sh`) or uses Fish Audio's free model (`s3-pro-free`, fair-use limits apply, no paid fallback): 104 studio-clean voices are included (everyday, dialects, AI, youth and street, characters), add your key under
  *Anschlüsse* (stored encrypted) or set `speech.keyFile` in `settings.json`.
  Departments, agents and the Zentrale each get a voice. A voice can be shared; the list shows who already uses it, and
  automatic picks prefer unused ones.
- **Conversation mode:** a second channel listens to the system sound, so the Zentrale hears the other person in a call.
  Only your own microphone can confirm or command.
- **TARVI knows itself:** a built-in handbook (`hilfe.js`) is part of the Zentrale from the first start. Ask “How do I connect my AI?” or “I only want to hear the results”. It explains, opens the right window, or changes the setting itself. Without a connected AI it answers from the handbook. Lasting permissions still need your yes.
- **A name for the Zentrale:** click the name above the sphere or say "Du heißt jetzt Aurora". It then answers to that name.
- **Spoken reports:** a finished agent sums up its work in a few sentences. The speaker icon plays it again.
- **Files and clipboard:** attach or paste files and copy any transcript.
- **A calm control center:** the core is a glass sphere that always shows whether it is listening, speaking or off.
  Inside the sphere, soft veils of color drift slowly. Light runs along the lines to every agent that is working. It falls back to plain CSS without WebGL.
- **Make agents your own:** the pencil on a card (or a right click) changes name, voice, colour, robot face, symbol or
  picture, department and responsibility. Pictures are stored locally in `team/bilder`.
- **Arrange everything by hand:** drag a department by its header to the left, right, up or down, with all its agents.
  Drop a card between two others to sort it or to place it in another department. The order survives a restart.
- **Recurring jobs and workflows:** “Mia should check the website every hour. If something is broken, Jonas fixes it.”
  Runs at fixed times or intervals, when files appear in a folder, when someone finishes, or by hand. Each step gets the
  result of the previous one, steps can have a condition, and a run with nothing to do ends silently. Workflows run while
  TARVI is open. One missed start is made up for within twelve hours.
- **People on the team:** add real people with their email address or phone number. They get jobs like agents do, and
  their answers feed the next step. An optional answer page (off by default, plain HTTP, meant for your own network or
  VPN) lets them open their jobs by a private link and enter results and files.
- **Waiting for you, top right:** permission requests, questions and answers that end in a question from any agent show
  up there with the command and matching buttons. Or say “Mia may do that”, “decline”, “option two”. A bare “yes” only
  counts if exactly one agent is waiting, and an answer never applies to a question that changed in the meantime.
- **Better ways to answer:** besides yes and no, an open question offers two or three suggested answers, a field for your own words, “you decide” (never for risky steps) “answer later”, and “don't answer” (can be undone; the agent is told that silence is not a yes). Works in **Für dich**, in the chat, by voice and on the phone.
- **Outdated questions disappear by themselves:** if you settled a question elsewhere, a small model compares it with what was said since and removes it, with the reason. When in doubt it stays. *Wieder öffnen* brings it back for good.
- **Cancel a voice input:** every running recording has a visible **Abbrechen** (or `Esc`), also while it is still being recognized. Nothing is sent or inserted.
- **Fewer permission prompts (*Freigaben*):** choose once for the whole team whether Claude agents work on their own (Claude
  Code's `auto` mode, which still checks and blocks risky steps), ask every time, or keep what Claude Code is set to
  (the default). Tick areas such as deleting, publishing or installing, or add your own commands, that must always ask.
  The choice survives waking, new hires and restarts, and covers Codex agents too (Codex reviews its own requests). Agents with a mailbox or phone keep their stricter rules.
- **Allow once, remembered for good:** a permission card offers “never ask about this again”, a question with a yes or no offers *Ja, und künftig immer*
  (kept in your own words, for one agent or the whole team), and an agent with a mailbox may be allowed to ask a certain colleague without asking you first.
  Everything you allowed is listed under *Freigaben* and can be taken back there. Agents that are working switch over as soon as they are free.
- **Music steps back:** while an agent speaks (and almost to silence while you speak), all other audio (music, YouTube, films) is lowered smoothly and comes back afterwards.
  Linux: PipeWire. macOS: Spotify and Music by their own volume, everything else from macOS 14.4 on; macOS asks once whether TARVI may capture system audio, nothing is recorded for this. Volume sliders stay untouched, calls only step back a little while an agent speaks; switch it off under *Stimmen*.
- **Hear the discussion or just the result:** under *Stimmen* you choose whether conversations between agents are read aloud. Without them you only hear what is meant for you.
- **Nobody stalls unnoticed:** an agent that needs something from you (even without a question mark), was cut off, ran into
  a usage limit, never received its job or went silent for 15 minutes shows up at the top right with a button. Or say
  “Mia should carry on”. After a usage limit it can continue by itself.
- **Short acknowledgement:** when an agent picks up a job, it says so in one short sentence.
- **The card shows the latest job** as a short headline, below it the result or the current step, real progress read from
  running commands (“37 of 130, about 8 min left”) and previews of delivered images, PDFs and pages.
- **Fewer confirmations:** harmless requests to the Zentrale start right away and can be undone. Publishing, deleting,
  sending to people and spending money still ask first.
- **Misheard names** are matched by sound and learned; the list is under *Wissen*.
- **While you were away** and **new version ready** (with a restart button that knows who is still working) appear top right.
- **First start:** one page. Connect an AI (Claude, OpenAI or open and local models through OpenCode), keep the suggested
  team of four departments (private life, video production with a YouTube channel, your own company, your job) with 22 agents, their
  portraits, voices and skills, and start. Sessions TARVI has already found stay in the team. Nobody runs until
  they get their first job.
- **Templates:** *Vorlagen* offers ten ready-made departments (the four above, office, software, websites, marketing, law,
  learning), or the whole starting team at once with *Komplettes Team*, with agents that have a fixed responsibility and, if you like, a routine such as “go through the mail at
  8 am”. Names and responsibilities can be edited before you create them; your own departments can be saved as templates.
  On the very first start the selection opens by itself.
- **A mailbox that cannot be read is a problem, never “nothing to do”:** TARVI itself checks whether every mailbox was
  really read during a flow. If not, the flow ends as failed and shows up top right with *look again*. A mail reader that
  runs without its sandbox is restarted automatically before it gets its next job.
- **Mail readers are locked in:** an agent that may read mail gets nothing but a terminal inside Claude Code's sandbox (needs `bubblewrap` and `socat` on Linux): its own folder, its own mail tool, no internet, no other tools. You choose the mailboxes one by one. TARVI checks which process is calling, so another agent cannot use that tool.
- **Mailbox, read only:** connect IMAP mailboxes under *Anschlüsse*, assign each to a department and decide per agent who may read. An agent only
  reaches the mailboxes of its own department. Agents can list,
  search and read mail and save attachments; they cannot send, delete or mark anything. The password is stored encrypted with
  the system keyring and never reaches an agent, and agents with mail access have no web tools. Needs Python 3.
- **Always reachable:** an agent running in another terminal is brought in with its full history on its first job, once it is idle.
  If a session ends or its terminal does not come back after a restart, the agent stays on call. TARVI runs only once; a
  second start brings the open window to the front.
- **Thrown jobs:** a job flies as a ball from the orb to the agent, a handover from agent to agent; the lines stay.
- **Immer erlauben:** if Claude Code only offers yes or no for a command, the card adds this button. after a confirmation, TARVI remembers the command for all Claude agents in all projects; it applies the next time an
  agent starts. Deleting, `sudo`, downloads and similar commands cannot be allowed this way. The list is under *Freigaben*.
- **Prepared tasks (*Aufgaben → Auftrag vorbereiten*):** long text by typing or voice, files, who does it, and when it starts: when you click **Starten**, once the agent is free, right away, or at a set time.
- **First start on a new computer:** Claude Code asks for its setup and once per folder whether it may work there. TARVI shows that question under **Für dich**; after you confirm it, waiting agents start by themselves and get their tasks. **Nicht jetzt** lets the agent sleep on; the next task asks again. The phone app shows the question, but you confirm it on the computer.
- **No sound?** If Fish Audio rejects the key or the free limit is reached, the chat says so and offers the next step.
- **Mute one agent or everybody:** while an agent speaks, a button with its name sits next to **Alle stumm** at the top, on its card and on its terminal. It stops at once; the others keep talking. The crossed-out speaker brings the voice back. Also by voice (“Mia stumm”, “Mia wieder laut”).
- **Six designs, each dark and light, each with its own control room, data lines and card shape:** Graphit (gyroscope), Petrol (copper), Instrument (measuring grid), Werkbank (iris shutter), Klarglas (glass) and Schlicht (no pictures, just the essentials). For every design you also pick the look of the control room: *Flach* (a calm circle), *Klassisch* (the design's own shape), *Plasma* (arcs in glass that repel each other, rise with the heat and reach for your pointer) or *Partikel* (2,600 particles on springs in a flow). Choose under **Design** at the top left of the team view or by voice (“use the petrol design”, “switch to light”); terminals stay dark. All colors come from `themen.js`; after changing it, run `node themen.js` to update the phone app.
- **Readable chat:** steps are summed up in plain words (“Read 3 files and ran a command”), code blocks are folded and paths become file names. *Technical details* in the chat's menu brings everything back.
- **Folders you have not trusted yet** never block an agent: it starts without them and the chat offers a button. You confirm in Claude Code itself, once.
- **The Zentrale works by itself:** ask for a drawing, a PDF, a file or anything else a coding agent can do. It starts right away in its own Claude Code session (folder `Zentrale`) and reports back. Permission prompts of Claude Code still come to you.
- **Areas:** departments hold areas (German: „Bereich“), and areas can hold further areas, up to four levels. The same name may exist in several departments. When you add one, names used elsewhere and the projects of the department are offered as one-click suggestions; a project brings its folder along. Each area has its own frame and collapses to faces. Working agents are on top as full cards, free ones are slim rows, and only the path to a working agent lights up.
- **For all departments:** agents and people can also belong to no department and work for everyone, for example a lawyer. They sit in their own row below the center. Drag a card there, use the “+”, or say “make Mia available to all departments”; dragging it onto a department moves it back. They know the essentials of every department, and mailboxes only when shared or released individually.
- **Portrait templates:** 75 portraits (generated, no real people) are included. For your own, put images (up to 500 KB) into `~/.config/termdeck/team/vorlagen/` and pick one under *Bild* when editing an agent. The file name becomes the title.
- **Agents talk to each other:** “Mia and Jonas should discuss how we test” starts a real conversation with alternating turns (up to 8 by default), each from the agent's own session. Out loud they only say the essentials, at most two short sentences per turn, in plain language you can follow by ear. All details still travel between them as text and unfold under each turn. You can read along in the chat and end it at any time; afterwards the first agent sums up or carries on with its task.
- **Responsibilities at a glance:** every card shows what the agent is for (a few words next to the name), all of its projects, and
  the current or last task. Click the projects on a card to change them. **Projects** in the top left lists every project with the
  people who look after it, so you can assign or remove them in one place.
- **Phone and WhatsApp:** the third view connects your own phone system and your own phone. Three places to run it, same interface. Choose under *Einstellungen → Telefon-Ort*, and switch at any time:
  - **On this computer:** TARVI registers like a regular IP phone (SIP/UDP, G.711) at a FRITZ!Box, a PBX or a SIP provider and
    links to WhatsApp as a companion device via QR code. Talk yourself, or let the assistant call and answer (needs your own OpenAI
    API key). It runs while TARVI is open. Passwords go into the system keyring. The WhatsApp module (Baileys, unofficial) is only
    downloaded when you click install. No server needed; two optional switches start TARVI at login and keep the computer awake.
  - **On a server at home:** the same service in its own container (`telefon/server`), running around the clock even when TARVI is closed. TARVI reaches it over SSH, no open port. Credentials you enter go to that service only. Contacts and call profiles move over from a TARVI server. Setup: `telefon/server/LIESMICH.md`.
  - **Through your TARVI server:** line and pairing stay there; TARVI uses your existing SSH access.
  - **Switching** takes contacts and call profiles along to this computer or your own service, without duplicates. Phone line, voice service and WhatsApp are set up once at the new place. Nothing is changed on the server you leave, so switch off call answering there. The way back is one click.
  Every call gets a written record (result, agreements, open points, tasks) you can edit, copy or save as PDF. The voice is chosen per
  call. WhatsApp shows your chats with replies, reactions, emoji, files and voice messages.
  A prepared WhatsApp goes out when you say “yes” or “send”, no click needed.
  Say it in your own words: “Call Alex and ask whether tonight works, otherwise tomorrow”, “Do I have new WhatsApp messages?”, “Reply
  that Friday is fine”. The lead agent finds the contact, asks once, and reports back when the call is done. Several calls run one after
  the other. An agent you allow to can read messages and call records in a sandbox and prepare replies; sending stays with you.
  Outgoing calls and messages start only after your click or your yes, or by an auto reply rule you set up. No recordings are kept.
- **Characters:** every agent has its own way of speaking. Pick one or describe your own in the edit dialog. It colours the tone,
  never the work.
- **Who is being addressed:** a conversation starts with “Hey Boss”, and so does everyone new who speaks to you. Within a conversation the greeting
  is left out. Change it, or leave it empty, with the pencil above the orb; enter your name there too, so that everyone knows it. What agents say to each other does not.
- **Sub-agents at a glance:** the top left shows how many agents are working and how many sub-agents they use right now. Click
  either number to see who uses which.
- **Several projects per agent:** an agent can look after any number of projects. Tick them on the card, or say “Mia also looks after project B”.
  The session stays in its main project and gets access to the other folders (`--add-dir`), its conversation is kept.
- **Hand work over to a colleague:** collect open points for a person while you work (“that's an open point for Alex”),
  from an agent's report or from meeting protocols where that person is named. You review and edit everything, then it goes
  out as one email with a `.termdeck` file attached. Dropped into the colleague's TARVI, the points land on their task
  list; no agent starts by itself. Results and questions come back the same way. No server and no shared account needed.
- **Ask the team through the Zentrale:** “Ask Mia whether there is a shortcut for that.” The question goes out at once, and
  the answer comes back into your conversation, spoken and in writing. Several finished agents speak one after another.
- **Meetings:** in conversation mode two switches (both off at every start) let the other participants hear your agents and
  give them jobs. TARVI mixes your microphone and the voices into a virtual microphone (PipeWire) and routes the
  meeting app to it. Only agents involved in the meeting speak then. Stopping agents, opening pages and similar steps
  still need you.
- **Agents ask each other:** an agent can ask a colleague or a department and continues with the answer.
- **Choose the model per agent and for the Zentrale:** within one provider the session continues, a change of provider
  starts a new session with a summary of the history.
- **Control the TV:** “Play … on the TV”, “TV louder”, “turn the TV off”. Needs the separate project `fernseher-remote` with its
  command `tv`; programmes come from the public media libraries, everything else from YouTube.
- **Control the computer:** “Play … on Spotify”, “open … on YouTube”, pause, volume, start programs. Song searches go to
  iTunes, ListenBrainz and YouTube.
- **Hide the chat:** press `C` or the arrow in the side panel. Replies then appear above the input line.
- **Stop anything, at once:** every busy card has a stop button, single background commands too. “Stop everything”
  (button or voice) interrupts all agents, ends their background commands and holds back new jobs until you say “continue”.
- **Every step on record:** the history tab lists what each agent did and when (jobs, commands, edits, results), filterable
  by agent. Click a step to see the exact command, its output or the diff.
- **Departments and staff by voice:** “Add a department Sales”, “add an agent Otto to the Sales department”, “create an
  agent for every project”. Combined requests go through the control center, which proposes the steps first.
- **Agents on call:** a Claude agent hired without a job has a name, a project and a voice, but no process. It uses no
  memory until its first job arrives, so you can have one for every project. Unused ones survive a restart.
- **Permanent responsibilities:** give an agent a role (“specialist for …”). It is part of the instructions at every
  start, and the control center sends matching jobs and questions there.
- **Sleeping agents:** idle agents are put to sleep after an hour (adjustable). The process and terminal are gone, the
  session stays, and the next task wakes them with their full history.
  When memory runs low (less than 15 % free), five idle minutes are enough.
- **Knowledge:** short facts for the whole company or one department. Say "Merk dir für <department>: …", or use the
  **Wissen** tab. Every agent gets the matching facts with its task, whatever model it runs on. Facts found in
  reports are only suggestions until you accept them. Credentials are refused.
- **Any model:** besides Claude, hire agents on OpenAI models (through Codex), on local models and many other providers
  (through OpenCode: Ollama, LM Studio, vLLM, llama.cpp or any OpenAI-compatible server), or connect any
  terminal program. See **Anschlüsse** in the team view. Logins and keys are always entered in the program itself.

Click a department's name to change its name, colour, folders, keywords and projects.

### Usage limits per account
<img src="docs/limits.png" alt="Usage limits popover" width="430" align="right">

- **One indicator per account**, labelled with the account's email address (or a name you give it).
  Several accounts of the same provider are listed separately, e.g. two Codex logins.
- **Every account that was ever logged in is remembered**, with its last known limits. The account you are logged
  in with now is marked `●` and updated live. Others are marked `○` and show their last known state.
- Segmented meters for each account: the **5-hour session** window (`5H`) and the **weekly** window (`7D`).
- Next to each meter: the percentage used and a countdown to the reset (`↻2h42`).
- Colors go from green to amber (≥ 70 %) to red (≥ 90 %).
- Click for details: every limit including model-specific weekly limits, exact reset times, when the data was
  last updated and extra usage credits (if enabled).
- **Manage accounts** in the details view: **✎** gives an account a name (useful if its email is not known yet),
  **✕** removes it. A removed account stays hidden until you log in with it again or use it again.
  The account you are logged in with cannot be removed.

<br clear="right">

### Fragen und Erlaubnisse im Chat

Fragt ein Agent etwas, steht die Frage vollständig oben rechts und im Gespräch: Auswahl, Mehrfachauswahl, eigene Worte, mehrere Fragen nacheinander mit Zurück und Zusammenfassung. Erlaubnisse zeigen, was genau passieren soll (Befehl, Dateiname, Inhalt). Alles geht per Klick oder Sprache. TARVI liest die Frage vom Bildschirm des Terminals (`app/dialog.js`), denn Claude Code schreibt sie erst nach der Antwort ins Protokoll. Vor jedem Tastendruck wird geprüft, dass dort noch dieselbe Frage steht.

### A short, hands-on introduction
The first start opens with six short steps in which you try things yourself: give an order, drag one agent onto another,
allow a message. The last step shows what is already set up on your computer (AI, voice input, voices) and lets you fix the
rest. You can skip it, and replay it any time from the help menu.

### What needs you

**Für dich** in the top bar shows in every view how many decisions are waiting. It opens one list with everything to decide, everything still open and everything finished but not looked at, all clickable. A question you skipped stays there until you answer it or mark it as done. The chat of an agent shows in order what you wrote, what it answered and the messages between agents.

### Questions with their context

A question never stands alone: the card shows the part of the message it refers to, with its list or table, plus the whole message on request. If you already answered in your own words, or the matter was settled somewhere else, the question disappears by itself. Requests for permission always need a clear yes.

### Mute everything

The button at the top right silences all agents and the command centre at once, even in the middle of a sentence, in every view. It is just a speaker: crossed out and red while muted. **Ctrl+Shift+M** (⇧⌘M on a Mac) does the same, and so does saying "alle stumm schalten" or "Ton wieder an". What would have been spoken stays readable in the conversations and is not read out later.

### See who talks to whom

Whenever an agent writes to, asks or hands something to another one, a short note with both faces and a curved line appears in every view, and in the team view a ball travels along the line. A click opens the whole conversation. Say "ask Jonas" or "discuss this with Mia" in a task and the conversation really takes place, readable from start to finish.

### Social: all your channels in one place

**Social** in the top bar brings YouTube, Instagram and Facebook together. **No developer account needed:** your agents look up the numbers and comments, enter them here and keep the production plan current. On a fresh TARVI, *Social-Team anlegen* creates the three agents for it with one click (they are also part of the *Media* template), each with the [`social-bereich`](skills/social-bereich/SKILL.md) skill.

The overview shows the growth of every channel in one chart (by channel, platform, language or in total), a page per channel, and a map of where the views come from. The forecast breaks income down **by source and month**: ads, sponsorships, Facebook payouts, memberships, Shorts, affiliate links and your own offers, each with its requirements, your progress and the likely start. With Claude Code signed in, one click suggests replies to a comment, titles, new topics or a plain-language review of the numbers. It only ever writes text; sending and publishing stay with you. Videos that are already online are recognised and no longer ask for approval.

- **Überblick:** followers, views and income across all channels, their history, and videos compared fairly after 24 hours, 3 and 7 days, including how many people are still watching after 3 and 30 seconds and where they leave.
- **Videos:** TARVI watches one folder. Every new video appears with preview, title, texts, cover, subtitles and a time per channel. You release it once, TARVI publishes it on all channels. A release is only valid for exactly this file. If you like, a video also needs a check by someone from your team first.
- **Kommentare:** open comments from all channels, with suggested answers from your agents. Only you send them.
- **Prognose:** income, profit, followers and views for the next 24 months as a range, with your own assumptions. Unknown values stay unknown and are never shown as 0.
- **Team:** who delivers what and when. TARVI reminds them once a week and one and three days after every release; you can ask for fresh numbers at any time. Add your channels here.

Optionally, TARVI can use the official interfaces of Google and Meta with your own access instead. Access keys are stored encrypted on your computer and never reach the agents. Agents you choose get the current numbers as a file and can hand in videos, checks, suggested answers and findings, but they can neither publish nor send. Not every number is offered by the platforms: YouTube does not provide the click rate of cover images, for example.

One folder per video, the version in brackets in the file name:

```
My video/
  My video (YouTube).mp4
  My video (Instagram Facebook).mp4     or one file each: (Instagram), (Facebook)
  Titelbild.jpg
  My video.en.srt                        optional
  Texte.json                             optional: titel, beschreibung, kurztext, schlagworte
```

### Live conversation with your control centre

The control centre only listens after a click. For a real back-and-forth, press **Live**: you speak, it answers within about a second, takes orders for your
team, fills the shopping list and the books, and tells you when an agent is done. End it with *Gespräch beenden*, a click on the sphere, or by saying so.
It uses OpenAI's realtime model (your own key, or your TARVI server) and costs roughly 2 to 3 cents per minute; its voice is the one you chose for the
control centre.

### Büro: bookkeeping and household, run together with your agents

The **Büro** view has two sides, **Geschäftlich** (business) and **Privat**. It needs no extra software and no account; every book is a local
SQLite file on your machine.

- **Business:** quotes, invoices with consecutive numbers, partial and final invoices, reminders, recurring invoices, e-invoices (XRechnung),
  receipts, bank statements (CSV and CAMT.053), cash book, assets, trips, working hours, VAT, cash-basis profit statement, monthly closing and
  DATEV export. Rules follow German law, including the small-business exemption. It is a tool, not tax advice, and it never files anything itself.
- **Private:** shopping lists, pantry, meal plan, household budget, contracts with notice periods, savings goals, chores and documents. A shopping
  list can be shared with someone whose TARVI is connected to yours.
- **Reads what you drop:** put a PDF or photo into the Büro (or into its inbox folder, or fetch it from a connected mailbox). Text recognition and
  your own Claude login read supplier, date, amount, tax rates and deadlines. Amounts that cannot be confirmed are left for you to check.
- **Agents work there too:** give an agent access under **Einrichten**. It gets its own command line tool, limited to its side. It prepares
  everything; booking, issuing, deleting and sending wait for your yes. Ready-made workflows can run on a schedule.
- **Nothing gets lost:** issued invoices and bookings are never changed, only reversed, and linked by a check chain. A backup is made every day
  (14 days and 12 months, optionally in a second folder) and can be test-restored with one click.
- **One line for everything:** type or say "milk and bread at the corner shop", "rent 850 euros monthly" or "lunch 18.63 for two burgers". If it is not
  clear whether an expense is private or business, the Büro asks, and a business expense without a receipt stays marked until you add one.
- **Fixed and variable costs per month:** one page shows both next to your income, with a table of all twelve months. Shopping lists can be split by shop.
- **Private by design:** files are read on your own computer. If the AI has to help, it only receives text with names, addresses, bank details and
  numbers replaced; *Das sieht die KI* shows exactly that text and the blacked-out page. Mail agents get their messages and attachments the same way.
- **On your phone:** the same Büro and Social views, plus a document scanner that finds the edges, straightens the page and makes a PDF.

### Chronicle: what happened, what was decided, what the team knows

**Chronik** in the top bar is the memory of your team. It fills itself; you only read, search and confirm.

- **Tage:** one readable report per day. An overview, what is still open, a timeline per project, then the text for each project with every decision and its reason. Each paragraph names time, people, files and commits, and opens the stored messages behind it. Save it as PDF. *Berichtigen* corrects or strikes any passage; later rewrites keep your wording.

Ready-made texts in an answer are always visible with a copy button, links open in the browser, and an agent that needs you to act ends with a numbered list *Das machst du als Nächstes* that also appears under *Für dich*. Files an agent hands over stay selectable on its card, across later answers and restarts. Messages between Claude Code agents are delivered at once, even while the recipient is working; your own tasks keep their order.
- **Entschieden:** every decision with its reason, who made it and when. Replaced decisions stay readable.
- **Wissen:** facts your agents found out. They add them at the end of an answer (`WISSEN: …`, `ENTSCHIEDEN: … | WEIL: …`, `VERALTET [id]: …`), TARVI files them by project with name, time and source. Every agent gets the short version for its projects with its instructions and searches the rest before looking something up again. What you confirmed can only be changed by you; differing versions show up in *Für dich*.

The report is written in three steps by small separate calls: a note per finished task, one section per project from its notes, the overview from the sections. Sentences without a source are dropped. Passwords and keys are removed before anything is stored. Under *Was gespeichert wird* you choose per project or folder: everything, result only, or nothing. Agents with a mailbox or phone, WhatsApp and calls are always result only. You can delete single tasks or whole days, and turn off the automatic report.

Tax questions of the company can be reduced to the word "Steuerfrage" even when they come up in another project (same page, off by default).

Messages are kept for 180 days (calls 30), one file per day. Reports, decisions and knowledge stay until you delete them.

**Backup:** TARVI keeps an encrypted copy (AES-256-GCM) of the chronicle, knowledge and messages, refreshed at most every six hours, one state per day, 30 days back. After each run everything is read back and compared. Deleted entries disappear from the backup after 30 days at the latest. *Was gespeichert wird* shows the last state, unpacks any day into a new folder (never over the original) and shows the key to write down. The copy lives on the same computer, so it protects against accidental deletion, not against a broken disk. To survive that, copy the folder elsewhere and keep the key outside this computer: without it no copy can be opened.

### Agents giving work to each other

Ask an agent to give a colleague a task and it ends its answer with a line `AUFTRAG AN Name: the task`. TARVI delivers it and wakes the colleague if asleep. Agents can also message each other directly. If that fails because the colleague is asleep, TARVI notices, wakes them, delivers the message and brings the answer back. Every such conversation can be read in full: open an agent's *Kollegen* tab, *Verlauf → Gespräche*, or *Ganzes Gespräch* on any message. This only works out of an order you gave yourself, goes one step at most, and is not available to agents that read mail or messages from outside. Claude sessions carry the agent's name, so the list of sessions shows people instead of topics.

### Empty terminals
Terminals in which nothing runs are not reopened at the next start. When an agent has ended, its empty tile closes after three
minutes. Terminals you opened yourself stay until you close them; **Unbenutzte schließen** in the tile view closes all empty ones.

### TARVI on your phone
A small web app for your team: talk to the control room, chat with every agent, answer questions, see tasks, run
Büro and Social, scan receipts and letters. No app store.
1. Set up a room server once (see *Rooms*). The phone app is served by it under `/handy/`. Without a server of your own it also works through a
   connected TARVI whose owner has one (see *Connect with someone else's TARVI*): it only registers the room and never sees its key.
2. Choose **Handy** in the team view and scan the QR code with your phone.
3. Put the page on the home screen, compare the four digits on both screens and accept at the computer.
4. Set up Face ID, Touch ID or your fingerprint. TARVI asks for it on every start and before anything is deleted or sent.

Everything between phone and computer is end-to-end encrypted, your computer does the work and has to be running.
The phone follows the design of the computer until you choose your own in its settings. There you also set the voice of the control room, each department and each agent, with a sample to listen to.
Notifications only name the agent, never the content. A lost phone is locked with one click under **Handy**.

### Connect with someone else's TARVI
Choose **Verbinden** in the team view, or **Anderes TARVI** when hiring. One side creates an invitation code, the other
pastes it, and the first side confirms the request. Each person then appears as a member of the other's team.
- Whatever you type in the chat is a plain message. It leaves at once, exactly as written, with files if you like, and shows
  *sent*, *arrived* and *read*. Messages never start work and are never sent to an AI model.
- Switch on **Als Auftrag** to send an order instead. It stays open until a result comes back.
- If the other side is offline, everything arrives at its next start.
- Results of your agents leave only after you have read them, unless you switch that off for a person. If such a text looks
  like it contains passwords, patient or bank data, TARVI asks first. What you typed yourself is never held back.
- The card shows presence, not work: at the computer, away, or last seen, plus how many agents are working there (only the
  number). You can switch this off for yourself under **Verbinden**.
- Whatever arrives lands on your task list. No agent starts on it by itself, and nobody can see your agents, chats or files.
- Messages are end-to-end encrypted and pass through a room server (see *Rooms*). Only the inviting side needs one.

### A team that is ready on first start
- The first start offers a complete team: **Private**, **Media**, **your own company** and **your job**, 22 agents in all.
  Pick a model, press *Loslegen*, done. Every name, task and department can be changed later.
- Each agent comes with **skills** for its field: web design, interfaces and motion, YouTube production, fact checking,
  comments, social media, inbox triage, contracts and deadlines, quotes and invoices, SEO, code changes and reviews and more.
  They are plain `SKILL.md` files in [`skills/`](skills/), written for TARVI and covered by the same license.
  Claude Code loads them as real skills; other models get the path.
- Assign skills under *Edit → Fachanleitungen*. To add your own, put a folder with a `SKILL.md` into `skills/`.
- Email agents are prepared. Connect a mailbox and their morning round starts by itself. They can only read.
- An agent with access to phone and WhatsApp can **propose a call**. You see who, why and the exact text, and only your click
  starts this one call. The transcript goes back to the agent. It can call saved contacts and numbers you gave it yourself; a new
  number is marked and saved as a contact only after your yes. Special and emergency numbers are blocked.
- **Calls to yourself** need no approval once you enter your own number (pen icon above the orb): an agent with phone access can
  ring you when work is done, 7 am to 10 pm, at most ten times a day. Works as a step in workflows, too.

### Session restore
TARVI saves the layout, the working directory of every tile and the Claude Code session running in it.
On the next start, the tiles come back as they were, and each Claude session continues with `claude --resume`.

### Drop images and files into a chat
- Drag images or files from your file manager or browser onto a tile. TARVI inserts their paths (shell-quoted)
  at the cursor, the same way a regular terminal does.
- **Claude Code and Codex attach dropped images automatically:** the path turns into `[Image #1]` in the prompt.
- Images without a file (e.g. dragged from a web page) are saved to `~/.config/termdeck/drops/` first.
  Files there are cleaned up after 14 days.
- **Paste screenshots:** if the clipboard holds an image instead of text, `Ctrl+Shift+V` or right-click saves it
  as a PNG and inserts its path. (Inside Claude Code, `Ctrl+V` still uses Claude's own image paste.)

### Voice input
- Click **🎙** in a tile's title bar or press **`Ctrl+Shift+Space`** in the focused tile, then speak. Press it again to
  stop. TARVI transcribes the recording and types the text into that tile. It **does not press Enter**, so you
  can check the text first. `Esc` cancels the recording.
- Speech recognition runs **locally and offline** with [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
  on the CPU. No audio leaves your machine and no API key is needed.
- Speed: about 2 s for 10 s of speech with the `small` model on a 6-core CPU. The model loads in the background
  while you speak.
- One-time setup (Python ≥ 3.9):
  ```bash
  ./install-voice.sh          # installs faster-whisper into ~/.local/share/termdeck/voice-venv
  ./install-voice.sh medium   # optional: a larger, more accurate model
  ```
- Settings in `~/.config/termdeck/settings.json`:
  ```json
  { "voice": { "model": "small", "language": "de" } }
  ```
  `language` defaults to German (`"de"`). Use `null` to detect the language automatically.
  Models: `tiny`, `base`, `small`, `medium`, `large-v3`, `large-v3-turbo`. A new model must be downloaded once with
  `./install-voice.sh <model>`.

### Meeting mode: let the other person speak too
- Click **🎧** in the top bar to turn meeting mode on (it stays on until you turn it off). Voice input then also
  records what plays on your speakers or headset, mixed with your microphone. So during an online meeting the
  other person can dictate into a tile too: you start and stop the recording, they speak.
- TARVI records the monitor of your default output device with `pw-record` (PipeWire). Everything played there
  is recorded, including notification sounds. While recording, a second level bar (blue) shows the system sound.
- Nothing is sent anywhere: recognition stays local, just like normal voice input.

### Rooms: permanent places for meetings and shared work
- **Meeting** in the top bar shows all rooms as cards. A room is permanent: chat, tasks, files, meetings and minutes stay there.
- **Einladen → Dauerhaft** creates a personal link for one person. They open it once; afterwards the start page of your room
  server lists the room in that browser. Access lasts until you end it under **Personen**. **Einmalig** is one link for
  everybody: you admit each guest, and access ends after twelve hours.
- **Bildschirm teilen** shows a screen or a single window. Cameras stay visible next to it and never cover it, and a small window on top
  of all programs keeps the others in view and has the buttons for microphone, camera and end sharing.
- **Immer aufnehmen und Protokoll schreiben** records every meeting of a room. The minutes are visible to you only until you
  have checked them and click **Protokoll freigeben**. Record only with the consent of everyone.
- **Agenten** in the meeting bar brings the control room or any of your agents into the meeting, up to eight; every participant with TARVI can
  bring their own. *Hört still zu* (the default) only writes down who said what. *Spricht mit* answers when its name comes up, when you
  click **Beitrag**, or in a discussion you start with a topic; it ends by itself and **Anhalten** stops it at once. Everybody else in the meeting is asked
  first: agents hear and write nothing until all have agreed, and anyone can withdraw consent at any time. When a guest joins, the agents' last work report is left out. Speech is recognized locally on the computer of whoever brought them; only text is stored. To answer and to summarize, the transcript goes to Claude.
  Agents speak without any tools, so nothing said in a meeting can start work. **Übrige Agenten stumm** keeps everyone else silent meanwhile.
- After the meeting you get a summary, the decisions and suggested tasks with a matching agent (*Nach dem Meeting*). Nothing starts until you assign it. Agents
  that took part know the summary from their next task on.
- Everything is end-to-end encrypted. You run the server yourself, see `raum/server/LIESMICH.md`.

### Meeting minutes
- Click **⏺ Aufnehmen** in the top bar, confirm that everyone agrees to the recording, and TARVI records the
  meeting. It records two tracks separately: your microphone (“Ich”) and whatever plays on your headset or speakers
  (“Gegenüber”, the other people in the online meeting). So it knows who said what without speaker detection.
- TARVI cuts the audio at speech pauses and transcribes it live and locally with the voice input model.
  **Only text is stored, never audio.**
- **Pause:** **⏸ Pause** next to the button pauses the recording and **▶ Fortsetzen** continues it in the same meeting.
  While paused, microphone and system sound are released and nothing is recorded; prompts and commits from the pause
  stay out of the minutes too, and the clock stops.
- **Stop without minutes:** click the button again and choose **Ohne Protokoll beenden**. Only the transcript is kept
  under **☰ Protokolle**, nothing is sent. You can create the minutes there later (they then go to the recipients and
  folders entered at the start) or delete the meeting.
- Click the button again (it shows the time and both levels) and choose **Beenden & Protokoll erstellen** to stop. TARVI then collects what happened in
  your tiles during the meeting: the prompts given to Claude Code and Codex, the commands they ran, the files they
  changed and their answers, plus commits and uncommitted changes in those projects.
- A logged-in agent turns transcript and activity into minutes: summary, topics, what was done in TARVI,
  decisions, tasks and open points. TARVI picks the agent (`claude` or `codex`) whose account has the most limit
  left and runs it without tools. It only uses your subscription login (API key variables are removed), so there
  are no extra costs.
- **Private talk stays out:** the agent is told to leave out small talk and personal matters (weekend, family, health …)
  and to keep only what relates to the topic. If something private affects the work, the effect is
  noted with a brief reason at most (“Anna is not available on Friday (doctor's appointment)”), without details. This is the agent's judgement, so check minutes before sending sensitive ones.
  The transcript is not filtered; it stays on your computer and is never sent.
- **Names:** enter your name (microphone) and the other person's name (headset; several separated by commas) when
  you start, or later in the meeting. Transcript and minutes then use these names instead of “Ich” / “Gegenüber”.
  Your own name is remembered.
- **Send by email:** set up the SMTP server and your sender address once (**☰ Protokolle → E-Mail-Versand**,
  presets for GMX, WEB.DE, Gmail, T-Online, iCloud, mailbox.org, Posteo; a test email checks the settings). Then send
  the minutes from a meeting with **Senden / Speichern**, or enter recipients when you start the recording and TARVI sends
  them automatically once the minutes are ready, to as many recipients as you like. The email contains the formatted
  minutes plus the minutes in the chosen file formats: PDF (A4, embedded fonts), Markdown (.md), text (.txt); the
  transcript is not sent. The password is encrypted with the
  system keyring (`~/.config/termdeck/mail.json`).
  The email starts with a short note (“Hallo …, anbei das Protokoll des heutigen Meetings …”) and is signed with
  the name you entered for yourself in the meeting (🎙). That name is also the sender name; the sender name in the
  email settings is only a fallback for meetings without a name.
- **Save to folders:** besides (or instead of) email recipients you can enter any number of local folders, typed or
  picked with **Ordner auswählen …**, both when starting a recording and later with **Senden / Speichern**. The
  files go into a subfolder named after the day of the meeting (`YYYY-MM-DD`), which is created if needed, and are
  named `YYYY-MM-DD Meeting-Protokoll` (email attachments too). TARVI
  checks that a folder exists and is writable, and never overwrites a file: a second copy gets “(2)” in its name.
- **File formats:** checkboxes choose PDF, Markdown and/or text, separately for email attachments and for folders.
- **Meeting profiles:** fill in the **⏺ Aufnehmen** dialog and click **Als Profil speichern** to keep title, participants,
  recipients, folders and formats. The title is also the profile's name. Pick a profile to fill everything in; to
  change it, edit any field and click **Speichern** (the **OK** button turns into it and back once saved; **OK** closes). Closing with ✕ discards changes (the dialog marks unsaved ones).
  Starting a recording uses the fields as they are, without changing the profile.
- **☰ Protokolle** lists all meetings. Open one to read the minutes, the transcript or the collected agent activity,
  copy them, rename the meeting, create the minutes again or delete it.
- Meetings are stored in `~/.config/termdeck/meetings/`, not in your projects.
- Recording a private conversation without consent is illegal in many countries (in Germany § 201 StGB).

### Terminal basics
- Built on [xterm.js](https://xtermjs.org/) with WebGL rendering, truecolor and 10 000 lines of scrollback.
- Tab titles set by programs (e.g. Claude Code's task titles) are shown in the title bar.
- A dot marks unseen output. A bell (e.g. "agent finished") turns the title bar amber.
- Copy and paste work the Linux way: select to copy into the primary selection and middle-click to paste. Also
  right-click (copy if text is selected, otherwise paste) and `Ctrl+Shift+C` / `Ctrl+Shift+V`.

---

## Requirements

- **Linux, macOS or Windows.** Developed on Debian 13 with GNOME (X11); built and tested on macOS 26 with Apple Silicon.
  The Intel build is made the same way but has not been tested. Windows: tested on Windows 11 (64 bit), see
  [Windows](#windows).
- **Node.js ≥ 20** and npm
- A C++ toolchain for the native `node-pty` module: `build-essential` and `python3`
- Optional: [Claude Code](https://docs.claude.com/en/docs/claude-code) and/or [Codex CLI](https://github.com/openai/codex)
  for the agent features

## Before you start: folders

TARVI works best when your computer is tidy: **one folder per area of your life or business, and inside it one folder per project.**
Agents then find their work, and you can assign a project to someone with one click. An example:

```
~/Projekte/
├── Privat/            one folder per department
│   ├── Steuer/        one folder per project
│   └── Unterlagen/    everything without a project
├── Firma/
│   ├── Webseite/
│   └── Angebote/
└── Videos/
    └── Kanal/
```

You don't have to prepare this by hand. On the first start, after you picked your team, TARVI asks **where things should live**: it
suggests a main folder and one folder per department, shows folders with projects it already found in your home directory, and creates
only what is missing. It never moves, renames or deletes anything. Do you already keep your work in several folders? Assign each one to
a department there. Later you find the same window under **Projekte → Ordner einrichten**, or say “richte meine Ordner ein”.
Agents know the folder of their department and put new projects there.

## Installation

```bash
git clone https://github.com/stepHanB86/termdeck.git
cd termdeck
npm install          # also rebuilds node-pty for Electron (postinstall)
npm start
```

If your npm version blocks install scripts, allow them once and build:

```bash
npm install-scripts approve node-pty electron
node node_modules/electron/install.js
npx electron-rebuild -f -w node-pty
```

### macOS

Open *Terminal* and paste:

```bash
git clone https://github.com/stepHanB86/termdeck.git
cd termdeck
./install-mac.sh
```

The script builds the app for your Mac, puts it into *Applications* and starts it. It needs Apple's command line tools
(macOS offers to install them) and downloads Node.js into the project folder if you don't have it. To update later, quit
TARVI and run `git pull && ./install-mac.sh`. Your settings and your team are kept.

To update **while TARVI is running**, for example by one of its agents, use `git pull && ./install-mac.sh --warten`: it builds the new
version and swaps it in as soon as you quit TARVI (⌘Q), then opens it again. An agent can also do the whole setup for you: ask it to
follow [docs/einrichten.md](docs/einrichten.md).

To build disk images for other Macs instead:

```bash
npm run dist:mac     # builds release/TermDeck-<version>-Mac-AppleSilicon.dmg and …-Intel.dmg
bash release/TermDeck-Installieren.command   # copies the app to /Applications and lifts the download block
```

What is different on a Mac:

- Shortcuts use ⌘ (⌘T, ⌘C, ⌘V, ⇧⌘…); Ctrl works too, except where the terminal needs it.
- macOS asks once for the microphone, for system audio (meeting transcripts, macOS 14.4 or later) and for controlling
  Spotify or Music. The app is signed ad hoc, so macOS asks again after an update. Set `TERMDECK_SIGN` to the name of a
  certificate in your keychain to avoid that.
- Built-in German speech output uses the system voice. Voice input is set up with `./install-voice.sh` as on Linux.
- Only Spotify and Music get quieter while an agent speaks; macOS does not let apps change the volume of a browser.
- Processes are read by a small helper (`mac/proz.c`), audio is recorded by another one (`mac/ton.swift`).

### Windows

Run `TARVI-<version>-Windows-Setup.exe`. It installs for your user only, needs no administrator, and starts TARVI. On first
start TARVI walks you through connecting an AI: it installs Claude Code or Codex for you, opens the sign-in page in your
browser and checks that it works. You need a paid Claude plan or a ChatGPT account.

The installer is not signed yet, so Windows may show “Windows protected your PC” once: choose *More info*, then *Run anyway*.
A newly bought certificate does not remove that message right away; only the Microsoft Store does.

To build the installer yourself (Linux needs `wine` with 32-bit support for one step, or build on Windows with Git Bash):

```bash
npm run dist:win     # builds release/TARVI-<version>-Windows-Setup.exe
```

What is different on Windows:

- Terminals run Windows PowerShell.
- German speech output uses the Windows voice. Voice input is set up with one click (about 760 MB) and then works offline.
- The mailbox connection for agents is not available yet, and other programs are not turned down while an agent speaks.
- Updating: run the newer installer. Your settings and your team are kept, also when you uninstall.

### Add it to your app menu (Linux)
```bash
./install-desktop.sh
```
This installs a `.desktop` entry and the icon into `~/.local/share`, so TARVI shows up in GNOME's app grid
(and in other freedesktop-compliant desktops). Right-click → *Pin to Dash* to keep it in the dock.

## Keyboard shortcuts

| Action | Shortcut |
|---|---|
| New terminal (same folder) | `Ctrl+Shift+T` |
| Close terminal | `Ctrl+Shift+W` |
| Maximize / restore tile | `Ctrl+Shift+Enter` or double-click the title |
| Arrange all tiles evenly | `Ctrl+Shift+B` |
| Take over sessions from other windows | `Ctrl+Shift+O` |
| Move focus between tiles | `Alt+←/→/↑/↓` |
| Copy / paste (pastes clipboard images as a file) | `Ctrl+Shift+C` / `Ctrl+Shift+V` |
| Attach an image or file | drag it onto a tile |
| Voice input start / stop · cancel | `Ctrl+Shift+Space` or 🎙 · `Esc` |
| Meeting mode on/off (also records the other person) | 🎧 in the top bar |
| Record a meeting · pause · manage minutes | ⏺ Aufnehmen · ⏸ Pause · ☰ Protokolle in the top bar |
| Font size bigger / smaller / reset | `Ctrl++` / `Ctrl+-` / `Ctrl+0` |
| Switch between tiles and team view | `Ctrl+Shift+E` |
| Fullscreen on/off (remembered for the next start) | `F11` |
| Show help | `?` button in the top bar |

---

## How the AI integration works

TARVI does not wrap or patch the agents. It reads the files they already write and looks at the process tree.

| | Claude Code | Codex CLI |
|---|---|---|
| Detect the agent in a tile | a `claude` process in the tile's process tree | a `codex` process (native or via node) |
| Session ↔ process | `~/.claude/sessions/<pid>.json` (session id, status, folder) | newest rollout in `~/.codex/sessions/` with the same folder, started after the process |
| Model, context, output tokens | the session transcript `~/.claude/projects/<folder>/<id>.jsonl` (read incrementally) | `turn_context` and `token_count` events in the rollout file |
| Working / idle | `status` in the session file | `task_started` / `task_complete` events |
| Usage limits | live: the same usage endpoint Claude Code's `/usage` uses, polled once a minute | the `rate_limits` data Codex writes into its rollout files |
| Account identity | `oauthAccount` in `~/.claude.json` (email, organization) | the ID token in `~/.codex/auth.json` (email, plan); every rollout file records the account that created it |

### Privacy
- Everything stays on your machine. Apart from the Zentrale, spoken reports, Fish Audio and meeting minutes, the only network request TARVI makes by itself is the Claude usage query to
  `api.anthropic.com`, using the OAuth login Claude Code already stored in `~/.claude/.credentials.json`.
  TARVI only reads that token. It never refreshes, stores or sends it anywhere else.
- **The Zentrale in the team view uses Claude Code with your own login.** When you ask it something, the current
  state of your team (titles, short reports, tasks, folders) is sent to Claude. If you never use it, nothing is sent.
- **Tasks and knowledge go to the provider of the model you hire.** For Codex that is OpenAI, for OpenCode the provider you
  choose. The free `opencode/…` models run on the internet, too. Only local models keep everything on your machine.
- **The daily report of the Chronik** sends excerpts of the day (tasks, results, without blocked areas) to Claude with your own login. You can turn it off; the chronicle itself is only stored on your machine.
- **Fish Audio**, if set up, receives the texts that are read aloud. Without a key, speech output stays local.
- Codex limits come from local files only. They show the state of your **last Codex activity**, and the details
  popover says how old they are.

### Caveats
- The Claude usage endpoint is internal to Claude Code and not a documented public API. It may change with a
  Claude Code update. If it fails, TARVI keeps the last known values and shows a warning.
- If the Claude login token has expired, open any Claude Code session once. Claude Code refreshes the token.
- Live limits are only available for the Claude account you are currently logged in with. Other Claude accounts
  show their last known state.
- A Codex account's email address is only stored locally while you are logged in with it. Accounts seen only in
  older session files appear as `Konto <id>` until you log in with them once while TARVI is running, or until
  you name them with ✎.
- Codex sessions are matched to tiles by folder and start time. Two Codex sessions started at the same moment
  in the same folder could be mixed up.

---

## Files and configuration

| What | Where |
|---|---|
| Saved layout and sessions | `~/.config/termdeck/session.json` |
| Window size, position, maximized/fullscreen | `~/.config/termdeck/window.json` |
| Meetings (transcript, agent activity, minutes) | `~/.config/termdeck/meetings/` |
| Meeting profiles | `~/.config/termdeck/meeting-profiles.json` |
| Email settings for sending minutes | `~/.config/termdeck/mail.json` (password encrypted) |
| Team: departments, names, tasks, reports, conversation | `~/.config/termdeck/team/` |
| Social: channels, videos, comments (access keys encrypted) | `~/.config/termdeck/social/` |
| Messages, one file per day | `~/.config/termdeck/team/nachrichten/` |
| Chronicle, daily reports, rules | `~/.config/termdeck/team/chronik/` |
| Encrypted backup of chronicle, knowledge, messages | `~/.local/share/termdeck/sicherung/` |
| Knowledge (one readable file per department) | `~/.config/termdeck/team/wissen/` |
| Speech output (Piper and voice) | `~/.local/share/termdeck/piper` |
| Fish Audio voices | included in `assets/stimmen`, your own in `~/.local/share/termdeck/stimmen` |
| Voice input settings | `~/.config/termdeck/settings.json` → `voice` |
| Voice input environment | `~/.local/share/termdeck/voice-venv` |
| Dropped/pasted images without a file | `~/.config/termdeck/drops/` (kept for 14 days) |
| Known accounts and their last limits | `~/.config/termdeck/accounts.json` (no tokens are stored) |
| Desktop entry | `~/.local/share/applications/termdeck.desktop` |
| Icon | `~/.local/share/icons/hicolor/{scalable,256x256}/apps/termdeck.*` |

The shell comes from `$SHELL` (fallback `/bin/bash`). Terminals get `TERM=xterm-256color`, `COLORTERM=truecolor`
and `TERM_PROGRAM=termdeck`.

## Project structure

```
main.js            Electron main process: windows, PTYs, detach/dock routing, session save,
                   agent detection (Claude/Codex), usage limits, take-over logic
voice/stt_server.py  local speech recognition worker (faster-whisper, JSON lines over stdin/stdout)
app/voice-worklet.js microphone capture (raw samples, no codec)
install-voice.sh   sets up voice input
proz.js            running processes (Linux: /proc, macOS: mac/proz.c)
ton.js             microphone and system audio (Linux: PipeWire, macOS: mac/ton.swift)
mac.js, mac/       everything that is different on macOS, plus the build
meeting.js         meeting recording, live transcription, activity collection and minutes
team.js            departments, staff, tasks, hand-overs and safe delivery into terminals
servers.js         finds servers and running commands of each agent via /proc
transcript.js      incremental reader for Claude and Codex transcripts
zentrale.js        the coordinator (a long-running `claude -p`)
skills.js, skills/  skills that come with TARVI and their assignment to agents
muster.js          departments and agents for the first start and as templates
agents.js          start and resume commands per provider
opencode.js        OpenCode connection (local models and other providers)
wissen.js          company and department knowledge
verlauf.js         messages between you and your agents, one file per day
gedaechtnis.js     chronicle and team knowledge: chronik.js, bericht.js, notizen.js, sperre.js, geheim.js, merk.js, rueckblick.js, sicherung.js (backup)
app/chronik.js     Chronicle view
app/start.js       introduction on first start
verbund.js         connection to other people's TARVI
social.js, social/  channels, publishing, comments and forecast (YouTube, Instagram, Facebook)
app/social.js      Social view
app/social-bild.js Social charts: growth, channel cards, view map, income by source
speech.js          speech output (Piper, Fish Audio)
fish.js            Fish Audio client
app/team.js        team view
app/intent.js      understands short spoken commands without a model
test/              automatic tests against a stand-in for Claude (`npm test`)
mail.js            sending minutes by email (SMTP)
pdf.js             minutes as a PDF (Chromium print, A4)
app/markdown.js    small Markdown renderer (app and emails)
preload.js         the small IPC bridge exposed to the UI as window.deck
app/index.html     top bar and overlays
app/renderer.js    tiling tree, drag & drop, detach, badges, limits bar, take-over dialog
app/style.css      theme
assets/            icon (SVG + 256 px PNG)
install-desktop.sh app menu entry
```

The layout is a binary split tree (`{type:'split', dir, ratio, a, b}` / `{type:'leaf', id}`). Tile DOM nodes are
reused when the tree changes, so terminals never lose their state while you move them around.

### Headless test mode
For development and screenshots, TARVI can run without a visible window:

```bash
TERMDECK_SHOT=/tmp/shot.png \
TERMDECK_SCRIPT='newTerminal()' \
TERMDECK_SESSION=/tmp/test-session.json \
npx electron .
```

| Variable | Purpose |
|---|---|
| `TERMDECK_SHOT` | run hidden, take a screenshot to this path, quit |
| `TERMDECK_SCRIPT` | JavaScript run in the dashboard after start |
| `TERMDECK_SINGLE_SCRIPT` | JavaScript run in a detached window after it opens |
| `TERMDECK_SESSION` | use a separate session file (keeps your real layout untouched) |
| `TERMDECK_FAKE_AUDIO` | use a WAV file instead of the microphone |
| `TERMDECK_ACCOUNTS` | use a separate account store |
| `TERMDECK_CLAUDE_DIR` / `TERMDECK_CODEX_DIR` | read agent data from test folders instead of `~/.claude` / `~/.codex` |
| `TERMDECK_W` | window width in test mode |

## Roadmap ideas
- More agents (Gemini CLI, Aider, …) and their limits
- English UI (the interface is currently German)
- Restore detached windows on startup
- Named layouts / workspaces
- Notify when an agent finishes while its tile is not visible

## License

MIT, see [LICENSE](LICENSE).

---

<p align="center">Made with ❤️, ☕ and code.</p>
