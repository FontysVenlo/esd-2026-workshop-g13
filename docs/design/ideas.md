# Level designs

One section per level: what the player does, how they win and what the debrief says. Research behind each case is in [docs/research/malware-types/](../research/malware-types/).

| # | Case | Status |
|---|---|---|
| 1 | WannaCry | Built: [game/levels/01-ransomware/](../../game/levels/01-ransomware/), design below |
| 2 | Emotet | Built: [game/levels/02-trojan/](../../game/levels/02-trojan/), design below |
| 3 | Operation Triangulation | Built: [game/levels/03-spyware/](../../game/levels/03-spyware/), design below |
| 4 | Blaster | Built: [game/levels/04-worm/](../../game/levels/04-worm/), design below |
| Bonus | You Are An Idiot | Built: [game/levels/bonus-idiot/](../../game/levels/bonus-idiot/), design below |

## Level 1: WannaCry (2017, the kill switch)

**Type:** Ransomware / worm \
**Player:** Marcus Hutchins (MalwareTech), a 22-year-old malware researcher on a week off \
**Objective:** stop WannaCry from infecting more machines \
**Research:** [wannacry.md](../research/malware-types/ransomware/wannacry.md)

The level has three parts. Each one teaches one thing about this ransomware: it spreads by itself, it asks one question before it does anything, and that question can be answered by anyone.

### Part 1: the sample

The player starts on Marcus's workstation on 12 May 2017, while the outbreak is running.

* **Mail.** A fellow researcher has sent a live sample (`wcry_sample.exe`, in the samples folder). A news alert describes the hospitals being hit. A third mail from the hosting provider gives the address of Marcus's own sinkhole server.
* **Sticky note.** Marcus's routine for new samples: never run it on this machine, use the sandbox, read the code, and register strange unregistered domains to track infections. It also holds the sinkhole address.
* **Outbreak monitor.** Live counters (hosts encrypted, new infections per minute, countries), a graph and a news ticker. They keep climbing while the player works.
* **Trap.** Running the sample from the samples folder on the workstation shows the ransom note. The player restores a backup and gets a time penalty.

What the player learns: a live sample is only opened in an isolated machine.

### Part 2: what it does first

* **Sandbox VM.** The player detonates the sample and reads the packet capture. Before any other traffic, the sample asks DNS for one long nonsense domain and gets "does not exist". Only then does it install itself, scan port 445 and encrypt the VM.
* **Disassembler.** The code shows the same thing: `WinMain` requests that domain and returns at once if the request succeeds. Everything else (install, encrypt, spread) only runs if it fails. The other functions show the worm: scanning the local network and random internet addresses for port 445 and attacking with EternalBlue.
* **Terminal.** `nslookup`, `whois`, `curl` and `ping` let the player check the domain. `whois` says nobody has registered it and anyone can buy it.

What the player learns: the malware checks a domain before it acts, and that domain is free.

### Part 3: the kill switch

* **Browser.** A made-up registrar, DomainDepot. The player searches for the domain, registers it for $10.69 and sets its A record to the sinkhole address.
* If the address is wrong, the sinkhole reports that it still gets no requests.
* With the right address, the sinkhole reports thousands of requests per second, the monitor shows new infections dropping, and a colleague writes: what did you just do, detonate the sample again.
* **Win.** The player detonates the sample in the sandbox once more. This time the domain answers and the sample quits without encrypting anything.

What the player learns: registering one domain stopped every new infection, and the person who did it only found out afterwards.

### Hints

1. Start like a real analyst: read the sticky note and the README in the samples folder, and never run the sample on the workstation.
2. Detonate the sample in the Sandbox VM and read the packet capture from the top. One request happens before any other traffic. Check that domain with `nslookup` or `whois`.
3. Register the domain in the Browser, set its A record to the sinkhole address from the sticky note, then detonate the sample again.

### Debrief

* **What really happened:** Hutchins registered the domain as routine tracking and only then realised it was a kill switch.
* **Why build a kill switch:** probably a trick against analysis, because many sandboxes answer every web request.
* **What it didn't fix:** machines that were already encrypted, PCs behind proxies, and copycat versions with another domain or none.
* **The real fix:** install the MS17-010 patch, switch off SMBv1, block port 445 and keep offline backups.
* **Who was behind it:** the Lazarus Group, linked to North Korea.

Stats shown: time, hints used, own PC infected, sandbox runs.

Quiz:

1. Why did registering the domain stop WannaCry? (The malware quits if a request to that domain succeeds.)
2. A hospital PC was encrypted before the kill switch went live. What happened to its files? (They stayed encrypted.)
3. What would have prevented most infections? (Installing MS17-010 and disabling SMBv1.)
4. Why do researchers register unknown domains found in malware? (To sinkhole the traffic and count infected machines.)

Discussion question: your company runs an unpatched Windows 7 PC that controls a production line, and the vendor says patching "voids support". It's Monday after WannaCry. What do you do?

### Where the game simplifies

| In the game | In reality |
|---|---|
| The player registers the domain to stop the outbreak | Hutchins registered it to track the outbreak. The kill-switch effect was discovered afterwards |
| Infections drop to almost zero | New encryptions stopped, but infected machines and later variants stayed |
| "DomainDepot" | Namecheap, same price |
| One sinkhole server | A sinkhole that soon came under attack from other botnets |
| Every PC can reach the domain | PCs behind a proxy could not, and kept encrypting |

The debrief mentions the first, second and last.

### As built

* Unlock keyword for the hub (said at the end of the mini-lecture): ETERNALBLUE.
* In-game date: 12 May 2017, starting at 14:47.
* Time penalty: +2:00 for running the sample on the workstation. Nothing else costs time.
* Buying other domains is possible and does nothing, apart from a comment from the bank.
* The desktop is styled after a 2017 desktop (flat, square windows, white title bars, dark taskbar, a light beam on a deep blue wallpaper). The look is in `game/levels/01-ransomware/level.css`, scoped to `body.y2017`, so the briefing and debrief keep the shared look.

## Level 2: Emotet (2021, Operation LadyBird)

**Type:** Trojan / botnet \
**Player:** an investigator on the Dutch police High Tech Crime team \
**Objective:** take the botnet away from the criminals and decide what happens to the infected PCs \
**Research:** [emotet.md](../research/malware-types/trojans/emotet.md)

The level has three parts. Each one teaches one thing about trojans: how they get in, how the botnet behind them stays alive, and why switching it off is a decision and not only a technical step.

### Part 1: the way in

The player starts on the team's workstation (the same desktop as level 1).

* **Mail.** A victim company has forwarded a suspicious email. It looks like a reply inside a real conversation: the earlier messages are quoted underneath and the sender is someone the victim knows. Attached: `Invoice_0127.doc`.
* **Document viewer.** Opening the attachment shows the "Enable content" trick: a blurred page with a notice that the document was made in an older version of Word and the reader must click "Enable content" to see it.
* **Trap.** Clicking "Enable content" on the workstation infects it. The player gets a time penalty and an explanation of what that click does.
* **Macro viewer.** The macro can be opened without running it, but it is scrambled, like the real ones. The player can see that it starts a hidden command and nothing more.
* **Sandbox VM.** The safe way is to let the document run in an isolated VM. Emotet installs itself there, and the police now have a bot of their own.
* **Terminal.** A shell inside the VM, like the terminal in level 1. `ps` lists the running programs, and one of them is unsigned and was started by Word. `dump <pid>` prints the readable text in that program's memory, which includes the list of servers the botnet uses right now. That list becomes the targets on the map, and it stays up to date because the bot gets every new list the operators send. Extra commands: `netstat` shows which server the bot is talking to, `decode Invoice_0127.doc` unscrambles the macro.

What the player learns: the document is the trojan. It does nothing until the reader lets it, and an infected PC always carries a list of servers.

### Part 2: the botnet map (live operation)

A map with three columns: infected PCs, a first layer of servers, then backend servers. This part runs in real time and can be lost.

* Every server needs a police team at its door. The player clicks a server to send its team.
* Teams need different times depending on the country (6 to 24 seconds).
* A team that has arrived can only wait 8 seconds, then it has to pull back and be sent again. Sending everyone at once therefore fails: the fast teams are gone before the slow ones arrive. The player has to send the slowest first and time the rest.
* The operators replace one server every 75 seconds. The countdown is on the map, and the team for a replaced server has to start from zero.
* **Strike:** one button. If every team is at the door, the first layer is seized.
* **If a team is missing:** the infected PCs fall back to the servers still standing and the operators replace the whole list. Time penalty, all teams back at base.
* **Backend:** seizing the first layer shows the three backend servers and starts a 45-second countdown, because the operators have noticed and are wiping them. Same timing game with three teams. If the time runs out or the strike is incomplete, the operators set up new relays and the whole operation starts again.

What the player learns: a botnet has no single off switch. Every infected PC knows several servers, so the takedown only works if all of them go at the same moment, and that is a coordination problem between countries.

### Part 3: the last update

With the servers in police hands, every infected PC now asks the police for its next update. A mail from the public prosecutor gives the deadline: on 25 April 2021 at 12:00 Emotet has to remove itself, not earlier and not later.

The update is shown as a short piece of C-style code with five boxes to fill in, then "Compile & send":

| Box | Options | Correct | Why the others are wrong |
|---|---|---|---|
| `C2_SERVERS` | OPERATORS / POLICE | POLICE | The PCs keep calling the old addresses, and the criminals only need one of them back |
| `NOTIFY_OWNERS` | false / true | true | Other malware and stolen passwords stay, and nobody knows to clean up |
| `REMOVE_OTHER_MALWARE` | false / true | false | The police may only touch what Emotet itself installed |
| `tm_mon` | a number | 3 | Months are counted from 0, so April is 3. Typing 4 gives 25 May |
| `tm_mday` | a number | 25 | Any other day misses the court's deadline. Today or earlier removes Emotet at once and the evidence is gone |

The month is the small code puzzle of the level, and it is real: the first researcher who read the police update saw month 3 and announced 25 March.

Empty boxes or impossible numbers give a compiler error and cost nothing. A wrong update shows the first thing that goes wrong with it, costs time, and the player changes the code and sends again.

### Hints

1. Never enable content on the workstation. Run the document in the Sandbox VM, then use the Terminal to read what Emotet keeps in memory: type `help`.
2. Every team needs a different time and can only wait 8 seconds at the door. Sending all at once doesn't work: start with the slowest.
3. The full path: `ps`, `dump 2284`, slowest team first, each other team when the slowest has as long left as that team needs, strike when all are at the door, the same for the backend, then POLICE, true, false, `tm_mon` 3, `tm_mday` 25.

### Debrief

* **What stays on the PCs:** the other malware Emotet installed (TrickBot, Qakbot, Ryuk). The update only removed Emotet.
* **Warning victims:** the Dutch police site where people could check their email address against the stolen data.
* **The month that starts at zero:** the date in the real police update and the researcher who first read it as 25 March.
* **It came back:** Emotet returned in November 2021.
* **The method was reused:** Qakbot was taken down the same way in 2023.

Stats shown: time, hints used, strikes called, wrong moves.

Quiz ideas:

1. Why did the email look trustworthy? (It was a reply inside a real, stolen conversation.)
2. Why did the police have to seize all servers at the same time? (Infected PCs switch to any server that's left.)
3. What did the uninstall on 25 April not fix? (Other malware that came in through Emotet, and stolen passwords.)

Discussion question: the police changed software on more than a million privately owned computers without asking the owners. Was that right? Where is the line?

### Where the game simplifies

| In the game | In reality |
|---|---|
| Teams need seconds and the operators change a server every 75 seconds | The preparation took a long investigation and the action a week |
| One short list of servers | Several hundred servers in three separate botnets, with lists that changed all the time |
| The player schedules the uninstall | The Dutch police took over the main servers in the Netherlands. The uninstall update was made and sent by the German BKA |

The debrief mentions all three, plus the limit the police had to keep to: only what Emotet's operators had installed.

### As built

* Unlock keyword for the hub (said at the end of the mini-lecture): LADYBIRD.
* In-game date: 26 January 2021, the day of the real takeover. It was announced on the 27th.
* Time penalties: +2:00 for clicking "Enable content" on the workstation, +1:00 for a strike with a team missing or a wrong update. Losing the backend costs no extra time, but the operation starts over.
* 6 relays and 3 backend servers. The numbers that set the difficulty (team times, the 8-second wait, the 75-second list change, the 45-second backend countdown) are constants at the top of `game/levels/02-trojan/level.js`.
* All addresses are made up per attempt from the ranges reserved for documentation.
* The desktop is styled after a managed 2021 workstation (light taskbar, title bars in a navy accent colour, navy wallpaper with the team name). The look is in `game/levels/02-trojan/level.css`, scoped to `body.y2021`.


## Level 3: Operation Triangulation (2023, zero-click spyware)

**Type:** Spyware \
**Player:** an analyst in Kaspersky's security team, Moscow headquarters \
**Objective:** find every infected iPhone, prove it, cut off the attackers, limit the damage and report how it got in \
**Research:** [triangulation.md](../research/malware-types/spyware/triangulation.md)

Same desktop as levels 1 and 2, with eight apps: Mail, SIEM, MDM, Backup inspector, Terminal, Corporate DNS, Accounts and Incident report. Target play time: about 10 minutes.

### Difficulty compared with levels 1 and 2

Level 3 is meant to be the hardest so far, without becoming longer than about 10 minutes:

* **Fewer labels.** The SIEM no longer marks domains as new and no longer counts suspicious domains per phone. The corporate DNS doesn't say what a domain is for or when it was first seen. Players check that themselves in the Terminal.
* **Nobody says how many.** The incident report lists what the player has done (by name), not "x of y". The player decides when the incident is closed.
* **A phone the network can't see.** One infected phone isn't on the office Wi-Fi when the level starts.
* **The job doesn't end at cleanup.** The player has to work out what the spyware took and act on it.

Kept on purpose: sorting the SIEM by data sent, the "What" column (e.g. "File download (iMessage attachment)"), the "aborted" mark on the failed update, and the live traffic counter.

### Part 1: something is talking

* **Mail.** The SOC duty engineer reports the alert. The head of research explains that an iPhone can only be backed up, not scanned, and sets three rules: no erase before a backup, look a domain up before you block it, and tell Apple how it got in. IT explains the difference between a block and a sinkhole. Sergei Volkov's office mentions he's back from a business trip at about 11:20, and his battery has been draining since the trip.
* **SIEM.** The phones on the mobile Wi-Fi, sortable by data sent. On three phones (Orlov, Morozova, Smirnov) traffic to unfamiliar domains starts right after a push from Apple's iMessage service and a 242 KB download from iCloud, and an iOS update download was aborted. Every phone also talks to unfamiliar but harmless domains (a weather app, a news app, the company chat).
* **Terminal.** `whois` and `dig` (also `nslookup`, `host`, `whois <ip>`). The attacker's domains were registered a few months ago, with the owner hidden, and run on rented virtual servers paid by the hour. The harmless ones are years old, with a named company behind them.

### Part 2: proof

* **MDM.** Back up, Update iOS, Restart, Erase & update. Backups run one at a time. Volkov's phone can't be reached until it joins the Wi-Fi.
* **Update iOS** fails on infected phones: a clue, because the real spyware blocked updates.
* **Backup inspector.** The timeline check with a filter box. Infected phones show `IMTransferAgent`, an emptied folder under `Library/SMS/Attachments`, then `BackupAgent` using data. Every phone also shows the normal `BackupAgent2`. Volkov's timeline starts nine days earlier, on his trip.
* **Verdict.** Infected or Clean per backup.
* **The danger mail.** After the first confirmed infection, the head of research compares the SIEM with calendars: Smirnov's phone sent 28 MB during the hour-long management meeting while it lay face down, about an hour of compressed speech. The mail spells out what full spyware takes: microphone, keychain with VPN and email passwords, location, messages and app data. And that erasing a phone doesn't undo it.

### Part 3: cut off, find the last phone, clean up, limit the damage

* **Corporate DNS.** Block or Sinkhole per domain. A sinkhole sends the phone to our own server and logs every attempt with the device name, newest first, at the top of the window.
* **The hidden phone.** Volkov's phone joins the Wi-Fi about 2.5 minutes in (11:21 in game). If its domains are sinkholed, it appears in the sinkhole log with a toast. If they're only blocked, it never shows up in the SIEM or anywhere else: its only traces are the MDM (online, iOS 15.4.1) and the mail from his office.
* **Erase & update** the four phones, after their backups.
* **Accounts.** Reset passwords and sign out per person.
* **Incident report.** What has been done (by name), what the attackers must be assumed to have (checkboxes), and how the spyware got in. Sending checks, in this order:
  1. All three visible phones confirmed and erased, all attacker domains cut off.
  2. Volkov's phone confirmed and erased. If not: "One more phone", which explains whether the sinkhole log already showed it or why a block hid it.
  3. The damage assessment: audio, keychain, location, app data; not the file servers, and not "nothing".
  4. The way in: an iMessage attachment that ran without a tap.
  5. Passwords reset for all four owners. If not: someone signs in to an infected person's mailbox from the attacker's server with the right password.
* **Win.** Sending a report that passes all five.

### Traps

| Action | What happens | Cost |
|---|---|---|
| Erase an infected phone without a backup | The evidence is gone. Rewound | +2:00 |
| Restart an infected phone | Quiet for 9 seconds, then a new iMessage, a 242 KB attachment and the same domains again | +1:00 |
| Block or sinkhole a domain people need (Apple, email, chat, weather, news, search) | Helpdesk floods. Undone | +1:00 |
| Wrong verdict on a backup | Read the timeline again | +1:00 |
| Send the report too early, with a missed phone, wrong damage, wrong way in or passwords not reset | Explanation, report not sent | +1:00 each |
| Erase a clean phone | The owner complains | none |

### Hints

1. Sort the SIEM by data out and look at what happened just before the traffic to unfamiliar domains. Back up before you touch a phone. Check domains with `whois` and `dig`.
2. In the Backup inspector, filter on `Datausage`: one old program has no reason to go online. The attacker's domains are months old, owner hidden, cheap servers. Sinkhole rather than block. Read your mail: what did the spyware take?
3. The full solution: Orlov, Morozova, Smirnov and Volkov; `BackupAgent`; sinkhole the three domains; erase and reset all four; damage = audio, passwords, location, app data; way in = iMessage attachment without a tap.

### Debrief

* **What really happened**, **zero-click**, **four zero-days**, **what the implant did**, **a reboot is not a fix**, **validators**, **Apple's patches**: as before.
* **Why spyware like this is so dangerous** (new): training doesn't help against zero-click; the phone is a microphone, tracker and key ring in one; cleaning up doesn't undo what was taken and stolen passwords keep working; you only see what's on your network; it can run for years.
* **Who was behind it** (neutral) and **it didn't disappear** (Coruna, 2026).
* **Where the level simplified:** the time, the backups, the response steps (not described publicly by Kaspersky), how the player learns what was taken (the real module list came from analysing the implant; the 28 MB meeting and Volkov's trip are invented), and the made-up domains, registration data, IPs and people.

Quiz:

1. How did the spyware get onto the phones? (An iMessage attachment ran an exploit without any tap.)
2. An infected phone is erased and updated. Why is the incident not over? (The attackers still have what it stole, such as saved passwords.)
3. Why was a restart not a fix? (The attackers could infect the phone again, and the spyware blocked updates.)
4. Why is a DNS sinkhole often better than a block? (Every device that calls the domain is logged.)

Discussion questions: checking employees' personal phones for spyware; and who should be told that an hour-long management meeting was recorded.

### As built

* Unlock keyword: ZEROCLICK.
* In-game date "early 2023", starting at 11:06. Volkov arrives after `ARRIVE_MS` (150 seconds). If a player sends the report before that, he arrives at that moment.
* Fixed scenario, so hint 3 can name the phones. All data is at the top of `game/levels/03-spyware/level.js`: `DEVICES`, `C2`, `DOMAINS`, and the Terminal's `WHOIS`, `A` and `IPWHOIS` tables.
* Domains end in `.example` and IP addresses come from the ranges reserved for documentation (192.0.2.x, 198.51.100.x, 203.0.113.x), except for Apple, Google and Microsoft, whose addresses are in their real ranges.
* The desktop is styled after a 2023 desktop (dark mode, rounded windows, a translucent centred taskbar, a soft colour bloom as wallpaper). The look is in `game/levels/03-spyware/level.css`, scoped to `body.y2023`.


## Level 4: Blaster (2003, the countdown)

**Type:** Worm \
**Player:** a home user in August 2003, not an expert \
**Objective:** get the PC clean and patched before it stops working \
**Research:** [blaster.md](../research/malware-types/worms/blaster.md)

This level is built differently from the first three. The player does not have to find anything out: the fix already exists and a friend passes it on. The difficulty is applying it on a PC that is falling apart, in an order that works.

### The desktop: from cheerful to bleak

The level gets its own look, not the dark analyst workstation of the other levels.

* **At the start:** a bright, casual home PC in the summer holidays. Blue sky and green hill as wallpaper, big colourful icons, a chat window with a friend, a music player, holiday photos, a half-written party invitation.
* **Decay:** one number from 0 to 100% drives everything the player sees. It rises slowly with time while the worm is active and jumps with every forced restart.
* **What changes as it rises:** colours fade towards grey, the sky darkens, icons go missing or turn into blank squares, text in windows garbles, windows open slowly or not at all, copy and paste stops, the clock shows nonsense, the friend's messages stop arriving, error boxes pile up.
* **At 100%:** Windows no longer starts. The player has to reinstall (large time penalty) and starts again with a clean but still unpatched PC.
* **After the fix:** the colours come back.

### The countdown

A box appears: "This system is shutting down. Please save all work in progress. Time before shutdown: 60 seconds." When it reaches zero the PC restarts: every open window closes, downloads are lost, decay jumps, and the worm is running again.

Four rules make this hard:

* **A crash lasts until the next restart.** The countdown appears because the worm's break-in crashed a Windows service. `shutdown -a` stops the countdown but does not bring the service back: network settings and Windows Update answer "The RPC server is unavailable" until Windows has restarted.
* **After every restart there is a race.** About 18 seconds after the PC is back up, the next infected PC attacks and the service crashes again. The firewall can only be switched on inside that window.
* **The firewall does not make the PC safe.** It keeps the internet out, but a second infected PC is inside the home network (the sister's laptop). With the firewall on, a hit still comes about every 30 seconds. Every hit crashes the service again and puts the worm and its startup entry back. Nothing is safe until the patch is installed.
* **Popups.** Spam windows of the time (ads, "Messenger Service" messages) appear on top of everything and take the keyboard away from whatever the player is typing. They come faster as health drops. Clicking the ad itself opens two more. Only the small x closes one.

The patch is therefore a second race: the download only fits between two hits if the worm is not running. The player has to end the worm and untick its startup entry right after a hit, restart, and get the patch downloaded and installed before the next one.

The level starts with a healthy PC and 5 calm seconds, in which the friend's first message warns about the worm. Then the first infection arrives, whatever the player has done, the service crashes and the countdown starts. So the first restart cannot be avoided.

### The fix, as passed on by a friend

The friend's older brother found the steps on the internet. They arrive in the chat window one by one during the first minute. Only the casual things (chat, invitation, photos) are icons on the desktop. Every tool is opened by pressing start and typing its name, as the friend passes it on:

| Step | Typed in the Run box | What it does | If it is skipped or done too late |
|---|---|---|---|
| Stop the countdown | `shutdown -a` | Stops the restart that is counting down. Windows stays half broken | The PC restarts by force and loses 20% health |
| Restart properly | `shutdown -r` | Brings the crashed service back and starts the 18-second race | Network settings and Windows Update stay unavailable |
| Switch on the firewall | `ncpa.cpl`, then tick the box | Hits come every 30 seconds instead of every 10 to 15 | There is never enough time between two hits for the patch |
| End `msblast.exe` | `taskmgr` | The worm stops running, health stops dropping and the connection is fast again. The next hit brings it back | Health keeps dropping and the patch download is too slow to fit between two hits |
| Untick "windows auto update" | `msconfig` | The worm does not start with Windows at the next restart. The next hit ticks it again | The worm runs again after the restart and slows the download |
| Download and install the patch MS03-026, then restart | `wupdmgr` | The hole is closed for good, hits no longer do anything | The PC stays open to every hit |

The level is won after the restart that installs the patch, if the worm is gone, its autostart entry is gone and the firewall is on.

All six commands are real Windows XP commands. Below 65% health the Run box starts losing keystrokes, so commands have to be typed with more and more care. In the last seconds of a countdown the screen pulses red.

### Hints

1. Everything is opened from start. `shutdown -a` stops the countdown, but Windows stays half broken until a real restart: `shutdown -r`.
2. Right after a restart there are about 18 seconds before the next hit: use them for `ncpa.cpl` and the firewall box. The firewall only slows the hits down to one every 30 seconds.
3. The full order: `shutdown -r`, at once `ncpa.cpl` and the firewall. After the next hit: `taskmgr` (end msblast.exe), `msconfig` (untick windows auto update), `shutdown -r`. As soon as it is back up: `wupdmgr`, download, install, restart. Close popups with their small x.

### Debrief

* **What really happened:** the worm got in without a click, and the countdown was a side effect of the break-in.
* **Twenty-six days:** the patch was out almost four weeks before the worm.
* **Why the order mattered:** people who went for the patch first could not download it in 60 seconds, and people who only removed the worm were infected again.
* **What it changed:** Windows XP Service Pack 2 switched the firewall on by default a year later.
* **It happened again:** Sasser, nine months later, with the same symptoms.
* **The attack that failed:** the worm was meant to knock out Windows Update and aimed at the wrong address.

Stats shown: time, hints used, restarts, highest decay reached.

Quiz ideas:

1. How did Blaster get onto a PC? (By itself over the network. No click was needed.)
2. Why did the countdown keep coming back? (Other infected PCs kept attacking the same hole.)
3. Why install the patch if the worm is already removed? (Without it the PC is infected again.)
4. What would have kept most home PCs safe? (The patch from July, or a firewall that was switched on.)

Discussion question: the fix was free and had been out for 26 days. Who was responsible for the millions of infected PCs: the users, Microsoft, or the person who wrote the worm?

### Where the game simplifies

| In the game | In reality |
|---|---|
| The whole desktop decays: colours, icons, text | Functions that depend on the crashed service stopped working. The rest is exaggerated so the damage can be seen |
| Decay reaches 100% in a few minutes | A PC could go on restarting for days |
| A friend passes on the steps | The steps were on Microsoft's and CERT's websites and on forums |
| The patch downloads in under a minute | On a dial-up line it took much longer |
| Eighteen seconds between a restart and the next attack | The time varied from PC to PC |
| An infected laptop inside the house keeps getting past the firewall | Invented for the game, so that nothing is safe before the patch. Blaster did also spread inside local networks |
| Spam popups | Part of using Windows XP in 2003, but not caused by Blaster |

### As built

* Unlock keyword for the hub (said at the end of the mini-lecture): MSBLAST.
* In-game date: 12 August 2003, starting at 14:12.
* The numbers that set the difficulty are constants at the top of `game/levels/04-worm/level.js`: 5 calm seconds before the first infection, a 25-second countdown, 18 seconds after a restart until the first hit, a hit every 15 seconds after that with the firewall off or every 30 seconds with it on, 150 seconds of running worm to full decay, +20% decay per forced restart, and a patch download of 60 seconds with the worm running or 15 without. A popup appears every 15 seconds at full health, down to every 4 seconds at low health, with at most 6 on screen.
* Time penalty: +3:00 for reinstalling Windows at 100% decay. Nothing else costs time directly.
* The timer in the top bar counts up as in the other levels. "PC health" in the taskbar shows the decay.
* The look is in `game/levels/04-worm/level.css` and only applies to this level.
* Ending `svchost.exe` in Task Manager starts a countdown too, as it did on a real PC.

## Bonus level: You Are An Idiot (2000s, the joke program)

**Type:** Joke program \
**Player:** someone who followed a link a friend sent \
**Objective:** make it stop

Like every other level, this one runs on a fake desktop inside the page. Nothing touches the player's real browser or screen. It stays with what the original did and adds no tricks of its own.

### How it plays

* **Briefing with a heads-up.** The level is loud, and the windows flip between black and white.
* **The window.** One small window opens: smiling faces and the words "you are an idiot", with the song on repeat. It bounces around the desktop by itself.
* **Closing makes it worse.** Every window that is closed opens six more, up to 40 at once. Pressing Esc, the reflex escape key, opens six more as well.
* **No shortcut to the fix.** There is no Task Manager button. The player presses Start, which opens a Run box, and has to type `taskmgr`. Anything else gets "Windows cannot find".
* **Win.** In Task Manager, ending the browser process (`iexplore.exe`) closes every window at once. Ending one of the other two processes changes nothing.

What the player learns: a program that takes your screen away is stopped by ending the program, not by fighting its windows, and browsers were later changed so a page can no longer do this.

### Comfort and safety

* The colours flip once a second, and not at all if the player's system is set to reduce motion.
* There is no mute button. The song stops when the level is won or left. The briefing tells players to turn their volume down first if they need to.
* The level plays `idiot.mp3` from its own folder. If that file is missing, a jingle and a speech voice of our own play instead.

### Hints

1. Count the windows before and after you close one.
2. You can't win by clicking. What do you do with a program that won't stop?
3. Start at the bottom left, type `taskmgr`, Enter, then end `iexplore.exe`.

### Debrief

* **What really happened:** a prank web page whose early version opened copies of itself faster than they could be closed. Its author is unknown.
* **What stopped it then:** ending the browser, or switching the PC off.
* **What stops it now:** pop-up blockers, and rules about which windows a page may open and move. That is why the level fakes it on a desktop inside the game.
* **Why it is in a malware workshop:** no damage, but still code you did not ask for taking control.

Discussion question: it deleted nothing and stole nothing. Is a prank that only takes your screen away still malware?

### Where the game simplifies

| In the game | In reality |
|---|---|
| Windows on a fake desktop | Real browser windows moving across the real screen |
| Six new windows per closed one | The usual description of the original. We could not check the original script |
| Start, Run, `taskmgr` | Most people pressed Ctrl+Alt+Del, which a web page cannot imitate |

### As built

* Unlock keyword for the hub: BONUS.
* The limits (40 windows, 6 per closed one, window size) are constants at the top of `game/levels/bonus-idiot/level.js`.
* The hub shows the card as "BONUS" instead of a level number.
* No separate research file. The sources are in the level's debrief.
