/* level 04: blaster (worm), content and puzzle logic only
 * the frame (hud, hints, messages, win, debrief) comes from shared/engine.js
 * the desktop (icons, windows, taskbar, in-game clock) from shared/modes/desktop.js
 * the cheerful home-pc look and its decay are in level.css
 *
 * the pc starts healthy: a few calm seconds with the friend's warning, then the first infection
 * every tool is opened by typing its name in the run box (start), as the friend passes them on
 * win path: restart (shutdown -r, or let the countdown run out) -> in the few seconds
 * before the next attack: ncpa.cpl and switch on the firewall -> after the next hit:
 * taskmgr, end msblast.exe -> msconfig, untick its startup entry -> restart -> before
 * the hit after that: wupdmgr, download and install the patch -> restart
 * a crash kills the rpc service until the next restart: shutdown -a only stops the
 * countdown, network settings and windows update stay unavailable
 * the firewall only slows the attacks down (one infected pc is inside the home network),
 * and every hit brings the worm and its startup entry back, so nothing is safe before the patch
 * spam popups sit on top of everything and take the keyboard away
 * the pc decays while the worm runs and jumps with every forced restart
 * at 100% windows no longer starts: reinstall (+3:00) and begin again, unpatched
 */
(function () {
  'use strict';
  const { $, $$, esc, rand, fmt } = window.KS;
  const { toast, dialog, overlay, later, win, penalty } = window.KS.game;
  const D = window.KS.desktop;

  // this attempt's state, set in onStart
  let G = null;
  let loop = null;
  let desk = null;

  // seconds of the shutdown countdown, seconds between attacks from other infected pcs,
  // seconds of running worm until the pc is dead, decay added by a forced restart
  const COUNT = 25, ATTACK = 15, FULL = 150, JUMP = 20;
  // seconds after a restart until the first attack arrives: the only time the firewall can be set
  const RACE = 18;
  // calm seconds at the start, before the first infection: time to read the friend's warning
  const FIRST = 5;
  // seconds between attacks once the firewall is on: it keeps the internet out, but not
  // the infected pc inside the home network, so there is no safe state before the patch
  const LAN = 30;
  // seconds a patch download takes with the worm hogging the line, and without
  // the fast one has to fit into one LAN gap, the slow one never does
  const DL_SLOW = 60, DL_FAST = 15;
  const ADS = [
    ['Messenger Service', 'Message from SYSTEM to ALERT: your registry has 47 errors!! Fix them now at www.fix-ur-registry.example'],
    ['Congratulations!!!', 'You are the 1,000,000th visitor. Click HERE to claim your prize'],
    ['FREE SMILEYS', '10,000 free smileys for your chats :) :D ;) Click to install'],
    ['Warning', 'Your internet connection is not optimized. Speed it up 300% now'],
    ['You have won', 'Punch the monkey and win a trip to Florida'],
  ];

  Object.assign(D.ICON, {
    chat: '<svg viewBox="0 0 40 40"><path d="M5 8h30a3 3 0 013 3v15a3 3 0 01-3 3H19l-8 7v-7H5a3 3 0 01-3-3V11a3 3 0 013-3z" fill="#ffd23f" stroke="#c98a00"/><circle cx="13" cy="18.5" r="2.2" fill="#7a4b00"/><circle cx="20" cy="18.5" r="2.2" fill="#7a4b00"/><circle cx="27" cy="18.5" r="2.2" fill="#7a4b00"/></svg>',
    photos: '<svg viewBox="0 0 40 40"><rect x="4" y="7" width="32" height="26" rx="2" fill="#fff" stroke="#9aa6b8"/><rect x="7" y="10" width="26" height="20" fill="#6ec3f4"/><circle cx="27" cy="15" r="3" fill="#ffe14d"/><path d="M7 30l8-10 6 6 4-4 8 8z" fill="#4caf50"/></svg>',
    net: '<svg viewBox="0 0 40 40"><rect x="4" y="6" width="18" height="13" rx="2" fill="#3f86e8"/><rect x="18" y="19" width="18" height="13" rx="2" fill="#3f86e8"/><rect x="7" y="9" width="12" height="7" fill="#cfe3ff"/><rect x="21" y="22" width="12" height="7" fill="#cfe3ff"/><path d="M13 19v7h5M27 19v-7h-5" fill="none" stroke="#1d4f9c" stroke-width="2"/></svg>',
    startup: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="8" fill="#9aa6b8"/><circle cx="20" cy="20" r="3.5" fill="#fff"/><path d="M20 6v6M20 28v6M6 20h6M28 20h6M10 10l4.5 4.5M25.5 25.5L30 30M30 10l-4.5 4.5M14.5 25.5L10 30" stroke="#9aa6b8" stroke-width="4"/></svg>',
  });
  D.ICON.invite = D.ICON.txt; D.ICON.taskmgr = D.ICON.monitor;
  // only the casual things are on the desktop, the tools are opened from the run box
  const ICONS = [['chat', 'ChatPal'], ['invite', 'party invite.txt'], ['photos', 'Holiday pics']];

  /* ---------- state ---------- */
  function newState() {
    return {
      worm: false, autostart: false, firewall: false, patch: 'none', dl: 0, patched: false, rpc: true, hit: false,
      decay: 0, peak: 0, tier: 0, shutAt: 0, attackAt: 0, bootAt: 0, popAt: 0, errAt: 0, busy: false,
      reboots: 0, t0: 0, chat: [], chatN: 0, runMsg: '', need: '', b: {},
    };
  }
  const clean = () => G.patched && !G.worm && !G.autostart && G.firewall;

  // garbles text more the further the pc has decayed, so the damage can be seen
  function junk(s) {
    const p = Math.max(0, G.decay - 25) / 100 * .7;
    return p ? s.replace(/\S/g, c => Math.random() < p ? '▒░▓#?%'[rand(6)] : c) : s;
  }
  function setDecay(v) {
    G.decay = Math.max(0, Math.min(100, v)); G.peak = Math.max(G.peak, G.decay);
    const d = G.decay / 100;
    desk.style.setProperty('--sat', 1 - .95 * d); desk.style.setProperty('--bri', 1 - .45 * d);
    desk.style.setProperty('--night', d);
    const tier = Math.floor(G.decay / 20);
    if (tier === G.tier) return;
    G.tier = tier; desk.dataset.tier = tier;
    $$('#icons .icon span').forEach((s, i) => { s.textContent = junk(ICONS[i][1]); });
    draw('invite'); draw('photos');
  }
  const draw = id => { if (G.b[id]) R[id](G.b[id]); };
  // a decayed pc opens windows late, the way a struggling one does
  function open(id) {
    const wait = Math.max(0, G.decay - 40) * 25;
    if (!wait) { D.openApp(id); return; }
    desk.classList.add('wait');
    later(wait, () => { desk.classList.remove('wait'); if (!G.busy) D.openApp(id); });
  }

  /* ---------- the friend who passes on the fix ---------- */
  // [seconds after the start, message]
  const CHAT = [
    [1, 'heyyy!! WARNING: theres a worm going round today. it got our pc this morning, it kept saying "shutting down in 60 seconds" and restarting. if yours does that, tell me!!'],
    [8, 'oh no. its counting down isnt it?? dont panic, my brother fixed ours'],
    [13, 'press <b>start</b>, type <b>shutdown -a</b>, enter. that stops the countdown'],
    [21, 'but he says windows stays half broken after that!! network stuff and windows update wont open until you restart properly: <b>shutdown -r</b>'],
    [30, `and here is the trick: right after it boots you have like ${RACE} SECONDS before the next infected pc gets you. in that time: start, <b>ncpa.cpl</b>, tick the <b>firewall</b> box. be fast`],
    [38, 'the firewall only keeps the INTERNET out tho. is your sisters laptop on?? if it has the worm too it keeps hitting you from inside the house, just slower'],
    [46, 'so you need the patch <b>MS03-026</b>: <b>wupdmgr</b>, download, install, restart. the download has to finish between two hits'],
    [54, 'it only downloads fast enough if the worm isnt running: <b>taskmgr</b>, end <b>msblast.exe</b>'],
    [62, 'and <b>msconfig</b>, untick <b>windows auto update</b> (sneaky name) or it starts again with windows. every hit puts both back, so do them right before you restart'],
    [70, 'oh and dont click the popups lol, just the little x'],
  ];
  // spam windows of the time: they sit on top of everything and take the keyboard away
  function popup() {
    if ($$('.pop', desk).length >= 6) return;
    const [title, text] = ADS[rand(ADS.length)];
    const p = document.createElement('div'); p.className = 'pop';
    p.style.left = 6 + rand(62) + '%'; p.style.top = 12 + rand(52) + '%';
    p.innerHTML = `<div class="pop-t"><span>${title}</span><button aria-label="Close popup">×</button></div><button class="pop-b">${text}</button>`;
    p.querySelector('.pop-t button').onclick = () => p.remove();
    // clicking the ad is what it wants: two more appear
    p.querySelector('.pop-b').onclick = () => { p.remove(); popup(); popup(); };
    desk.appendChild(p);
    if (document.activeElement && desk.contains(document.activeElement)) document.activeElement.blur();
  }
  function say(html, ms) {
    G.chat.push(html);
    // in a pop-up message the engine styles <b> as the small grey sender line, so bold parts go out as <strong>
    if (G.b.chat) draw('chat'); else toast('Mila (ChatPal)', html.replace(/<(\/?)b\b/g, '<$1strong'), '', () => open('chat'), ms);
  }

  /* ---------- the worm, the countdown, restarts ---------- */
  function attack(t) {
    G.attackAt = t + (G.firewall ? LAN : ATTACK) * 1000;
    if (G.patched) return;
    if (!G.worm || !G.autostart) {
      G.worm = true; G.autostart = true; draw('taskmgr'); draw('startup');
      // the very first infection is silent: the countdown box is how the player finds out
      if (G.hit) toast('Task Manager', G.firewall ? '<strong>msblast.exe</strong> is back. This hit came from inside your home network, where the firewall doesn\'t help.' : '<strong>msblast.exe</strong> is back. Another infected PC on the internet got in the same way the first one did.', 'bad', null, 5000);
    }
    G.hit = true;
    crash(t);
  }
  // the break-in crashes the rpc service: windows counts down to a restart, and until
  // that restart everything that needs the service stays unavailable
  function crash(t) {
    if (!G.rpc) return;
    G.rpc = false; G.shutAt = t + COUNT * 1000;
    if (G.patch === 'downloading') { G.patch = 'none'; G.dl = 0; }
    draw('net'); draw('browser');
  }
  function reboot(forced) {
    G.busy = true; G.reboots++; G.shutAt = 0; G.rpc = true;
    Object.keys(R).forEach(D.closeWin); $$('.pop', desk).forEach(p => p.remove());
    if (G.patch === 'downloading') { G.patch = 'none'; G.dl = 0; }
    if (G.patch === 'installed') G.patched = true;
    // the worm only survives a restart through its startup entry
    G.worm = G.autostart;
    if (forced) setDecay(G.decay + JUMP);
    const o = overlay('<div class="boot"><b>Windows</b><span>is restarting…</span><i></i></div>');
    later(3200, () => {
      o.remove();
      if (G.decay >= 100) { die(); return; }
      G.busy = false; G.bootAt = Date.now(); G.attackAt = G.bootAt + (G.firewall ? LAN : RACE) * 1000;
      if (clean()) { finish(); return; }
      if (G.patched) nudge();
      // stays up for the whole window, so the one thing to do in it can't be missed
      else if (!G.firewall) say(`ITS BACK UP, GO!! you have ${RACE} seconds:<br>1. press <b>start</b><br>2. type <b class="cmd">ncpa.cpl</b> and hit enter<br>3. tick the <b>firewall</b> box`, RACE * 1000);
      else if (G.worm) say('firewall is on but the worm started with windows again. too slow for the download like this');
      else say('GO GO: <b>wupdmgr</b>, download, install, before the laptop hits you again');
      D.openApp('chat');
    });
  }
  // with the patch in, the friend names what still keeps the pc from being clean, one thing
  // at a time, so the player is never left waiting for an ending without knowing why
  function nudge() {
    const need = G.worm ? 'worm' : G.autostart ? 'autostart' : G.firewall ? '' : 'firewall';
    if (need === G.need) return;
    const first = !G.need; G.need = need;
    if (need) say((first ? 'patch is in :D but ' : 'almost!! ') + {
      worm: '<b>msblast.exe</b> is still running, end it with <b>taskmgr</b>',
      autostart: 'the worm still starts with windows: <b>msconfig</b>, untick <b>windows auto update</b>',
      firewall: 'your <b>firewall</b> is off: <b>ncpa.cpl</b>, tick the box',
    }[need]);
  }
  function die() {
    G.busy = true;
    const o = overlay('<div class="dead" role="alertdialog" aria-label="Windows could not start"><p>Windows could not start because the following file is missing or corrupt:</p><p>\\WINDOWS\\SYSTEM32\\CONFIG\\SYSTEM</p><p>The PC restarted too often with the worm still on it.</p><button class="btn">Reinstall Windows from the CD (+3:00)</button></div>');
    const b = o.querySelector('button');
    b.onclick = () => {
      o.remove(); penalty(180); $$('.pop', desk).forEach(p => p.remove());
      Object.assign(G, { worm: false, autostart: false, firewall: false, patch: 'none', dl: 0, patched: false, rpc: true, shutAt: 0, busy: false, need: '', bootAt: Date.now(), attackAt: Date.now() + RACE * 1000 });
      setDecay(0);
      say('you REINSTALLED?? a fresh xp without the patch gets it again in seconds. <b>ncpa.cpl</b>, firewall, NOW');
      D.openApp('chat');
    };
    b.focus();
  }
  function finish() {
    setDecay(0); $$('.pop', desk).forEach(p => p.remove()); desk.classList.remove('panic');
    say('yesss. see you saturday :D');
    win();
  }

  function step() {
    if (!G || G.dead || G.won || G.busy) return;
    const t = Date.now(), dt = .25;
    while (G.chatN < CHAT.length && (t - G.t0) / 1000 >= CHAT[G.chatN][0]) say(CHAT[G.chatN++][1]);
    if (t >= G.attackAt) attack(t);
    if (G.shutAt && t >= G.shutAt) { reboot(true); return; }
    // popups come faster the further the pc has decayed, and stop once it is patched
    if (!G.patched && t >= G.popAt) { G.popAt = t + Math.max(4, 15 - G.decay / 7) * 1000; popup(); }
    if (G.worm) setDecay(G.decay + 100 / FULL * dt);
    if (G.decay >= 100) { die(); return; }
    if (G.patch === 'downloading') {
      G.dl += dt / (G.worm ? DL_SLOW : DL_FAST);
      if (G.dl >= 1) { G.dl = 1; G.patch = 'downloaded'; draw('browser'); }
    }
    // error boxes get more frequent as the pc decays
    if (G.decay >= 45 && t >= G.errAt && !$('#play > .overlay')) {
      G.errAt = t + (34 - G.decay / 4) * 1000;
      dialog('explorer.exe', '<p>explorer.exe has encountered a problem and needs to close. We are sorry for the inconvenience.</p>', [{ label: 'OK' }]);
    }
    if (clean()) { finish(); return; }
    if (G.patched) nudge();
    paint(t);
  }
  // the parts that move every tick: countdown box, health, download bar
  function paint(t) {
    const sd = $('#sd');
    sd.classList.toggle('hidden', !G.shutAt);
    desk.classList.toggle('panic', !!G.shutAt && G.shutAt - t < 8000);
    if (G.shutAt) $('#sdT').textContent = '00:00:' + String(Math.max(0, Math.ceil((G.shutAt - t) / 1000))).padStart(2, '0');
    $('#health').textContent = 'PC health ' + Math.round(100 - G.decay) + '%';
    const bar = G.b.browser && G.b.browser.querySelector('[data-dl]');
    if (bar) {
      bar.style.width = Math.round(G.dl * 100) + '%';
      G.b.browser.querySelector('[data-dlt]').textContent = `${Math.round(G.dl * 100)}% · ${G.worm ? '3 KB/s. Something else is using your connection.' : '96 KB/s'}`;
    }
  }

  /* ---------- windows ---------- */
  const NO_RPC = '<div class="norpc"><b>The RPC server is unavailable.</b><p>A Windows service this needs has stopped. It only comes back when Windows restarts.</p></div>';
  const R = {
    chat(b) {
      b.innerHTML = `<div class="chat"><div class="chat-head"><b>Mila</b> <span>online · summer hols!!</span></div><div class="chat-log" aria-live="polite">${G.chat.map(m => `<p><b>Mila:</b> ${m}</p>`).join('') || '<p class="quiet">No messages yet.</p>'}</div></div>`;
      const log = b.querySelector('.chat-log'); log.scrollTop = log.scrollHeight;
    },
    invite(b) {
      b.innerHTML = `<pre class="pad">${esc(junk('PARTY AT THE LAKE!!\n\nSaturday 16 August, from 3 pm\nBring: swimming stuff, snacks, your own towel\nMusic: Mila is burning a CD\n\n(still need to print 12 of these)'))}</pre>`;
    },
    photos(b) {
      b.innerHTML = `<div class="pics">${['Lake, day 1', 'Mila fell in', 'Best ice cream'].map((c, i) => `<figure><div class="pic p${i}"></div><figcaption>${esc(junk(c))}</figcaption></figure>`).join('')}</div>`;
    },
    run(b) {
      b.innerHTML = `<form class="runbox"><p>Type the name of a program and Windows will open it for you.</p><label for="runIn">Open:</label><input id="runIn" autocomplete="off" spellcheck="false" autocapitalize="off"><button class="xbtn">OK</button><p class="runmsg" aria-live="polite">${esc(G.runMsg)}</p></form>`;
      const inp = b.querySelector('input');
      b.querySelector('form').onsubmit = e => { e.preventDefault(); runCmd(inp.value); draw('run'); };
      // a badly decayed pc loses keystrokes, so commands have to be typed with care
      inp.oninput = () => { if (Math.random() < Math.max(0, G.decay - 35) / 100) inp.value = inp.value.slice(0, -1); };
      setTimeout(() => inp.focus(), 0);
    },
    taskmgr(b) {
      const procs = [['explorer.exe', 'Windows desktop'], ['svchost.exe', 'Windows services'], ['chatpal.exe', 'ChatPal']];
      if (G.worm) procs.push(['msblast.exe', '']);
      b.innerHTML = `<table class="list"><tr><th>Image name</th><th>What it is</th><th></th></tr>${procs.map(([n, d]) => `<tr><td>${n}</td><td>${d || '<i>unknown</i>'}</td><td><button class="xbtn" data-end="${n}">End process</button></td></tr>`).join('')}</table><p class="note">Processes: ${procs.length} · Network use: ${G.worm ? '<b>97%</b>' : '2%'}</p>`;
      $$('[data-end]', b).forEach(x => x.onclick = () => endProc(x.dataset.end));
    },
    startup(b) {
      const items = [['ChatPal', 'chatpal.exe', true], ['TuneBox helper', 'tunebox.exe', true], ['windows auto update', 'msblast.exe', G.autostart]];
      b.innerHTML = `<table class="list"><tr><th>Starts with Windows</th><th>Program</th></tr>${items.map(([n, f, on], i) => `<tr><td><label><input type="checkbox" data-su="${i}" ${on ? 'checked' : ''} ${i < 2 ? 'disabled' : ''}> ${n}</label></td><td>${f}</td></tr>`).join('')}</table><p class="note">Changes apply at the next restart.</p>`;
      b.querySelector('[data-su="2"]').onchange = e => { G.autostart = e.target.checked; };
    },
    net(b) {
      if (!G.rpc) { b.innerHTML = NO_RPC; return; }
      b.innerHTML = `<div class="netbox"><p><b>Local Area Connection</b> · Connected</p><label><input type="checkbox" ${G.firewall ? 'checked' : ''}> Protect my computer by limiting access to it from the Internet<br><span>(Internet Connection Firewall)</span></label><p class="note">${G.firewall ? 'The firewall is on. Computers on the Internet can no longer reach this one. Computers inside your home network still can.' : 'The firewall is off. Any computer on the Internet can reach this one.'}</p></div>`;
      b.querySelector('input').onchange = e => {
        G.firewall = e.target.checked;
        // with the firewall on only the pc inside the house is left, and it takes longer to come round
        // the first infection comes whatever the player does in the calm seconds before it
        if (G.hit) G.attackAt = G.firewall ? Math.max(G.attackAt, G.bootAt + LAN * 1000) : Math.min(G.attackAt, Date.now() + RACE * 1000);
        draw('net');
      };
    },
    browser(b) {
      if (!G.rpc) { b.innerHTML = NO_RPC; return; }
      const body = {
        none: '<p>1 critical update is waiting for your computer.</p><p><b>Security Update MS03-026</b> (1.2 MB)<br>Closes a hole that lets other computers run programs on yours.</p><button class="xbtn" data-a="dl">Download</button>',
        downloading: '<p>Downloading Security Update MS03-026…</p><div class="dlbar"><i data-dl></i></div><p class="note" data-dlt></p>',
        downloaded: '<p>Download complete: Security Update MS03-026.</p><button class="xbtn" data-a="inst">Install</button>',
        installed: '<p>The update is installed. Restart your computer to finish.</p><button class="xbtn" data-a="boot">Restart now</button>',
      }[G.patch];
      b.innerHTML = `<div class="wu"><div class="wu-head">Windows Update</div><div class="wu-body">${G.patched ? '<p><b>Your computer is up to date.</b></p><p>Security Update MS03-026 is installed.</p>' : body}</div></div>`;
      const a = b.querySelector('[data-a]'); if (!a) return;
      a.onclick = () => {
        if (a.dataset.a === 'boot') { reboot(false); return; }
        G.patch = a.dataset.a === 'dl' ? 'downloading' : 'installed';
        draw('browser');
      };
    },
  };
  function runCmd(raw) {
    const c = raw.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!c) { G.runMsg = ''; return; }
    if (c === 'shutdown -a' || c === 'shutdown /a') {
      if (!G.shutAt) { G.runMsg = 'No shutdown is in progress.'; return; }
      G.shutAt = 0;
      G.runMsg = 'The shutdown was stopped. The service that crashed stays stopped until Windows restarts.';
      return;
    }
    if (c === 'shutdown -r' || c === 'shutdown /r') { G.runMsg = ''; reboot(false); return; }
    const app = { taskmgr: 'taskmgr', msconfig: 'startup', 'ncpa.cpl': 'net', wupdmgr: 'browser' }[c];
    if (app) { G.runMsg = ''; open(app); return; }
    G.runMsg = c.startsWith('shutdown') ? 'Usage: shutdown -a (stop a shutdown that is counting down) or shutdown -r (restart now)' : `Windows cannot find '${raw.trim()}'. Make sure you typed the name correctly.`;
  }
  function endProc(n) {
    if (n === 'msblast.exe') { G.worm = false; draw('taskmgr'); return; }
    if (n === 'chatpal.exe') { D.closeWin('chat'); return; }
    if (n === 'svchost.exe') {
      // ending the windows service host has the same effect as the worm crashing it
      crash(Date.now());
      return;
    }
    dialog('Task Manager', '<p>Windows needs this process. Ending it would close your desktop.</p>', [{ label: 'OK' }]);
  }

  /* ---------- level definition ---------- */
  const apps = {};
  const sizes = { chat: [380, 400], invite: [400, 300], photos: [470, 250], run: [400, 220], taskmgr: [470, 300], startup: [450, 260], net: [450, 260], browser: [520, 320] };
  const titles = { chat: 'ChatPal: Mila', invite: 'party invite.txt', photos: 'Holiday pics', run: 'Run', taskmgr: 'Task Manager', startup: 'Startup programs', net: 'Network connection', browser: 'Windows Update' };
  Object.keys(R).forEach(id => {
    apps[id] = { title: titles[id], w: sizes[id][0], h: sizes[id][1], mount(b) { G.b[id] = b; R[id](b); }, unmount() { delete G.b[id]; } };
  });

  window.KS.engine.run({
    id: 4,
    objective: 'Get your PC clean and patched before it stops working',
    mode: D.mode({ label: 'start', clock: { start: [14, 12], speed: 6, date: '12/08/2003' }, icons: ICONS, apps }),
    hints: [
      'Everything is opened from <span class="mono">start</span>: type a command and press Enter. <span class="mono">shutdown -a</span> stops the countdown, but Windows stays half broken until a real restart: <span class="mono">shutdown -r</span>.',
      `The crashes are caused by other infected PCs. Right after a restart you have about ${RACE} seconds before the next hit: use them for <span class="mono">ncpa.cpl</span> and the firewall box. The firewall only slows the hits down to one every ${LAN} seconds, because one infected PC is inside your home network.`,
      'The order that works: <span class="mono">shutdown -r</span>, at once <span class="mono">ncpa.cpl</span> and tick the firewall. After the next hit: <span class="mono">taskmgr</span> and end msblast.exe, <span class="mono">msconfig</span> and untick windows auto update, <span class="mono">shutdown -r</span>. As soon as it is back up: <span class="mono">wupdmgr</span>, download, install, restart. Close popups with their small x.',
    ],
    newState,
    setup(stage) {
      desk = $('#desktop', stage);
      desk.insertAdjacentHTML('beforeend', '<div class="night" aria-hidden="true"></div><div id="sd" class="sd hidden" role="alert"><div class="sd-t">System Shutdown</div><div class="sd-b"><p>This system is shutting down. Please save all work in progress and log off. Any unsaved changes will be lost. This shutdown was initiated by NT AUTHORITY\\SYSTEM</p><p>Time before shutdown: <b id="sdT">00:00:45</b></p><p>Message:<br>Windows must now restart because the Remote Procedure Call (RPC) service terminated unexpectedly</p></div></div>');
      $('#clock').insertAdjacentHTML('beforebegin', '<span id="health"></span>');
      // icons go through open() so a decayed pc reacts late, and start opens the run box
      $$('#icons [data-app]').forEach(x => { x.onclick = () => open(x.dataset.app); });
      const start = $('.taskbar .start');
      start.setAttribute('role', 'button'); start.tabIndex = 0;
      start.onclick = () => open('run');
      start.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open('run'); } };
    },
    onStart(state) {
      // the pc was hit just before the level starts: the service is down and the countdown is running
      G = state; G.t0 = G.bootAt = Date.now(); G.attackAt = G.t0 + FIRST * 1000; G.popAt = G.t0 + 9000;
      setDecay(0); desk.dataset.tier = 0;
      $$('#icons .icon span').forEach((s, i) => { s.textContent = ICONS[i][1]; });
      D.openApp('chat');
      loop = setInterval(step, 250);
    },
    onStop() { clearInterval(loop); $('#sd').classList.add('hidden'); $$('.pop', desk).forEach(p => p.remove()); desk.classList.remove('panic'); },
    onTick() {
      // a badly decayed pc can't even keep the time
      if (G.decay >= 60) $('#clock').innerHTML = `${rand(90) + 10}:${rand(90) + 10}<br>??/??/2003`;
    },
    win: {
      label: g => `Patched and clean · ${g.reboots} restart${g.reboots === 1 ? '' : 's'}`,
      html: '<h2>The countdown is gone for good</h2><p>The worm is off your PC, the hole it came through is closed, and the firewall keeps the other infected PCs out. None of it was new: the patch had been waiting for 26 days.</p>',
    },
    debrief: {
      title: g => g.peak >= 100 ? 'You saved your PC, after reinstalling it' : `You saved your PC with ${Math.round(100 - g.peak)}% health to spare`,
      stats: g => [['Your time', fmt(g.endEl)], ['Hints used', g.hints], ['Restarts', g.reboots], ['Worst decay', Math.round(g.peak) + '%']],
      quiz: [
        { q: 'How did Blaster get onto a PC?', o: ['Through an email attachment', 'By itself over the network, without any click', 'Through a pirated game', 'From an infected USB stick'], a: 1, why: 'Blaster was a worm: it looked for PCs with a hole in a Windows service and broke in by itself. Being online and unpatched was enough.' },
        { q: 'Why did the shutdown countdown keep coming back?', o: ['Windows was trying to install updates', 'The worm wanted to annoy the user', 'Other infected PCs kept attacking and crashing the same Windows service', 'The PC was overheating'], a: 2, why: 'Every break-in attempt could crash the RPC service, and Windows restarts when that service dies. The firewall kept those attempts out.' },
        { q: 'You removed the worm but skipped the patch and the firewall. What happens?', o: ['Nothing, the PC is clean', 'The PC is infected again within minutes', 'Windows installs the patch by itself', 'The worm moves to another PC'], a: 1, why: 'The hole is still open and thousands of infected PCs are still scanning for it. Removing the worm treats the symptom.' },
        { q: 'What would have kept most home PCs safe from Blaster?', o: ['A faster internet connection', 'Antivirus alone', 'The patch from July, or a firewall that was switched on', 'Turning the PC off at night'], a: 2, why: 'The patch closed the hole 26 days before the worm, and a firewall made the hole unreachable. Windows XP Service Pack 2 switched the firewall on by default a year later.' },
      ],
    },
  });
})();
