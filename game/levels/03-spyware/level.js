/* level 03: operation triangulation (spyware), content and puzzle logic only
 * the frame (hud, hints, messages, win, debrief) comes from shared/engine.js
 * the desktop (icons, windows, taskbar, in-game clock) from shared/modes/desktop.js
 *
 * win path: in the SIEM spot the phones whose traffic to unfamiliar domains starts right after
 * an iMessage push and a 242 KB iCloud download -> back them up in the MDM -> in the Backup
 * inspector mark a phone infected when the old "BackupAgent" process used network data
 * (BackupAgent2 is normal) -> check unfamiliar domains in the Terminal (whois, dig): the
 * attacker's are months old, owner hidden, on cheap servers -> sinkhole (or block) them on the
 * corporate DNS -> the sinkhole log reveals Sergei Volkov's phone, which joins the Wi-Fi after
 * a business trip -> erase & update all four phones -> reset the four owners' passwords
 * (the spyware stole the keychain) -> incident report: what was taken, and the way in
 * (an iMessage attachment that ran without a tap)
 * traps: erasing an infected phone before it has a backup (+2:00, rewound), restarting an
 * infected phone (reinfected, +1:00), blocking a domain people need, a wrong verdict, sending
 * the report with a wrong answer, a missed phone or passwords not reset (+1:00 each)
 */
(function () {
  'use strict';
  const { $$, esc, fmt } = window.KS;
  const { toast, dialog, later, win, penalty } = window.KS.game;
  const { openApp, gameClock } = window.KS.desktop;

  // this attempt's state, set in onStart
  let G = null;
  let loop = null;

  /* ---------- the simulated office ---------- */
  // newest iOS on the in-game day. The attack chain only worked up to iOS 16.2
  const LATEST = '16.3';
  // the attackers' control servers (made up, .example is reserved for examples)
  const C2 = ['adstatbazaar.example', 'backupburrow.example', 'snowpeak-analytics.example'];
  const SINKHOLE = '10.20.0.53';
  const BACKUP_SECS = 4;
  // Sergei Volkov's phone joins the office Wi-Fi this long after the level starts (about 11:21 in game)
  const ARRIVE_MS = 150000;

  // inf: infected, c2: which control domains it talks to, hit: when the iMessage arrived
  // away: not on the office Wi-Fi when the level starts. out: MB sent today
  const DEVICES = [
    { id: 'd01', model: 'iPhone 13', owner: 'Anna Belova', team: 'Legal', ios: '16.3', out: 4.1, apps: ['weatherly'] },
    { id: 'd02', model: 'iPhone 12 Pro', owner: 'Dmitri Orlov', team: 'Research', ios: '15.7', out: 31.4, inf: true, c2: [0, 1], hit: '10:41' },
    { id: 'd03', model: 'iPhone SE', owner: 'Pavel Kuznetsov', team: 'IT', ios: '16.3', out: 2.3, apps: ['weatherly'] },
    { id: 'd04', model: 'iPhone 11', owner: 'Irina Morozova', team: 'Finance', ios: '15.7', out: 44.8, inf: true, c2: [1, 2], hit: '09:58' },
    { id: 'd05', model: 'iPhone 14', owner: 'Mark Lebedev', team: 'Marketing', ios: '16.3', out: 7.9, apps: ['weatherly', 'newsdaily'] },
    { id: 'd06', model: 'iPhone XR', owner: 'Olga Fedorova', team: 'HR', ios: '16.2', out: 1.7, apps: ['weatherly'] },
    { id: 'd07', model: 'iPhone 13 mini', owner: 'Sergei Volkov', team: 'Management', ios: '15.4.1', out: 0, inf: true, c2: [2, 0], hit: '22:14', away: true },
    { id: 'd08', model: 'iPad Pro', owner: 'Meeting room 4', team: 'Facilities', ios: '16.3', out: 0.6, apps: [], shared: true },
    { id: 'd09', model: 'iPhone 12', owner: 'Yulia Nikitina', team: 'Sales', ios: '16.1.2', out: 6.2, apps: ['weatherly', 'newsdaily'] },
    { id: 'd10', model: 'iPhone 14 Pro', owner: 'Andrei Smirnov', team: 'Management', ios: '15.7', out: 52.6, inf: true, c2: [0, 2], hit: '08:47', meeting: true },
    { id: 'd11', model: 'iPhone 11 Pro', owner: 'Elena Popova', team: 'Research', ios: '16.3', out: 5.0, apps: ['weatherly'] },
  ];
  const INFECTED = DEVICES.filter(d => d.inf);
  const dev = id => DEVICES.find(d => d.id === id);
  const host = d => d.shared ? 'room4-ipad' : d.owner.split(' ')[1].toLowerCase() + '-iphone';

  // every domain the phones use, for the corporate DNS. kind: c2 (the attacker's), apple / legit (people need these)
  // the three obscure-but-legit ones are there so "I don't know this name" isn't enough to block it
  const DOMAINS = [
    { d: C2[0], kind: 'c2' },
    { d: 'api.weatherly.example', kind: 'legit', app: 'weatherly', what: 'the Weatherly weather app' },
    { d: C2[1], kind: 'c2' },
    { d: 'cdn.newsdaily.example', kind: 'legit', app: 'newsdaily', what: 'the Newsdaily news app' },
    { d: 'content.icloud.com', kind: 'apple', what: 'iCloud downloads and iMessage attachments' },
    { d: '*.ess.apple.com', kind: 'apple', what: 'Apple\'s push service for iMessage and FaceTime' },
    { d: 'gateway.icloud.com', kind: 'apple', what: 'iCloud sync' },
    { d: 'mesu.apple.com', kind: 'apple', what: 'iOS software updates' },
    { d: 'outlook.office365.com', kind: 'legit', all: true, what: 'company email' },
    { d: 'push.corpchat.example', kind: 'legit', all: true, what: 'the company chat app' },
    { d: C2[2], kind: 'c2' },
    { d: 'www.google.com', kind: 'legit', all: true, what: 'search' },
  ];

  /* ---------- what the Terminal knows (all simplified) ---------- */
  const WHOIS = {
    'adstatbazaar.example': ['Registrar: Namebarn Registrar Ltd', 'Creation Date: 2022-08-19', 'Registrant Organization: REDACTED FOR PRIVACY', 'Registrant Country: REDACTED FOR PRIVACY', 'Name Server: ns1.parkdns.example'],
    'backupburrow.example': ['Registrar: Namebarn Registrar Ltd', 'Creation Date: 2022-11-02', 'Registrant Organization: REDACTED FOR PRIVACY', 'Registrant Country: REDACTED FOR PRIVACY', 'Name Server: ns1.parkdns.example'],
    'snowpeak-analytics.example': ['Registrar: Quickreg Domains', 'Creation Date: 2022-06-27', 'Registrant Organization: REDACTED FOR PRIVACY', 'Registrant Country: REDACTED FOR PRIVACY', 'Name Server: ns2.parkdns.example'],
    'weatherly.example': ['Registrar: Brandguard Registrar Inc.', 'Creation Date: 2014-05-02', 'Registrant Organization: Weatherly Apps Inc.', 'Registrant Country: CA', 'Name Server: ns1.weatherly.example'],
    'newsdaily.example': ['Registrar: Northgate Domains', 'Creation Date: 2009-10-21', 'Registrant Organization: Newsdaily Media Group', 'Registrant Country: GB', 'Name Server: ns1.newsdaily.example'],
    'corpchat.example': ['Registrar: Brandguard Registrar Inc.', 'Creation Date: 2012-03-14', 'Registrant Organization: CorpChat Software GmbH', 'Registrant Country: DE', 'Name Server: ns1.corpchat.example'],
    'apple.com': ['Registrant Organization: Apple Inc.', 'Creation Date: 1987-02-19', 'Registrant Country: US'],
    'icloud.com': ['Registrant Organization: Apple Inc.', 'Registrant Country: US'],
    'google.com': ['Registrant Organization: Google LLC', 'Creation Date: 1997-09-15', 'Registrant Country: US'],
    'office365.com': ['Registrant Organization: Microsoft Corporation', 'Registrant Country: US'],
  };
  const A = {
    'adstatbazaar.example': '203.0.113.17', 'backupburrow.example': '198.51.100.44', 'snowpeak-analytics.example': '203.0.113.90',
    'api.weatherly.example': '192.0.2.80', 'cdn.newsdaily.example': '192.0.2.140', 'push.corpchat.example': '192.0.2.10',
    'content.icloud.com': '17.248.145.71', 'gateway.icloud.com': '17.248.161.20', 'mesu.apple.com': '17.253.37.208', 'ess.apple.com': '17.57.146.52',
    'outlook.office365.com': '52.97.183.130', 'www.google.com': '142.250.185.68',
  };
  const IPWHOIS = {
    '203.0.113.17': ['OrgName: Nebula VPS', 'Comment: virtual servers, paid by the hour, no ID needed', 'Country: NL'],
    '198.51.100.44': ['OrgName: Nebula VPS', 'Comment: virtual servers, paid by the hour, no ID needed', 'Country: US'],
    '203.0.113.90': ['OrgName: Hostbunker Ltd', 'Comment: budget virtual servers', 'Country: DE'],
    '192.0.2.80': ['OrgName: Weatherly Apps Inc.', 'Country: CA'],
    '192.0.2.140': ['OrgName: Newsdaily Media Group', 'Country: GB'],
    '192.0.2.10': ['OrgName: CorpChat Software GmbH', 'Country: DE'],
    '52.97.183.130': ['OrgName: Microsoft Corporation', 'Country: US'],
    '142.250.185.68': ['OrgName: Google LLC', 'Country: US'],
  };

  const pad = n => String(n).padStart(2, '0');
  // "10:41" plus some minutes, optionally with seconds
  const tm = (hhmm, add, sec) => {
    const [h, m] = hhmm.split(':').map(Number), t = h * 60 + m + (add || 0);
    return pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60) + (sec != null ? ':' + pad(sec) : '');
  };
  const mb = n => (n >= 100 ? Math.round(n) : n.toFixed(1)) + ' MB';
  const num = n => Math.round(n).toLocaleString('en-GB');
  const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
  const names = list => list.length ? list.join(', ') : 'none yet';
  const last = d => d.owner.split(' ')[1];

  function newState() {
    const devs = {};
    DEVICES.forEach(d => { devs[d.id] = { here: !d.away, ios: d.ios, out: d.out, bk: 'none', pct: 0, ran: false, verdict: null, wiped: false, down: false, events: [], reset: false }; });
    return {
      dev: devs, dns: {}, hits: {}, sort: 'name', siemSel: null, bkSel: null, bkFilter: '', bkQueue: [], bkCur: null,
      term: ['SOC workstation. Type "help" for commands.'],
      entry: '', damage: {}, wrong: 0, reinfections: 0, sent: false, ticks: 0,
      told: {}, mailSel: 'm1', mailRead: {}, extraMail: false,
      mailBody: null, siemBody: null, mdmBody: null, bkBody: null, dnsBody: null, accBody: null, repBody: null,
    };
  }
  const S = id => G.dev[id];
  const handled = x => !!G.dns[x];
  // an infected phone keeps reporting while it is on the Wi-Fi, not erased, not freshly restarted,
  // and at least one of its domains still works
  const online = d => d.inf && S(d.id).here && !S(d.id).wiped && !S(d.id).down;
  const active = d => online(d) && d.c2.some(i => !handled(C2[i]));
  // MB per minute that infected phones are sending to the attackers at this moment
  const rate = () => { const n = INFECTED.filter(active).length; return n ? n * 16 + Math.floor(Math.random() * 4) : 0; };
  const present = () => DEVICES.filter(d => S(d.id).here);

  function onStart(state) {
    G = state;
    later(1200, () => toast('Mail', 'New message from the SOC duty engineer: "SIEM alert: iPhones on the mobile Wi-Fi"', '', () => openApp('mail')));
    // the owner of a hot phone suggests the obvious fix, which is the wrong one
    later(50000, () => { const s = S('d02'); if (!s.wiped && !s.events.length) toast('Dmitri Orlov', 'My phone is warm and the battery drains fast today. Shall I just restart it? Or can you do that from the MDM?'); });
    later(ARRIVE_MS, arrive);
    loop = setInterval(step, 200);
  }
  function onStop() { clearInterval(loop); }
  function onTick() {
    G.ticks++;
    INFECTED.forEach(d => {
      if (active(d)) S(d.id).out += 0.18 + Math.random() * 0.2;
      // phones keep calling sinkholed domains every few seconds, and every call is logged
      if (online(d) && G.ticks % 3 === 0) d.c2.forEach(i => { const x = C2[i]; if (G.dns[x] === 'sink') { const k = d.id + '|' + x; G.hits[k] = { n: (G.hits[k] ? G.hits[k].n : 0) + 1, at: gameClock() }; } });
    });
    $$('[data-out]').forEach(e => { e.textContent = mb(S(e.dataset.out).out); });
    $$('[data-rate]').forEach(e => { const r = rate(); e.textContent = r + ' MB/min'; e.className = 'v ' + (r ? 'red' : 'green'); });
    if (G.ticks % 3 === 0) renderSinkLog();
  }
  // Sergei Volkov is back from his trip, and his phone was infected while he was away
  function arrive() {
    const d = dev('d07'), s = S(d.id);
    if (s.here) return;
    s.here = true; G.arrivedAt = gameClock();
    event(d.id, '(phone)', 'Joined the mobile Wi-Fi', '', '');
    renderSiem(); renderMdm(); renderDns();
    if (d.c2.some(i => G.dns[C2[i]] === 'sink')) {
      later(3000, () => toast('Sinkhole', `New hit from <span class="mono">${host(d)}</span>. That phone hasn't been on the Wi-Fi all morning.`, 'bad', () => openApp('firewall'), 12000));
    }
  }
  // backups run one at a time, like phones on a single cable
  function step() {
    if (!G || G.dead) return;
    const t = Date.now();
    if (!G.bkCur && G.bkQueue.length) { G.bkCur = { id: G.bkQueue.shift(), t0: t }; S(G.bkCur.id).bk = 'busy'; renderMdm(); renderBk(); }
    if (!G.bkCur) return;
    const s = S(G.bkCur.id);
    s.pct = Math.min(100, Math.round((t - G.bkCur.t0) / (BACKUP_SECS * 10)));
    $$(`[data-pct="${G.bkCur.id}"]`).forEach(e => { e.textContent = `backing up ${s.pct}%`; });
    if (s.pct >= 100) {
      const d = dev(G.bkCur.id);
      s.bk = 'ready'; G.bkCur = null;
      renderMdm(); renderBk();
      if (!G.told.backup) { G.told.backup = true; toast('MDM', `Backup of ${esc(d.owner)}'s ${esc(d.model)} is ready. Open it in the Backup inspector.`, 'good', () => { G.bkSel = d.id; openApp('backup'); renderBk(); }); }
    }
  }

  /* ---------- Mail ---------- */
  const MAILS = [
    { id: 'm1', from: 'SOC duty engineer', subj: 'SIEM alert: iPhones on the mobile Wi-Fi', time: '10:58', body: `<p>Hi,</p><p>The SIEM flagged a few phones on the mobile Wi-Fi this morning. They keep sending data to domains I don't recognise. Megabytes at a time, every few minutes.</p><p>I asked the owners. Nobody installed anything new, nobody clicked anything strange, and the phones work fine.</p><p>Everything is in the <b>SIEM</b>. Can you take it from here?</p>` },
    { id: 'm2', from: 'Head of research', subj: 'Re: SIEM alert', time: '11:02', body: `<p>Treat this as serious until we know better. Some of those phones belong to management.</p><p>We can't look inside a modern iPhone: no antivirus, no root access. What we <i>can</i> do is have the <b>MDM</b> make a backup and read the timeline it leaves behind: which programs used the network, and which files changed when.</p><p>Three rules:</p><p>1. No phone gets erased before we have its backup. That backup is our only evidence.</p><p>2. Look a domain up in the <b>Terminal</b> before you block it. "I don't recognise it" is not evidence. Half the apps on our phones talk to domains nobody here has heard of.</p><p>3. When we know what this is, Apple has to hear how it got in, so they can close the hole for every iPhone. Use the <b>Incident report</b>.</p>` },
    { id: 'm3', from: 'IT: corporate DNS', subj: 'Reminder: block or sinkhole', time: '09:15', body: `<p>A reminder for everyone with access to the <b>Corporate DNS</b>. Anything you change applies to every office network at once, the mobile Wi-Fi included.</p><p><b>Block:</b> the domain stops resolving. Quick, but the device just gets an error and nothing is logged.</p><p><b>Sinkhole:</b> the domain resolves to our own server (${SINKHOLE}) instead. The device's connection still fails, but every attempt is logged with the device name.</p><p>And please don't touch Apple's domains. iMessage, iCloud and iOS updates all run through them, for everyone in the building.</p>` },
    { id: 'm4', from: 'Office of Sergei Volkov', subj: 'Sergei back today', time: '08:31', body: `<p>Good morning,</p><p>Just so you know, Sergei is back from his business trip today and should be in the office at about 11:20.</p><p>He asked whether IT could have a look at his phone at some point. He says the battery has been draining fast since about halfway through the trip.</p><p>Kind regards,<br>Katya</p>` },
  ];
  // arrives after the first phone is confirmed infected: what the spyware was doing
  const DANGER_MAIL = { id: 'm5', from: 'Head of research', subj: 'What it was taking', time: '', body: `<p>I put the SIEM next to people's calendars, and I don't like it.</p><p>Andrei Smirnov's phone sent <b>28 MB</b> to one of those domains between 09:00 and 10:00. That was the management meeting. His phone lay face down on the table the whole hour, screen off. 28 MB is about an hour of compressed speech.</p><p>So this isn't adware. Assume it is full spyware that took everything the phone could reach: the microphone, the <b>keychain</b> with every saved password (VPN, email, the lot), location history, messages and app data.</p><p>Erasing a phone removes the spyware. It does not undo what the attackers already have. Keep that in mind before you call this closed, and put the damage in the report.</p>` };
  const mails = () => G.extraMail ? [Object.assign({}, DANGER_MAIL, { time: G.extraMail }), ...MAILS] : MAILS;
  function renderMail() {
    const b = G.mailBody; if (!b) return;
    const list = mails(), sel = list.find(m => m.id === G.mailSel) || list[0]; G.mailRead[sel.id] = true;
    b.innerHTML = `<div class="mail"><nav class="mail-list" aria-label="Inbox">${list.map(m => `<button class="mail-item ${m.id === sel.id ? 'sel' : ''} ${G.mailRead[m.id] ? '' : 'unread'}" data-m="${m.id}">${esc(m.from)}<small>${esc(m.subj)}</small><small>${m.time}</small></button>`).join('')}</nav><article class="mail-view"><h4>${esc(sel.subj)}</h4><div class="mail-meta">From: ${esc(sel.from)} - Today ${sel.time}</div>${sel.body}</article></div>`;
    $$('[data-m]', b).forEach(x => x.onclick = () => { G.mailSel = x.dataset.m; renderMail(); });
  }

  /* ---------- SIEM: traffic on the mobile Wi-Fi ---------- */
  const tag = (cls, text) => `<span class="tag ${cls}">${text}</span>`;
  const dnsTag = x => G.dns[x] === 'sink' ? tag('blk', 'sinkholed') : G.dns[x] === 'block' ? tag('blk', 'blocked') : '';
  const APPROWS = {
    weatherly: ['09:12', 'api.weatherly.example', 'HTTPS', '0.6 MB', '0.1 MB'],
    newsdaily: ['09:44', 'cdn.newsdaily.example', 'HTTPS', '3.9 MB', '0.2 MB'],
  };
  function connRows(d) {
    const s = S(d.id), rows = [];
    if (d.away) {
      if (!d.inf || s.wiped) return s.events.slice();
      rows.push(...s.events);
      const [a, b] = d.c2.map(i => C2[i]);
      // a block means the phone never gets an address, so the SIEM sees no connection at all
      if (!s.wiped && !d.c2.every(i => G.dns[C2[i]] === 'block')) rows.push([`${G.arrivedAt} – now`, `${a}<br>${b}`, 'HTTPS, every few minutes', '…', `<span data-out="${d.id}">${mb(s.out)}</span>`, liveTag(d)]);
      return rows;
    }
    rows.push(['07:52', 'gateway.icloud.com', 'HTTPS', '1.2 MB', '0.3 MB', '']);
    rows.push(['08:20', 'outlook.office365.com', 'HTTPS', '3.4 MB', '0.2 MB', '']);
    rows.push(['08:21', 'push.corpchat.example', 'HTTPS', '0.4 MB', '0.1 MB', '']);
    (d.apps || []).forEach(k => rows.push(APPROWS[k].concat([dnsTag(APPROWS[k][1])])));
    if (d.inf) {
      const [a, b] = d.c2.map(i => C2[i]);
      rows.push([tm(d.hit), '*.ess.apple.com', 'Apple push (iMessage)', '4 KB', '1 KB', '']);
      rows.push([tm(d.hit), 'content.icloud.com', 'File download (iMessage attachment)', '242 KB', '2 KB', '']);
      rows.push([tm(d.hit, 1), a, 'HTTPS', '61 KB', '1.8 MB', dnsTag(a)]);
      rows.push([tm(d.hit, 2), b, 'HTTPS', '18 KB', '0.9 MB', dnsTag(b)]);
      if (d.meeting) rows.push(['09:02 – 09:58', a, 'HTTPS, steady upload', '…', '28.4 MB', dnsTag(a)]);
      rows.push([tm(d.hit, 24), 'mesu.apple.com', 'iOS update download', '3.1 MB', '0 KB', tag('bad', 'aborted')]);
      rows.push([`${tm(d.hit, 3)} – now`, `${a}<br>${b}`, 'HTTPS, every few minutes', '…', `<span data-out="${d.id}">${mb(s.out)}</span>`, liveTag(d)]);
    } else {
      rows.push(['09:40', 'www.google.com', 'HTTPS', '0.8 MB', '0.1 MB', '']);
    }
    return rows.concat(s.events).sort((x, y) => x[0] < y[0] ? -1 : 1);
  }
  function liveTag(d) {
    const s = S(d.id), doms = d.c2.map(i => C2[i]);
    if (s.wiped) return tag('blk', 'stopped');
    if (doms.every(handled)) return tag('blk', 'cut off');
    if (doms.some(handled)) return tag('new', 'partly cut off');
    return tag('bad', 'ongoing');
  }
  function renderSiem() {
    const b = G.siemBody; if (!b) return;
    const list = present();
    if (G.sort === 'out') list.sort((x, y) => S(y.id).out - S(x.id).out);
    const sel = G.siemSel && dev(G.siemSel);
    const detail = sel
      ? `<h4>${esc(sel.owner)} - ${esc(sel.model)}</h4><div class="siem-meta">${esc(sel.team)} - <span class="mono">${host(sel)}</span> - iOS ${S(sel.id).ios} - connections today, oldest first</div>
         <table class="tbl"><thead><tr><th>Time</th><th>Domain</th><th>What</th><th>In</th><th>Out</th><th></th></tr></thead><tbody>${connRows(sel).map(r => `<tr><td class="mono">${r[0]}</td><td class="mono">${r[1]}</td><td>${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td><td>${r[5]}</td></tr>`).join('')}</tbody></table>`
      : '<p class="c-dim">Select a phone to see its connections.</p>';
    b.innerHTML = `<div class="siem">
      <div class="tiles"><div class="tile"><small>Phones on mobile Wi-Fi</small><div class="v">${list.length}</div></div><div class="tile"><small>Suspicious traffic right now</small><div class="v ${rate() ? 'red' : 'green'}" data-rate>${rate()} MB/min</div></div></div>
      <div class="siem-main"><div class="siem-list"><div class="siem-sort">Sort: <button class="mini ${G.sort === 'name' ? 'on' : ''}" data-sort="name">owner</button><button class="mini ${G.sort === 'out' ? 'on' : ''}" data-sort="out">data out</button></div>
        ${list.map(d => `<button class="siem-row ${G.siemSel === d.id ? 'sel' : ''}" data-d="${d.id}"><span><b>${esc(d.owner)}</b><small>${esc(d.model)}</small></span><span class="num" data-out="${d.id}">${mb(S(d.id).out)}</span></button>`).join('')}
      </div><div class="siem-detail" aria-live="polite">${detail}</div></div></div>`;
    $$('[data-d]', b).forEach(x => x.onclick = () => { G.siemSel = x.dataset.d; renderSiem(); });
    $$('[data-sort]', b).forEach(x => x.onclick = () => { G.sort = x.dataset.sort; renderSiem(); });
  }
  // events appear in the SIEM log of a phone: restarts, reinfections, wipes
  const event = (id, domain, what, out, t) => { S(id).events.push([gameClock(), domain, what, '', out || '', t || '']); };

  /* ---------- MDM: the company's phones ---------- */
  function phoneState(d) {
    const s = S(d.id);
    if (!s.here) return '<span class="c-dim">not on Wi-Fi<br>last seen 9 days ago</span>';
    if (s.wiped) return `<span class="c-ok">erased - iOS ${LATEST}</span>`;
    if (s.restarting) return '<span class="c-warn">restarting…</span>';
    return 'online';
  }
  function bkState(d) {
    const s = S(d.id);
    if (s.bk === 'busy') return `<span class="c-warn" data-pct="${d.id}">backing up ${s.pct}%</span>`;
    if (s.bk === 'queued') return '<span class="c-dim">queued</span>';
    if (s.bk === 'ready') return s.verdict ? `<span class="${s.verdict === 'infected' ? 'c-bad' : 'c-ok'}">ready - ${s.verdict}</span>` : '<span class="c-ok">ready</span>';
    return '<span class="c-dim">none</span>';
  }
  function renderMdm() {
    const b = G.mdmBody; if (!b) return;
    b.innerHTML = `<div class="mdm"><p class="c-dim">Company phones registered at the headquarters. The MDM can only reach phones on the office Wi-Fi. Newest iOS today: ${LATEST}.</p>
      <table class="tbl"><thead><tr><th>Owner</th><th>Device</th><th>iOS</th><th>Phone</th><th>Backup</th><th>Actions</th></tr></thead><tbody>
      ${DEVICES.map(d => { const s = S(d.id); const off = s.restarting || !s.here; return `<tr><td><b>${esc(d.owner)}</b><br><small class="c-dim">${esc(d.team)}</small></td><td>${esc(d.model)}</td><td class="mono ${older(s.ios, LATEST) ? 'c-warn' : ''}">${s.ios}</td><td>${phoneState(d)}</td><td>${bkState(d)}</td>
        <td class="acts"><button class="mini" data-a="backup" data-id="${d.id}" ${s.bk === 'none' && !off ? '' : 'disabled'}>Back up</button><button class="mini" data-a="update" data-id="${d.id}" ${off ? 'disabled' : ''}>Update iOS</button><button class="mini" data-a="restart" data-id="${d.id}" ${off || s.wiped ? 'disabled' : ''}>Restart</button><button class="mini warn" data-a="erase" data-id="${d.id}" ${off || s.wiped || s.bk === 'busy' || s.bk === 'queued' ? 'disabled' : ''}>Erase &amp; update</button></td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-a]', b).forEach(x => x.onclick = () => mdmAct(x.dataset.a, dev(x.dataset.id)));
  }
  function mdmAct(a, d) {
    const s = S(d.id);
    if (a === 'backup') { if (s.bk !== 'none') return; s.bk = 'queued'; G.bkQueue.push(d.id); renderMdm(); renderBk(); return; }
    if (a === 'update') return updatePhone(d);
    if (a === 'restart') return restartPhone(d);
    if (a === 'erase') dialog(`Erase ${d.owner}'s ${d.model}?`, `<p>This deletes everything on the phone, sets it up from scratch and installs iOS ${LATEST}.</p>`, [{ label: 'Erase & update', cls: 'danger', fn: () => erasePhone(d) }, { label: 'Cancel', cls: 'ghost' }]);
  }
  function updatePhone(d) {
    const s = S(d.id);
    if (d.inf && !s.wiped) {
      dialog('Software Update Failed', `<p><b>${esc(d.owner)}'s ${esc(d.model)}</b> reports:</p><p>"An error occurred downloading iOS ${LATEST}."</p><p class="note">The phone stays on iOS ${s.ios}.</p>`, [{ label: 'OK' }]);
      if (!G.told.update) {
        G.told.update = true;
        later(1500, () => toast('Head of research', 'An update that fails on exactly these phones? Spyware likes to block updates, because an update could close the hole it came in through. That\'s a clue, not a fix.'));
      }
      return;
    }
    if (older(s.ios, LATEST)) { s.ios = LATEST; toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} updated to iOS ${LATEST}.`, 'good'); renderMdm(); renderSiem(); return; }
    toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} is already on iOS ${LATEST}.`);
  }
  function restartPhone(d) {
    const s = S(d.id);
    s.restarting = true; renderMdm();
    later(3500, () => {
      s.restarting = false;
      if (!d.inf || s.wiped) { renderMdm(); toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} restarted. Nothing changed.`); return; }
      // the implant lives in memory only: gone after a restart, until the next invisible iMessage
      s.down = true; event(d.id, '(phone)', 'Phone restarted', '', tag('blk', 'quiet'));
      renderMdm(); renderSiem();
      toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} is back online. Its suspicious traffic has stopped.`, 'good');
      later(9000, () => {
        if (s.wiped) return;
        s.down = false; G.wrong++; G.reinfections++; penalty(60);
        const [a, b] = d.c2.map(i => C2[i]);
        event(d.id, '*.ess.apple.com', 'Apple push (iMessage)', '1 KB');
        event(d.id, 'content.icloud.com', 'File download (iMessage attachment)', '2 KB', tag('bad', '242 KB in'));
        event(d.id, `${a}<br>${b}`, 'HTTPS, every few minutes', '2.4 MB', tag('bad', 'again'));
        renderSiem();
        toast('SIEM', `${esc(d.owner)}'s phone again: a push from Apple's iMessage service, a 242 KB attachment from iCloud, then the same domains as before. Nobody touched the phone. A restart cleared the spyware from memory, and the attackers simply sent it again. One minute lost.`, 'bad', () => { G.siemSel = d.id; openApp('siem'); renderSiem(); }, 14000);
      });
    });
  }
  function erasePhone(d) {
    const s = S(d.id);
    if (s.bk !== 'ready' && d.inf) {
      G.wrong++;
      dialog('The evidence is gone', `<p><b>${esc(d.owner)}'s phone is clean, and so is the evidence.</b> Whatever the spyware left in the phone's logs is deleted with everything else.</p><p>Without that timeline you can't prove the phone was infected, you can't tell when it started or what it could have taken, and Apple gets nothing to work with.</p><p class="note">Simulation: the phone has been put back as it was. Make a backup first next time.</p>`, [{
        label: 'Rewind (+2:00)', cls: 'danger',
        fn: () => { penalty(120); toast('MDM', 'Rewound. Two minutes lost. Back up a phone before you erase it.', 'bad'); },
      }]);
      return;
    }
    s.wiped = true; s.down = false; s.ios = LATEST;
    event(d.id, '(phone)', `Erased and updated to iOS ${LATEST}`, '', tag('blk', 'clean'));
    renderMdm(); renderSiem(); renderRep();
    if (d.inf) {
      toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} is erased and runs iOS ${LATEST}. The spyware is gone, and this attack doesn't work on ${LATEST}.`, 'good');
    } else {
      G.wrong++;
      toast(d.owner, `My phone was just wiped? I'll spend the afternoon setting it up again. Was there anything wrong with it?`, 'bad');
    }
  }

  /* ---------- Backup inspector: the timeline check ---------- */
  function timeline(d) {
    const s = S(d.id), L = [];
    const use = (t, proc, i, o) => [t, 'Datausage', proc, `WIFI IN: ${num(i)}  OUT: ${num(o)}`];
    const file = (t, path) => [t, 'File modified', path, ''];
    const sortT = rows => rows.sort((x, y) => x[0] < y[0] ? -1 : 1);
    const infected = (h, folder) => [
      use(tm(h, 0, 3), 'IMTransferAgent/com.apple.datausage.messages', 248112, 0),
      file(tm(h, 0, 4), `Library/SMS/Attachments/${folder}  (folder, now empty)`),
      file(tm(h, 0, 6), 'Library/Preferences/com.apple.ImageIO.plist'),
      use(tm(h, 0, 9), 'com.apple.WebKit.WebContent', 81442, 12880),
      use(tm(h, 0, 15), 'BackupAgent', 1210004, 2904118),
      file(tm(h, 0, 16), 'Library/Preferences/com.apple.locationd.StatusBarIconManager.plist'),
      file(tm(h, 22, 41), 'Library/Preferences/com.apple.softwareupdateservicesd.plist'),
    ];
    if (d.away) {
      // infected nine days ago in a hotel; the backup shows that day and today
      L.push({ sep: '9 days ago (on the business trip)' });
      L.push(...sortT([use('21:50:10', 'com.apple.mobilemail', 1802114, 98002), ...infected(d.hit, '6e/31')]));
      L.push({ sep: 'today' });
      L.push(...sortT([use('02:14:07', 'BackupAgent2', 48880, 3611204), use('07:31:55', 'com.apple.Maps', 2210400, 98112), use('11:21:48', 'BackupAgent', 402114, Math.round(Math.max(0.6, s.out) * 1e6))]));
      return L;
    }
    const rows = [
      use('02:14:07', 'BackupAgent2', 52118, 3904220),
      use('07:58:12', 'com.apple.mobilemail', 3412880, 210114),
      use('08:31:40', 'com.apple.mobilesafari', 8904312, 402118),
    ];
    if (d.inf) {
      rows.push(...infected(d.hit, d.id === 'd02' ? '3c/12' : d.id === 'd04' ? 'a7/05' : '91/0d'));
      rows.push(use(tm(d.hit, 30, 2), 'BackupAgent', 2210776, Math.round(s.out * 1e6 * 0.9)));
    } else {
      rows.push(use('09:40:51', 'com.apple.Maps', 812004, 40118));
      rows.push(use('10:05:33', 'IMTransferAgent/com.apple.datausage.messages', 1204988, 0));
      rows.push(file('10:05:34', 'Library/SMS/Attachments/52/02/IMG_2210.HEIC'));
      if ((d.apps || []).includes('newsdaily')) rows.push(use('09:44:20', 'Newsdaily/com.newsdaily.app', 3902114, 201880));
    }
    return sortT(rows);
  }
  function renderBk() {
    const b = G.bkBody; if (!b) return;
    const ready = DEVICES.filter(d => S(d.id).bk !== 'none');
    if (G.bkSel && S(G.bkSel).bk === 'none') G.bkSel = null;
    const sel = G.bkSel && dev(G.bkSel), s = sel && S(sel.id);
    const keep = b.querySelector('[data-filter]') === document.activeElement;
    let view;
    if (!ready.length) view = '<p class="c-dim">No backups yet. Start one in the MDM.</p>';
    else if (!sel) view = '<p class="c-dim">Select a backup.</p>';
    else if (s.bk !== 'ready') view = `<p class="c-dim">${esc(sel.owner)}'s backup is not finished yet.</p>`;
    else if (!s.ran) view = `<h4>${esc(sel.owner)} - ${esc(sel.model)}</h4><p class="c-dim">Backup ready. The check reads the logs in the backup and lists, in time order, which programs used network data and which files changed.</p><div><button class="btn" data-run>Run timeline check</button></div>`;
    else {
      const f = G.bkFilter.toLowerCase();
      const rows = timeline(sel).filter(r => r.sep || !f || r.join(' ').toLowerCase().includes(f));
      const n = rows.filter(r => !r.sep).length;
      view = `<h4>${esc(sel.owner)} - ${esc(sel.model)} - iOS ${sel.ios}</h4>
        <div class="bk-tools"><label for="bkFilter">Filter</label><input id="bkFilter" data-filter value="${esc(G.bkFilter)}" autocomplete="off" spellcheck="false" placeholder="e.g. Datausage"><span class="c-dim">${n} lines</span></div>
        <div class="tl" role="table" aria-label="Timeline">${rows.map(r => r.sep ? `<div class="tl-sep">${esc(r.sep)}</div>` : `<div class="tl-row" role="row"><span>${r[0]}</span><span class="${r[1] === 'Datausage' ? 'use' : 'fil'}">${r[1]}</span><span>${esc(r[2])}</span><span class="c-dim">${r[3]}</span></div>`).join('')}${n ? '' : '<p class="c-dim" style="padding:0 10px">No lines match.</p>'}</div>
        <div class="bk-verdict">${s.verdict ? `Verdict: <b class="${s.verdict === 'infected' ? 'c-bad' : 'c-ok'}">${s.verdict}</b>` : `Verdict for this phone: <button class="btn danger" data-v="infected">Infected</button><button class="btn ok" data-v="clean">Clean</button>`}</div>`;
    }
    b.innerHTML = `<div class="bk"><nav class="bk-list" aria-label="Backups">${ready.map(d => `<button class="mail-item ${G.bkSel === d.id ? 'sel' : ''}" data-b="${d.id}">${esc(d.owner)}<small>${esc(d.model)}</small><small>${bkState(d)}</small></button>`).join('') || '<p class="c-dim" style="padding:10px">None yet.</p>'}</nav><div class="bk-view">${view}</div></div>`;
    $$('[data-b]', b).forEach(x => x.onclick = () => { G.bkSel = x.dataset.b; G.bkFilter = ''; renderBk(); });
    const run = b.querySelector('[data-run]');
    if (run) run.onclick = () => { run.disabled = true; run.textContent = 'Checking…'; later(1200, () => { s.ran = true; renderBk(); }); };
    const inp = b.querySelector('[data-filter]');
    if (inp) {
      inp.oninput = () => { G.bkFilter = inp.value; renderBk(); };
      if (keep) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
    $$('[data-v]', b).forEach(x => x.onclick = () => verdict(sel, x.dataset.v));
  }
  function verdict(d, v) {
    const s = S(d.id), right = d.inf ? 'infected' : 'clean';
    if (v !== right) {
      G.wrong++; penalty(60);
      const why = d.inf
        ? `<p>Clean? Read the timeline again. Which program used the network just after the iMessage attachment arrived, and does it have any reason to go online at all?</p>`
        : `<p>What in this timeline shows spyware? <span class="mono">BackupAgent2</span> is the normal iOS backup service, and every other line belongs to an ordinary app.</p><p>Every phone that gets marked infected gets erased, and its owner has to be told why.</p>`;
      dialog('Head of research', why + '<p class="note">Verdict not saved. One minute lost.</p>', [{ label: 'Back to the timeline' }]);
      return;
    }
    s.verdict = v;
    renderBk(); renderMdm(); renderRep();
    if (v === 'infected' && !G.extraMail) {
      G.extraMail = gameClock();
      later(2500, () => toast('Mail', 'New message from the head of research: "What it was taking"', 'bad', () => { G.mailSel = 'm5'; openApp('mail'); renderMail(); }, 12000));
      renderMail();
    }
  }

  /* ---------- Terminal: whois and dig ---------- */
  const parent = x => x.replace(/^\*\./, '').split('.').slice(-2).join('.');
  function termCmd(line) {
    const parts = line.trim().split(/\s+/), cmd = (parts[0] || '').toLowerCase(), arg = (parts[1] || '').toLowerCase().replace(/^\*\./, '');
    switch (cmd) {
      case '': return [];
      case 'help': return ['Commands:', '  whois <domain>   who registered a domain, and when', '  whois <ip>       who owns an IP address', '  dig <domain>     what IP address a domain points to', '  clear            clear the screen'];
      case 'clear': G.term = []; return [];
      case 'whois': {
        if (!arg) return ['usage: whois <domain or ip>'];
        if (/^\d+\.\d+\.\d+\.\d+$/.test(arg)) {
          if (arg === SINKHOLE) return ['OrgName: (our own network)', 'Comment: corporate DNS sinkhole'];
          if (arg.startsWith('17.')) return ['NetRange: 17.0.0.0 - 17.255.255.255', 'OrgName: Apple Inc.', 'Country: US'];
          return IPWHOIS[arg] ? [`NetRange: ${arg.split('.').slice(0, 3).join('.')}.0/24`].concat(IPWHOIS[arg]) : [`No match for "${arg}".`];
        }
        const p = parent(arg), w = WHOIS[p];
        return w ? [`Domain Name: ${p.toUpperCase()}`].concat(w) : [`No match for "${arg}".`];
      }
      case 'dig': case 'nslookup': case 'host': {
        if (!arg) return [`usage: ${cmd} <domain>`];
        const key = Object.keys(A).find(k => k === arg) || (arg.endsWith('ess.apple.com') ? 'ess.apple.com' : null);
        if (!key) return [';; status: NXDOMAIN', `;; ${arg}: no such domain`];
        const st = G.dns[key];
        if (st === 'block') return [';; status: NXDOMAIN', `;; ${arg} is blocked on the corporate DNS`];
        const ip = st === 'sink' ? SINKHOLE : A[key];
        return [';; status: NOERROR', ';; ANSWER SECTION:', `${arg}.   300   IN   A   ${ip}`].concat(st === 'sink' ? [';; (sinkholed on the corporate DNS)'] : []);
      }
      default: return [`${cmd}: command not found. Type "help".`];
    }
  }
  function renderTerm(b) {
    b.innerHTML = `<div class="term"><div class="term-out"></div><form class="term-line"><label class="prompt" for="termIn">analyst@soc-ws:~$</label><input id="termIn" autocomplete="off" spellcheck="false" autocapitalize="off"></form></div>`;
    const out = b.querySelector('.term-out'), f = b.querySelector('form'), inp = f.querySelector('input');
    const paint = () => { out.textContent = G.term.join('\n'); out.scrollTop = out.scrollHeight; };
    paint();
    f.onsubmit = e => {
      e.preventDefault();
      const c = inp.value.trim(); inp.value = '';
      G.term.push('analyst@soc-ws:~$ ' + c);
      const res = termCmd(c);
      if (c.split(/\s+/)[0].toLowerCase() !== 'clear') G.term.push(...res);
      paint();
    };
    b.addEventListener('click', () => { if (!String(getSelection())) inp.focus(); });
    setTimeout(() => inp.focus(), 0);
  }

  /* ---------- Corporate DNS: block or sinkhole ---------- */
  const phonesUsing = x => {
    const k = DOMAINS.find(y => y.d === x);
    return present().filter(d => k.kind === 'apple' || k.all ? true : k.kind === 'c2' ? d.inf && d.c2.some(i => C2[i] === x) : (d.apps || []).includes(k.app)).length;
  };
  function renderDns() {
    const b = G.dnsBody; if (!b) return;
    b.innerHTML = `<div class="dns"><h4 class="dns-h">Sinkhole log <span class="c-dim mono">${SINKHOLE}</span></h4><div class="sinklog" data-sinklog></div>
      <p class="c-dim">Domains the phones on the mobile Wi-Fi used today. Changes apply to every office network.</p>
      <table class="tbl"><thead><tr><th>Domain</th><th>Phones</th><th>Status</th><th></th></tr></thead><tbody>
      ${DOMAINS.map((x, i) => { const st = G.dns[x.d]; return `<tr class="${st ? 'blocked' : ''}"><td class="mono">${x.d}</td><td class="num">${phonesUsing(x.d)}</td><td>${st === 'sink' ? `sinkholed → <span class="mono">${SINKHOLE}</span>` : st === 'block' ? 'blocked' : '<span class="c-dim">normal</span>'}</td><td class="acts">${st ? `<button class="mini" data-un="${i}">Undo</button>` : `<button class="mini warn" data-bl="${i}">Block</button><button class="mini warn" data-sk="${i}">Sinkhole</button>`}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-bl]', b).forEach(x => x.onclick = () => setDns(DOMAINS[+x.dataset.bl], 'block'));
    $$('[data-sk]', b).forEach(x => x.onclick = () => setDns(DOMAINS[+x.dataset.sk], 'sink'));
    $$('[data-un]', b).forEach(x => x.onclick = () => { delete G.dns[DOMAINS[+x.dataset.un].d]; renderDns(); renderSiem(); renderRep(); });
    renderSinkLog();
  }
  function renderSinkLog() {
    const el = G.dnsBody && G.dnsBody.querySelector('[data-sinklog]'); if (!el) return;
    // newest first, so a phone that just showed up is at the top
    const rows = Object.keys(G.hits).reverse().map(k => { const [id, x] = k.split('|'); return { d: dev(id), x, h: G.hits[k] }; });
    el.innerHTML = rows.length
      ? `<table class="tbl"><thead><tr><th>Device</th><th>Tried to reach</th><th>Attempts</th><th>Last</th></tr></thead><tbody>${rows.map(r => `<tr><td class="mono">${host(r.d)}</td><td class="mono">${r.x}</td><td class="num">${r.h.n}</td><td class="mono">${r.h.at}</td></tr>`).join('')}</tbody></table>`
      : `<p class="c-dim">${Object.values(G.dns).includes('sink') ? 'Waiting for the first connection…' : 'Nothing sinkholed yet.'}</p>`;
  }
  function setDns(x, how) {
    if (x.kind === 'c2') {
      G.dns[x.d] = how;
      renderDns(); renderSiem(); renderRep();
      if (!G.told[how]) {
        G.told[how] = true;
        toast('Corporate DNS', how === 'sink'
          ? `${esc(x.d)} now points to our sinkhole. Every phone that tries to reach it shows up in the sinkhole log.`
          : `${esc(x.d)} now answers "not found" on every office network. Phones that call it get an error, and nothing is logged.`, 'good');
      }
      return;
    }
    G.wrong++;
    const why = x.kind === 'apple'
      ? `<p>Within minutes the helpdesk lights up: ${esc(x.what)} stop working on every phone in the building.</p><p>It wouldn't hold the attackers back for long either. They use Apple's services to deliver the attack, but the domains the phone talks to <i>afterwards</i> are theirs. Those are the ones to cut off.</p>`
      : `<p>${esc(x.d)} belongs to ${esc(x.what)}, and ${phonesUsing(x.d)} phones depend on it. The helpdesk phone starts ringing.</p><p>An unfamiliar name isn't evidence. <span class="mono">whois</span> and <span class="mono">dig</span> in the Terminal show who is behind a domain.</p>`;
    dialog(`${how === 'sink' ? 'Sinkholed' : 'Blocked'} ${x.d}`, why + '<p class="note">Simulation: the change was undone. One minute lost.</p>', [{ label: 'Undo (+1:00)', cls: 'danger', fn: () => penalty(60) }]);
  }

  /* ---------- Accounts: passwords and sessions ---------- */
  function renderAcc() {
    const b = G.accBody; if (!b) return;
    const people = DEVICES.filter(d => !d.shared);
    b.innerHTML = `<div class="mdm"><p class="c-dim">Company accounts. Resetting forces a new password for VPN and email and signs the person out on every device.</p>
      <table class="tbl"><thead><tr><th>Name</th><th>Team</th><th>Saved on their phone</th><th>Password</th><th></th></tr></thead><tbody>
      ${people.map(d => { const s = S(d.id); return `<tr><td><b>${esc(d.owner)}</b></td><td>${esc(d.team)}</td><td>VPN, email</td><td>${s.reset ? '<span class="c-ok">reset just now</span>' : '<span class="c-dim">changed 2 months ago</span>'}</td><td>${s.reset ? '' : `<button class="mini warn" data-r="${d.id}">Reset &amp; sign out</button>`}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-r]', b).forEach(x => x.onclick = () => {
      const d = dev(x.dataset.r); S(d.id).reset = true; renderAcc(); renderRep();
      if (!d.inf) toast('Accounts', `${esc(d.owner)}'s passwords reset. ${esc(d.owner.split(' ')[0])} is a little annoyed, but it does no harm.`);
    });
  }

  /* ---------- Incident report ---------- */
  const DAMAGE = [
    ['audio', 'Audio recorded near the phones while the screens were off', true],
    ['keychain', 'Passwords saved on the phones (keychain), such as VPN and email', true],
    ['servers', 'Files on the company\'s file servers', false],
    ['location', 'Where the phones have been (location history)', true],
    ['apps', 'Messages and other data from apps on the phones', true],
    ['none', 'Nothing: the phones are erased now', false],
  ];
  const ENTRIES = [
    ['link', 'The owners tapped a link in a text message'],
    ['imessage', 'An iMessage attachment that ran without anyone tapping it'],
    ['app', 'An app installed from the App Store'],
    ['cable', 'A charging cable or USB device'],
  ];
  const ENTRY_WHY = {
    link: '<p>Nobody tapped anything, and the SIEM shows no web page being opened before the traffic starts.</p><p>Look at what came in just before, on every phone: a push from Apple\'s iMessage service, a 242 KB download from iCloud, and a folder under SMS/Attachments that is empty afterwards.</p>',
    app: '<p>None of the timelines shows an app being installed. The first trace on every phone is an iMessage attachment arriving, and its folder is empty afterwards: the message deleted itself.</p>',
    cable: '<p>The phones were infected at different times, in different places, one of them in a hotel abroad. On every phone the first trace is an iMessage attachment arriving.</p>',
  };
  function renderRep() {
    const b = G.repBody; if (!b) return;
    const conf = INFECTED.filter(d => S(d.id).verdict === 'infected').map(last);
    const cut = C2.filter(handled);
    const clean = INFECTED.filter(d => S(d.id).wiped).map(last);
    b.innerHTML = `<div class="rep"><h4>Incident report: spyware on company iPhones</h4>
      <p class="c-dim">To: Apple Product Security - Cc: Head of research</p>
      <dl class="rep-facts"><div><dt>Infected phones (confirmed from backups)</dt><dd>${esc(names(conf))}</dd></div><div><dt>Attacker domains blocked or sinkholed</dt><dd class="mono">${esc(names(cut))}</dd></div><div><dt>Phones erased and updated</dt><dd>${esc(names(clean))}</dd></div></dl>
      <fieldset ${G.sent ? 'disabled' : ''}><legend>What must we assume the attackers have?</legend>${DAMAGE.map(([k, t]) => `<label class="opt-row"><input type="checkbox" name="damage" value="${k}" ${G.damage[k] ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</fieldset>
      <fieldset ${G.sent ? 'disabled' : ''}><legend>How did the spyware get onto the phones?</legend>${ENTRIES.map(([k, t]) => `<label class="opt-row"><input type="radio" name="entry" value="${k}" ${G.entry === k ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</fieldset>
      <div class="upd-send"><button class="btn" data-send ${G.entry && !G.sent ? '' : 'disabled'}>Send report</button><span>${G.sent ? 'Sent.' : 'Send it when you are sure the incident is closed.'}</span></div></div>`;
    $$('input[name=damage]', b).forEach(x => x.onchange = () => { G.damage[x.value] = x.checked; });
    $$('input[name=entry]', b).forEach(x => x.onchange = () => { G.entry = x.value; renderRep(); });
    const send = b.querySelector('[data-send]'); if (send) send.onclick = sendReport;
  }
  // checked in this order: is the work done, is the report right, and did you think about what was stolen
  function sendReport() {
    if (G.sent || !G.entry) return;
    const fail = (title, html) => { G.wrong++; penalty(60); dialog(title, html + '<p class="note">Report not sent. One minute lost.</p>', [{ label: 'Back to work' }]); };
    // Volkov's phone: if he hasn't arrived yet, he arrives now
    if (!S('d07').here) arrive();
    const visible = INFECTED.filter(d => !d.away);
    const notDone = visible.filter(d => S(d.id).verdict !== 'infected' || !S(d.id).wiped);
    if (notDone.length || !C2.every(handled)) {
      return fail('Head of research', `<p>Not yet. ${INFECTED.some(active) ? 'The SIEM still shows phones sending data to the attackers\' domains. ' : ''}Every infected phone needs a backup, a confirmed verdict and an erase, and all of the attackers' domains have to be cut off.</p>`);
    }
    const v = dev('d07'), vs = S('d07');
    if (vs.verdict !== 'infected' || !vs.wiped) {
      later(400, () => { G.siemSel = 'd07'; renderSiem(); });
      return fail('One more phone', `<p>Just as you hit send, Katya calls: Sergei Volkov is back from his trip and his phone is hot and draining. It joined the Wi-Fi at ${G.arrivedAt}.</p><p>It talks to <span class="mono">${C2[v.c2[0]]}</span> and <span class="mono">${C2[v.c2[1]]}</span>. ${v.c2.some(i => G.dns[C2[i]] === 'sink') ? 'It has been calling your sinkhole since it arrived: check the sinkhole log.' : v.c2.every(i => G.dns[C2[i]] === 'block') ? 'You blocked those domains, so the phone only got errors, and a block doesn\'t log anything. A sinkhole would have shown you this phone the moment it arrived.' : 'It has been in the SIEM since it arrived.'}</p><p>Network monitoring only sees phones that are on your network. This one was infected abroad.</p>`);
    }
    const dmg = DAMAGE.filter(([k, , right]) => !!G.damage[k] !== right);
    if (dmg.length) {
      const wrongNone = G.damage.none, wrongServers = G.damage.servers;
      return fail('Head of research', wrongNone
        ? '<p>Erasing a phone removes the spyware. It doesn\'t bring back what it already sent: the recordings, the passwords and the messages are on the attackers\' servers now.</p>'
        : `<p>Read my mail about what it was taking again. ${wrongServers ? 'We have no sign that it got beyond the phones, so the file servers don\'t belong in the report. ' : ''}A full spyware implant takes everything the phone can reach: the microphone, the keychain, location and app data.</p>`);
    }
    if (G.entry !== 'imessage') return fail('Head of research', ENTRY_WHY[G.entry]);
    const notReset = INFECTED.filter(d => !S(d.id).reset);
    if (notReset.length) {
      const p = notReset[0];
      return fail('Security alert: mailbox sign-in', `<p><b>Before Apple has even replied:</b> someone signs in to <b>${esc(p.owner)}'s</b> mailbox from <span class="mono">${A[C2[p.c2[0]]]}</span>, with the correct password.</p><p>That password was saved in the keychain of a phone you already erased. Erasing removed the spyware, but the attackers kept what it stole. Everyone whose phone was infected needs new passwords and has to be signed out everywhere: use <b>Accounts</b>.</p>`);
    }
    G.sent = true; renderRep(); win();
  }

  /* ---------- level definition ---------- */
  window.KS.engine.run({
    id: 3,
    objective: 'Find every infected iPhone, prove it, cut off the attackers, limit the damage and report how it got in',
    mode: window.KS.desktop.mode({
      label: 'SOC-WS',
      clock: { start: [11, 6], speed: 6, date: 'early 2023' },
      icons: [['mail', 'Mail'], ['siem', 'SIEM'], ['mdm', 'MDM'], ['backup', 'Backup inspector'], ['terminal', 'Terminal'], ['firewall', 'Corporate DNS'], ['accounts', 'Accounts'], ['report', 'Incident report']],
      apps: {
        mail: { title: 'Mail', w: 780, h: 500, mount(b) { G.mailBody = b; renderMail(); }, unmount() { G.mailBody = null; } },
        siem: { title: 'SIEM: mobile Wi-Fi', w: 1060, h: 580, dark: true, mount(b) { G.siemBody = b; renderSiem(); }, unmount() { G.siemBody = null; } },
        mdm: { title: 'MDM: company phones', w: 940, h: 640, dark: true, mount(b) { G.mdmBody = b; renderMdm(); }, unmount() { G.mdmBody = null; } },
        backup: { title: 'Backup inspector', w: 1000, h: 560, dark: true, mount(b) { G.bkBody = b; renderBk(); }, unmount() { G.bkBody = null; } },
        terminal: { title: 'Terminal', w: 680, h: 380, dark: true, mount(b) { renderTerm(b); } },
        firewall: { title: 'Corporate DNS', w: 760, h: 620, dark: true, mount(b) { G.dnsBody = b; renderDns(); }, unmount() { G.dnsBody = null; } },
        accounts: { title: 'Accounts', w: 720, h: 520, dark: true, mount(b) { G.accBody = b; renderAcc(); }, unmount() { G.accBody = null; } },
        report: { title: 'Incident report', w: 640, h: 620, dark: true, mount(b) { G.repBody = b; renderRep(); }, unmount() { G.repBody = null; } },
      },
    }),
    hints: [
      'Sort the SIEM by data out and open the busiest phones: what happened just <i>before</i> the traffic to unfamiliar domains started? Back a phone up in the MDM before you touch it. Check any domain you want to cut off with <span class="mono">whois</span> and <span class="mono">dig</span> in the Terminal.',
      'In the Backup inspector, filter on <span class="mono">Datausage</span>: one old system program has no reason to go online (a program with almost the same name is normal). The attacker\'s domains are months old, their owner is hidden, and they run on cheap rented servers. Sinkhole them rather than block them: the log shows every phone that calls them, even ones you haven\'t found. And read your mail: what did the spyware take?',
      'Infected: Orlov, Morozova and Smirnov, plus Volkov, whose phone joins the Wi-Fi at about 11:21. Back up each one and mark it infected on <span class="mono">BackupAgent</span> (not <span class="mono">BackupAgent2</span>). Sinkhole <span class="mono">adstatbazaar</span>, <span class="mono">backupburrow</span> and <span class="mono">snowpeak-analytics</span>. Erase &amp; update the four phones and reset the four owners in Accounts. Report: audio, passwords, location and app data, but not the file servers; the way in was an iMessage attachment without a tap.',
    ],
    newState,
    onStart,
    onStop,
    onTick,
    win: {
      label: g => `Report sent - ${g.winClock}`,
      html: '<h2>The spyware is out, and its loot is worthless</h2><p>Four colleagues\' phones were listening and reporting to the attackers, one of them infected abroad. The phones are clean, the attackers\' servers are cut off, and the passwords they stole no longer work. With your report Apple can fix the flaws, which protects every iPhone, not just the ones in this building.</p>',
    },
    debrief: {
      title: g => `You closed the incident at ${g.winClock}`,
      stats: g => [['Your time', fmt(g.endEl)], ['Hints used', g.hints], ['Sent to the attackers', mb(INFECTED.reduce((a, d) => a + g.dev[d.id].out, 0))], ['Wrong moves', g.wrong]],
      quiz: [
        { q: 'How did the Triangulation spyware get onto the phones?', o: ['The owners tapped a link in a text message', 'An iMessage attachment ran an exploit without any tap', 'A fake app from the App Store', 'A hacked charging station'], a: 1, why: 'It was a "zero-click" attack: the phone only had to receive the iMessage. The message and its attachment were deleted afterwards.' },
        { q: 'An infected phone is erased and updated. Why is the incident not over?', o: ['The spyware survives an erase', 'The attackers still have what it stole, such as saved passwords, so those have to be changed', 'iOS updates can bring the spyware back', 'The backup contains the spyware'], a: 1, why: 'Erasing removes the spyware, not its loot. Stolen passwords from the keychain stay valid until they are changed, and recordings and messages can\'t be taken back.' },
        { q: 'An infected phone was restarted and the spyware was gone. Why was that not a fix?', o: ['The spyware hid in the phone\'s firmware', 'The attackers could send a new invisible message, and the spyware blocked updates', 'A restart only works on Android', 'The restart restored an old backup'], a: 1, why: 'The implant only lived in memory, so a restart removed it. The attackers simply infected the phone again. Kaspersky\'s advice was a factory reset, followed straight away by an update.' },
        { q: 'Why is a DNS sinkhole often better than a block for attacker domains?', o: ['It is faster', 'Every device that tries to reach the domain is logged, so you find infected devices you didn\'t know about', 'It decrypts the attacker\'s traffic', 'It removes the spyware from the device'], a: 1, why: 'Both stop the connection. A block just returns an error, while a sinkhole sends the device to your own server, which records who called.' },
      ],
    },
  });
})();
