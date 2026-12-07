# Level designs

One section per level: what the player does, how they win and what the debrief says. Research behind each case is in [docs/research/malware-types/](../research/malware-types/).

| # | Case | Status |
|---|---|---|
| 1 | WannaCry | Built: [game/levels/01-ransomware/](../../game/levels/01-ransomware/), design below |
| 2 | Emotet | Built: [game/levels/02-trojan/](../../game/levels/02-trojan/), design below |
| 3 | Operation Triangulation | Built: [game/levels/03-spyware/](../../game/levels/03-spyware/), design below |
| 4 | Blaster | Built: [game/levels/04-worm/](../../game/levels/04-worm/), design below |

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

## Level 3: Operation Triangulation (2023, zero-click spyware)

**Type:** Spyware \
**Player:** an analyst in Kaspersky's security team, Moscow headquarters \
**Objective:** find the spyware on colleagues' iPhones, cut it off and report how it got in \
**Research:** [triangulation.md](../research/malware-types/spyware/triangulation.md)

Same desktop as levels 1 and 2, with six apps: Mail, SIEM, MDM, Backup inspector, Corporate DNS and Incident report. The level has three parts. Each one teaches one thing about spyware: it hides, so you have to find it in data you already have; you prove it from evidence instead of guessing; and cleaning up has an order.

### Part 1: something is talking

* **Mail.** The SOC duty engineer reports the SIEM alert: phones on the mobile Wi-Fi keep sending megabytes to domains nobody has seen. Nobody installed or clicked anything. The head of research explains that an iPhone can't be scanned, only backed up, and sets two rules: no phone is erased before it has a backup, and Apple has to hear how it got in. IT reminds everyone not to block Apple's domains.
* **SIEM.** Eleven phones, sortable by data sent. Four talk to new domains. Selecting a phone shows its connections for the day. On three phones the strange traffic starts right after a push from Apple's iMessage service and a 242 KB download from iCloud, and an iOS update download was aborted. The fourth (Mark Lebedev, Marketing) made one big upload to a new domain, with nothing before it.
* **Live counter.** "To new domains right now" shows how many MB per minute are leaving. It drops as phones are cut off or cleaned, and reaches zero when the player is done.

What the player learns: spyware doesn't announce itself. The first sign is often traffic, and the interesting part is what happened just before it.

### Part 2: proof

* **MDM.** Each phone has Back up, Update iOS, Restart and Erase & update. Backups run one at a time and take a few seconds each.
* **Update iOS** fails on the three infected phones ("Software Update Failed"): a clue, because the real spyware blocked updates.
* **Backup inspector.** Run the timeline check on a backup and read which programs used network data and which files changed, with a filter box. Infected phones show `IMTransferAgent` (an attachment arrives), an emptied folder under `Library/SMS/Attachments`, then `BackupAgent` using megabytes of data and a changed software-update setting. Every phone, clean or not, also shows `BackupAgent2` from last night's normal backup. The decoy phone's big upload belongs to the ClipVault app.
* **Verdict.** The player marks each checked backup Infected or Clean.

What the player learns: the proof is in the logs, and reading carefully matters. `BackupAgent` and `BackupAgent2` differ by one character, and only one of them is a sign of spyware.

### Part 3: cut it off, clean up, report

* **Corporate DNS.** All domains the phones used today, with how many phones used them and when each was first seen. The player blocks the three control domains. The counter drops for each phone whose domains are all blocked.
* **Erase & update** in the MDM, once a phone has a backup. The phone comes back on iOS 16.3, which the attack chain doesn't work on.
* **Incident report.** A checklist (infected phones confirmed, control domains blocked, phones erased and updated) and one question: how did the spyware get onto the phones? Options: a tapped link in a text message, an iMessage attachment that ran without a tap, an App Store app, a charging cable.
* **Win.** Sending the report with the right answer once the checklist is complete.

What the player learns: containment and cleanup have an order (evidence, cut off, clean), and the most useful thing a victim company can do is tell the vendor, so the hole is closed for everyone.

### Traps

| Action | What happens | Cost |
|---|---|---|
| Erase an infected phone without a backup | "The evidence is gone": no proof, nothing for Apple. Rewound | +2:00 |
| Restart an infected phone | Traffic stops, then 9 seconds later a new iMessage, a 242 KB attachment and the control domains again | +1:00 |
| Block an Apple domain, Google or company mail | iMessage, iCloud or updates stop for the whole building. Undone | +1:00 |
| Block the decoy's domain | Marketing's uploads stop, and nothing proved it was malicious. Undone | +1:00 |
| Wrong verdict on a backup | The head of research asks you to read the timeline again | +1:00 |
| Wrong answer in the report | Explanation of what the evidence shows | +1:00 |
| Erase a clean phone | The owner complains. Counted as a wrong move | none |

### Hints

1. Sort the SIEM by data out and look at what each suspicious phone did just before the strange traffic. Back up a phone in the MDM before you touch it.
2. In the Backup inspector, filter on `Datausage`. One program is an old system program that has no reason to go online. A program with almost the same name is normal.
3. The full path: Orlov, Morozova and Volkov are infected, Lebedev only uploads a video. Back up, mark infected on `BackupAgent` (not `BackupAgent2`), block the three unknown domains but not `clipvault-upload.example`, erase & update the three phones, report "an iMessage attachment that ran without a tap".

### Debrief

* **What really happened:** the SIEM on Kaspersky's mobile Wi-Fi, backups checked with the Mobile Verification Toolkit, `BackupAgent` as the most reliable trace, the report on 1 June 2023 and `triangle_check` the day after.
* **Zero-click, four zero-days, the ADJUST font instruction from the early nineties and the undocumented hardware feature.**
* **What the implant did:** microphone (paused while the screen is in use or the battery is low), keychain, app databases, location.
* **A reboot is not a fix:** no persistence, but reinfection and blocked updates. The advice was a factory reset plus an immediate update.
* **Validators:** the attackers checked they weren't on a researcher's device, and were still caught by a security company.
* **Apple's patches** in June and July 2023.
* **Who was behind it:** unknown. The FSB's claim and Apple's denial, presented neutrally.
* **It didn't disappear:** Coruna (2026) is an updated version of the framework.

Stats shown: time, hints used, MB sent to the attackers, wrong moves.

Quiz:

1. How did the spyware get onto the phones? (An iMessage attachment ran an exploit without any tap.)
2. Why did Kaspersky check backups instead of scanning the phones? (iOS doesn't let any app look inside the system.)
3. Why was a restart not a fix? (The attackers could infect the phone again, and the spyware blocked updates.)
4. Which trace in the backups was the most reliable? (The old `BackupAgent` process using network data.)

Discussion question: your company's security team wants to back up and check the personal phones employees bring into the office. Is that acceptable? What would have to be agreed first, and what should the team be allowed to see?

### Where the game simplifies

| In the game | In reality |
|---|---|
| Minutes from alert to report | Spotted early in 2023, published in June after months of work |
| One-click backup, ten-line timeline | iTunes or `idevicebackup2`, then `mvt-ios`; real timelines are long |
| The player blocks the control domains | Kaspersky's write-ups don't describe their containment steps |
| Made-up domains, phones and people | Kaspersky published the real control domains |

The debrief mentions all four.

### As built

* Unlock keyword for the hub (said at the end of the mini-lecture): ZEROCLICK.
* In-game date: "early 2023", starting at 11:06. The real day isn't public.
* Time penalties: +2:00 for erasing an infected phone without a backup, +1:00 for each other trap in the table above.
* Fixed scenario: the same three phones are infected in every attempt, so hint 3 can name them. The data is at the top of `game/levels/03-spyware/level.js` (`DEVICES`, `C2`, `DOMAINS`), and the backup time is the constant `BACKUP_SECS`.
* Domains end in `.example`, which is reserved for examples, so none of them is a real server.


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
* **After every restart there is a race.** About 10 seconds after the PC is back up, the next infected PC attacks and the service crashes again. The firewall can only be switched on inside that window.
* **The firewall does not make the PC safe.** It keeps the internet out, but a second infected PC is inside the home network (the sister's laptop). With the firewall on, a hit still comes about every 30 seconds. Every hit crashes the service again and puts the worm and its startup entry back. Nothing is safe until the patch is installed.
* **Popups.** Spam windows of the time (ads, "Messenger Service" messages) appear on top of everything and take the keyboard away from whatever the player is typing. They come faster as health drops. Clicking the ad itself opens two more. Only the small x closes one.

The patch is therefore a second race: the download only fits between two hits if the worm is not running. The player has to end the worm and untick its startup entry right after a hit, restart, and get the patch downloaded and installed before the next one.

The level starts with the service already crashed and the countdown running, so the first restart cannot be avoided.

### The fix, as passed on by a friend

The friend's older brother found the steps on the internet. They arrive in the chat window one by one during the first minute. Only the casual things (chat, invitation, photos) are icons on the desktop. Every tool is opened by pressing start and typing its name, as the friend passes it on:

| Step | Typed in the Run box | What it does | If it is skipped or done too late |
|---|---|---|---|
| Stop the countdown | `shutdown -a` | Stops the restart that is counting down. Windows stays half broken | The PC restarts by force and loses 20% health |
| Restart properly | `shutdown -r` | Brings the crashed service back and starts the 10-second race | Network settings and Windows Update stay unavailable |
| Switch on the firewall | `ncpa.cpl`, then tick the box | Hits come every 30 seconds instead of every 10 to 15 | There is never enough time between two hits for the patch |
| End `msblast.exe` | `taskmgr` | The worm stops running, health stops dropping and the connection is fast again. The next hit brings it back | Health keeps dropping and the patch download is too slow to fit between two hits |
| Untick "windows auto update" | `msconfig` | The worm does not start with Windows at the next restart. The next hit ticks it again | The worm runs again after the restart and slows the download |
| Download and install the patch MS03-026, then restart | `wupdmgr` | The hole is closed for good, hits no longer do anything | The PC stays open to every hit |

The level is won after the restart that installs the patch, if the worm is gone, its autostart entry is gone and the firewall is on.

All six commands are real Windows XP commands. Below 65% health the Run box starts losing keystrokes, so commands have to be typed with more and more care. In the last seconds of a countdown the screen pulses red.

### Hints

1. Everything is opened from start. `shutdown -a` stops the countdown, but Windows stays half broken until a real restart: `shutdown -r`.
2. Right after a restart there are about 10 seconds before the next hit: use them for `ncpa.cpl` and the firewall box. The firewall only slows the hits down to one every 30 seconds.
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
| Ten seconds between a restart and the next attack | The time varied from PC to PC |
| An infected laptop inside the house keeps getting past the firewall | Invented for the game, so that nothing is safe before the patch. Blaster did also spread inside local networks |
| Spam popups | Part of using Windows XP in 2003, but not caused by Blaster |

### As built

* Unlock keyword for the hub (said at the end of the mini-lecture): MSBLAST.
* In-game date: 12 August 2003, starting at 14:12.
* The numbers that set the difficulty are constants at the top of `game/levels/04-worm/level.js`: a 25-second countdown, 10 seconds after a restart until the first hit, a hit every 15 seconds after that with the firewall off or every 30 seconds with it on, 150 seconds of running worm to full decay, +20% decay per forced restart, and a patch download of 60 seconds with the worm running or 15 without. A popup appears every 15 seconds at full health, down to every 4 seconds at low health, with at most 6 on screen.
* Time penalty: +3:00 for reinstalling Windows at 100% decay. Nothing else costs time directly.
* The timer in the top bar counts up as in the other levels. "PC health" in the taskbar shows the decay.
* The look is in `game/levels/04-worm/level.css` and only applies to this level.
* Ending `svchost.exe` in Task Manager starts a countdown too, as it did on a real PC.
