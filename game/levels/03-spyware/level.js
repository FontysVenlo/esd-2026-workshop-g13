/* level 03: operation triangulation (spyware), content and puzzle logic only
 * the frame (hud, hints, messages, win, debrief) comes from shared/engine.js
 * the desktop (icons, windows, taskbar, in-game clock) from shared/modes/desktop.js
 *
 * win path: in the SIEM spot the phones that send data to new domains right after an
 * iMessage push and a 242 KB iCloud download -> back those phones up in the MDM -> in the
 * Backup inspector run the timeline check and mark a phone infected when the old
 * "BackupAgent" process used network data (BackupAgent2 is normal) -> block the three
 * control domains on the corporate DNS -> erase & update the three infected phones ->
 * incident report: the way in was an iMessage attachment that ran without a tap
 * decoy: one phone uploads a big video to a new domain, but its backup is clean
 * traps: erasing an infected phone before it has a backup (+2:00, rewound), restarting an
 * infected phone (it gets reinfected, +1:00), blocking a domain people need, a wrong
 * verdict, a wrong answer in the report (+1:00 each)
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
  // the decoy: a big upload to a new domain that turns out to be harmless
  const FP = 'clipvault-upload.example';
  const BACKUP_SECS = 4;

  // inf: infected, c2: which control domains it talks to, hit: when the iMessage arrived
  // fp: the decoy phone. out: MB sent today when the level starts
  const DEVICES = [
    { id: 'd01', model: 'iPhone 13', owner: 'Anna Belova', team: 'Legal', ios: '16.3', out: 4.1 },
    { id: 'd02', model: 'iPhone 12 Pro', owner: 'Dmitri Orlov', team: 'Research', ios: '15.7', out: 31.4, inf: true, c2: [0, 1], hit: '10:41' },
    { id: 'd03', model: 'iPhone SE', owner: 'Pavel Kuznetsov', team: 'IT', ios: '16.3', out: 2.3 },
    { id: 'd04', model: 'iPhone 11', owner: 'Irina Morozova', team: 'Finance', ios: '15.7', out: 44.8, inf: true, c2: [1, 2], hit: '09:58' },
    { id: 'd05', model: 'iPhone 14', owner: 'Mark Lebedev', team: 'Marketing', ios: '16.3', out: 418.6, fp: true },
    { id: 'd06', model: 'iPhone XR', owner: 'Olga Fedorova', team: 'HR', ios: '16.2', out: 1.7 },
    { id: 'd07', model: 'iPhone 13 mini', owner: 'Sergei Volkov', team: 'Management', ios: '15.4.1', out: 58.2, inf: true, c2: [2, 0], hit: '08:47' },
    { id: 'd08', model: 'iPad Pro', owner: 'Meeting room 4', team: 'Facilities', ios: '16.3', out: 0.6 },
    { id: 'd09', model: 'iPhone 12', owner: 'Yulia Nikitina', team: 'Sales', ios: '16.1.2', out: 6.2 },
    { id: 'd10', model: 'iPhone 14 Pro', owner: 'Andrei Smirnov', team: 'Management', ios: '16.3', out: 3.8 },
    { id: 'd11', model: 'iPhone 11 Pro', owner: 'Elena Popova', team: 'Research', ios: '16.3', out: 5.0 },
  ];
  const INFECTED = DEVICES.filter(d => d.inf);
  const dev = id => DEVICES.find(d => d.id === id);

  // every domain the phones used today, for the corporate DNS blocklist
  // kind: c2 (block it), fp (the decoy), apple / legit (people need these)
  const DOMAINS = [
    { d: C2[0], kind: 'c2' },
    { d: C2[1], kind: 'c2' },
    { d: FP, kind: 'fp' },
    { d: 'content.icloud.com', kind: 'apple', what: 'iCloud file downloads, iMessage attachments' },
    { d: '*.ess.apple.com', kind: 'apple', what: 'Apple push service: iMessage, FaceTime' },
    { d: 'gateway.icloud.com', kind: 'apple', what: 'iCloud sync' },
    { d: 'maps.apple.com', kind: 'apple', what: 'Apple Maps' },
    { d: 'mesu.apple.com', kind: 'apple', what: 'iOS software updates' },
    { d: 'outlook.office365.com', kind: 'legit', what: 'Company email' },
    { d: C2[2], kind: 'c2' },
    { d: 'www.google.com', kind: 'legit', what: 'Search' },
  ];

  const pad = n => String(n).padStart(2, '0');
  // "10:41" plus some minutes, optionally with seconds
  const tm = (hhmm, add, sec) => {
    const [h, m] = hhmm.split(':').map(Number), t = h * 60 + m + (add || 0);
    return pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60) + (sec != null ? ':' + pad(sec) : '');
  };
  const mb = n => (n >= 100 ? Math.round(n) : n.toFixed(1)) + ' MB';
  const num = n => Math.round(n).toLocaleString('en-GB');
  const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };

  function newState() {
    const devs = {};
    DEVICES.forEach(d => { devs[d.id] = { ios: d.ios, out: d.out, bk: 'none', pct: 0, ran: false, verdict: null, wiped: false, down: false, events: [], updFailed: false }; });
    return {
      dev: devs, blocked: {}, sort: 'name', siemSel: null, bkSel: null, bkFilter: '', bkQueue: [], bkCur: null,
      entry: '', wrong: 0, reinfections: 0, sent: false, toldUpdate: false, toldBackup: false, toldAll: false, toldBlock: false,
      mailSel: 'm1', mailRead: {},
      mailBody: null, siemBody: null, mdmBody: null, bkBody: null, dnsBody: null, repBody: null,
    };
  }
  const S = id => G.dev[id];
  // an infected phone keeps reporting until it is erased, restarted (for a while) or all its domains are blocked
  const active = d => d.inf && !S(d.id).wiped && !S(d.id).down && d.c2.some(i => !G.blocked[C2[i]]);
  // MB per minute that infected phones are sending to the attackers at this moment
  const rate = () => { const n = INFECTED.filter(active).length; return n ? n * 16 + Math.floor(Math.random() * 4) : 0; };
  const counts = () => ({
    confirmed: INFECTED.filter(d => S(d.id).verdict === 'infected').length,
    blocked: C2.filter(x => G.blocked[x]).length,
    cleaned: INFECTED.filter(d => S(d.id).wiped).length,
  });

  function onStart(state) {
    G = state;
    later(1200, () => toast('Mail', 'New message from the SOC duty engineer: "SIEM alert: iPhones on the mobile Wi-Fi"', '', () => openApp('mail')));
    // the owner of a hot phone suggests the obvious fix, which is the wrong one
    later(50000, () => { const s = S('d02'); if (!s.wiped && !s.events.length) toast('Dmitri Orlov', 'My phone is warm and the battery drains fast today. Shall I just restart it? Or can you do that from the MDM?'); });
    loop = setInterval(step, 200);
  }
  function onStop() { clearInterval(loop); }
  function onTick() {
    INFECTED.forEach(d => { if (active(d)) S(d.id).out += 0.18 + Math.random() * 0.2; });
    $$('[data-out]').forEach(e => { e.textContent = mb(S(e.dataset.out).out); });
    $$('[data-rate]').forEach(e => { const r = rate(); e.textContent = r + ' MB/min'; e.className = 'v ' + (r ? 'red' : 'green'); });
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
      renderMdm(); renderBk(); renderRep();
      if (!G.toldBackup) { G.toldBackup = true; toast('MDM', `Backup of ${esc(d.owner)}'s ${esc(d.model)} is ready. Open it in the Backup inspector.`, 'good', () => { G.bkSel = d.id; openApp('backup'); renderBk(); }); }
    }
  }

  /* ---------- Mail ---------- */
  const MAILS = [
    { id: 'm1', from: 'SOC duty engineer', subj: 'SIEM alert: iPhones on the mobile Wi-Fi', time: '10:58', body: `<p>Hi,</p><p>The SIEM flagged a few phones on the mobile Wi-Fi this morning. They keep sending data to domains nobody here has seen before. Megabytes at a time, every few minutes.</p><p>I asked the owners. Nobody installed anything new, nobody clicked anything strange, and the phones work fine.</p><p>Everything is in the <b>SIEM</b>. Can you take it from here?</p>` },
    { id: 'm2', from: 'Head of research', subj: 'Re: SIEM alert', time: '11:02', body: `<p>Treat this as serious until we know better. Some of those phones belong to management.</p><p>Remember that we can't look inside a modern iPhone: no antivirus, no root access. What we <i>can</i> do is have the <b>MDM</b> make a backup and read the timeline it leaves behind: which programs used the network, and which files changed when.</p><p>Two rules:</p><p>1. No phone gets erased before we have its backup. That backup is our only evidence.</p><p>2. When we know what this is, Apple has to hear how it got in, so they can close the hole for every iPhone. Use the <b>Incident report</b>.</p>` },
    { id: 'm3', from: 'IT: corporate DNS', subj: 'Reminder: the blocklist', time: '09:15', body: `<p>A reminder for everyone with access to the <b>Corporate DNS</b> blocklist: a block applies to every office network at once, the mobile Wi-Fi included.</p><p>Please don't block Apple's own domains. iMessage, iCloud and iOS updates all run through them, for everyone in the building.</p>` },
  ];
  function renderMail() {
    const b = G.mailBody; if (!b) return;
    const sel = MAILS.find(m => m.id === G.mailSel) || MAILS[0]; G.mailRead[sel.id] = true;
    b.innerHTML = `<div class="mail"><nav class="mail-list" aria-label="Inbox">${MAILS.map(m => `<button class="mail-item ${m.id === sel.id ? 'sel' : ''} ${G.mailRead[m.id] ? '' : 'unread'}" data-m="${m.id}">${esc(m.from)}<small>${esc(m.subj)}</small><small>${m.time}</small></button>`).join('')}</nav><article class="mail-view"><h4>${esc(sel.subj)}</h4><div class="mail-meta">From: ${esc(sel.from)} · Today ${sel.time}</div>${sel.body}</article></div>`;
    $$('[data-m]', b).forEach(x => x.onclick = () => { G.mailSel = x.dataset.m; renderMail(); });
  }

  /* ---------- SIEM: traffic on the mobile Wi-Fi ---------- */
  const tag = (cls, text) => `<span class="tag ${cls}">${text}</span>`;
  const domTag = x => G.blocked[x] ? tag('blk', 'blocked') : tag('new', 'new domain');
  function connRows(d) {
    const s = S(d.id), rows = [];
    rows.push(['07:52', 'gateway.icloud.com', 'iCloud sync', '1.2 MB', '0.3 MB', '']);
    rows.push(['08:20', 'outlook.office365.com', 'Company email', '3.4 MB', '0.2 MB', '']);
    if (d.inf) {
      const [a, b] = d.c2.map(i => C2[i]);
      rows.push([tm(d.hit), '*.ess.apple.com', 'Apple push (iMessage)', '4 KB', '1 KB', '']);
      rows.push([tm(d.hit), 'content.icloud.com', 'File download (iMessage attachment)', '242 KB', '2 KB', '']);
      rows.push([tm(d.hit, 1), a, 'HTTPS', '61 KB', '1.8 MB', domTag(a)]);
      rows.push([tm(d.hit, 2), b, 'HTTPS', '18 KB', '0.9 MB', domTag(b)]);
      rows.push([tm(d.hit, 24), 'mesu.apple.com', 'iOS update download', '3.1 MB', '0 KB', tag('bad', 'aborted')]);
      const state = s.wiped ? tag('blk', 'stopped') : (G.blocked[a] && G.blocked[b]) ? tag('blk', 'blocked') : (G.blocked[a] || G.blocked[b]) ? tag('new', 'partly blocked') : tag('bad', 'ongoing');
      rows.push([`${tm(d.hit, 3)} – now`, `${a}<br>${b}`, 'HTTPS, every few minutes', '…', `<span data-out="${d.id}">${mb(s.out)}</span>`, state]);
    } else if (d.fp) {
      rows.push(['09:31', 'maps.apple.com', 'Apple Maps', '2.2 MB', '0.1 MB', '']);
      rows.push(['10:12', FP, 'HTTPS upload', '0.4 MB', '412 MB', G.blocked[FP] ? tag('blk', 'blocked') : tag('new', 'new domain')]);
    } else {
      rows.push(['09:40', 'www.google.com', 'Search', '0.8 MB', '0.1 MB', '']);
    }
    return rows.concat(s.events);
  }
  function renderSiem() {
    const b = G.siemBody; if (!b) return;
    const list = DEVICES.slice();
    if (G.sort === 'out') list.sort((x, y) => S(y.id).out - S(x.id).out);
    const newDoms = d => d.inf ? 2 : d.fp ? 1 : 0;
    const sel = G.siemSel && dev(G.siemSel);
    const detail = sel
      ? `<h4>${esc(sel.owner)} · ${esc(sel.model)}</h4><div class="siem-meta">${esc(sel.team)} · iOS ${S(sel.id).ios} · connections today, oldest first</div>
         <table class="tbl"><thead><tr><th>Time</th><th>Domain</th><th>What</th><th>In</th><th>Out</th><th></th></tr></thead><tbody>${connRows(sel).map(r => `<tr><td class="mono">${r[0]}</td><td class="mono">${r[1]}</td><td>${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td><td>${r[5]}</td></tr>`).join('')}</tbody></table>`
      : '<p class="c-dim">Select a phone to see its connections.</p>';
    b.innerHTML = `<div class="siem">
      <div class="tiles"><div class="tile"><small>Phones on mobile Wi-Fi</small><div class="v">${DEVICES.length}</div></div><div class="tile"><small>Phones talking to new domains</small><div class="v red">${DEVICES.filter(d => newDoms(d)).length}</div></div><div class="tile"><small>To new domains right now</small><div class="v ${rate() ? 'red' : 'green'}" data-rate>${rate()} MB/min</div></div></div>
      <div class="siem-main"><div class="siem-list"><div class="siem-sort">Sort: <button class="mini ${G.sort === 'name' ? 'on' : ''}" data-sort="name">owner</button><button class="mini ${G.sort === 'out' ? 'on' : ''}" data-sort="out">data out</button></div>
        ${list.map(d => `<button class="siem-row ${G.siemSel === d.id ? 'sel' : ''}" data-d="${d.id}"><span><b>${esc(d.owner)}</b><small>${esc(d.model)}</small></span><span class="num" data-out="${d.id}">${mb(S(d.id).out)}</span><span>${newDoms(d) ? tag('new', newDoms(d) + ' new') : ''}</span></button>`).join('')}
      </div><div class="siem-detail" aria-live="polite">${detail}</div></div></div>`;
    $$('[data-d]', b).forEach(x => x.onclick = () => { G.siemSel = x.dataset.d; renderSiem(); });
    $$('[data-sort]', b).forEach(x => x.onclick = () => { G.sort = x.dataset.sort; renderSiem(); });
  }
  // events appear in the SIEM log of a phone: restarts, reinfections, wipes
  const event = (id, domain, what, out, t) => { S(id).events.push([gameClock(), domain, what, '', out || '', t || '']); };

  /* ---------- MDM: the company's phones ---------- */
  function phoneState(d) {
    const s = S(d.id);
    if (s.wiped) return `<span class="c-ok">erased · iOS ${LATEST}</span>`;
    if (s.restarting) return '<span class="c-warn">restarting…</span>';
    return 'online';
  }
  function bkState(d) {
    const s = S(d.id);
    if (s.bk === 'busy') return `<span class="c-warn" data-pct="${d.id}">backing up ${s.pct}%</span>`;
    if (s.bk === 'queued') return '<span class="c-dim">queued</span>';
    if (s.bk === 'ready') return s.verdict ? `<span class="${s.verdict === 'infected' ? 'c-bad' : 'c-ok'}">ready · ${s.verdict}</span>` : '<span class="c-ok">ready</span>';
    return '<span class="c-dim">none</span>';
  }
  function renderMdm() {
    const b = G.mdmBody; if (!b) return;
    b.innerHTML = `<div class="mdm"><p class="c-dim">Company phones on the headquarters' mobile Wi-Fi. Newest iOS today: ${LATEST}.</p>
      <table class="tbl"><thead><tr><th>Owner</th><th>Device</th><th>iOS</th><th>Phone</th><th>Backup</th><th>Actions</th></tr></thead><tbody>
      ${DEVICES.map(d => { const s = S(d.id); const busy = s.restarting; return `<tr><td><b>${esc(d.owner)}</b><br><small class="c-dim">${esc(d.team)}</small></td><td>${esc(d.model)}</td><td class="mono ${older(s.ios, LATEST) ? 'c-warn' : ''}">${s.ios}</td><td>${phoneState(d)}</td><td>${bkState(d)}</td>
        <td class="acts"><button class="mini" data-a="backup" data-id="${d.id}" ${s.bk === 'none' && !busy ? '' : 'disabled'}>Back up</button><button class="mini" data-a="update" data-id="${d.id}" ${busy ? 'disabled' : ''}>Update iOS</button><button class="mini" data-a="restart" data-id="${d.id}" ${busy || s.wiped ? 'disabled' : ''}>Restart</button><button class="mini warn" data-a="erase" data-id="${d.id}" ${busy || s.wiped || s.bk === 'busy' || s.bk === 'queued' ? 'disabled' : ''}>Erase &amp; update</button></td></tr>`; }).join('')}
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
      s.updFailed = true;
      dialog('Software Update Failed', `<p><b>${esc(d.owner)}'s ${esc(d.model)}</b> reports:</p><p>"An error occurred downloading iOS ${LATEST}."</p><p class="note">The phone stays on iOS ${s.ios}.</p>`, [{ label: 'OK' }]);
      if (!G.toldUpdate) {
        G.toldUpdate = true;
        later(1500, () => toast('Head of research', 'Updates failing on a phone that also talks to those new domains? Spyware likes to block updates, because an update could close the hole it came in through. Write that down, it\'s a clue, not a fix.'));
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
      toast('MDM', `${esc(d.owner)}'s ${esc(d.model)} is back online. Its traffic to the new domains has stopped.`, 'good');
      later(9000, () => {
        if (s.wiped) return;
        s.down = false; G.wrong++; G.reinfections++; penalty(60);
        const [a, b] = d.c2.map(i => C2[i]);
        event(d.id, '*.ess.apple.com', 'Apple push (iMessage)', '1 KB');
        event(d.id, 'content.icloud.com', 'File download (iMessage attachment)', '2 KB', tag('bad', '242 KB in'));
        event(d.id, `${a}<br>${b}`, 'HTTPS, every few minutes', '2.4 MB', tag('bad', 'again'));
        renderSiem();
        toast('SIEM', `${esc(d.owner)}'s phone again: a push from Apple's iMessage service, a 242 KB attachment from iCloud, then the new domains. Nobody touched the phone. A restart cleared the spyware from memory, and the attackers simply sent it again. One minute lost.`, 'bad', () => { G.siemSel = d.id; openApp('siem'); renderSiem(); }, 14000);
      });
    });
  }
  function erasePhone(d) {
    const s = S(d.id);
    if (s.bk !== 'ready' && d.inf) {
      G.wrong++;
      dialog('The evidence is gone', `<p><b>${esc(d.owner)}'s phone is clean, and so is the evidence.</b> Whatever the spyware left in the phone's logs is deleted with everything else.</p><p>Without that timeline you can't prove the phone was infected, you can't tell when it started, and Apple gets nothing to work with.</p><p class="note">Simulation: the phone has been put back as it was. Make a backup first next time.</p>`, [{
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
    L.push(use('02:14:07', 'BackupAgent2', 52118, 3904220));
    L.push(use('07:58:12', 'com.apple.mobilemail', 3412880, 210114));
    L.push(use('08:31:40', 'com.apple.mobilesafari', 8904312, 402118));
    if (d.inf) {
      L.push(use(tm(d.hit, 0, 3), 'IMTransferAgent/com.apple.datausage.messages', 248112, 0));
      L.push(file(tm(d.hit, 0, 4), `Library/SMS/Attachments/${d.id === 'd02' ? '3c/12' : d.id === 'd04' ? 'a7/05' : '6e/31'}  (folder, now empty)`));
      L.push(file(tm(d.hit, 0, 6), 'Library/Preferences/com.apple.ImageIO.plist'));
      L.push(use(tm(d.hit, 0, 9), 'com.apple.WebKit.WebContent', 81442, 12880));
      L.push(use(tm(d.hit, 0, 15), 'BackupAgent', 1210004, Math.round(s.out * 1e6 * 0.9)));
      L.push(file(tm(d.hit, 0, 16), 'Library/Preferences/com.apple.locationd.StatusBarIconManager.plist'));
      L.push(file(tm(d.hit, 22, 41), 'Library/Preferences/com.apple.softwareupdateservicesd.plist'));
    } else if (d.fp) {
      L.push(use('09:31:02', 'com.apple.Maps', 2210400, 98112));
      L.push(use('10:12:44', 'ClipVault/com.clipvault.app', 402118, 431980004));
      L.push(use('10:40:19', 'IMTransferAgent/com.apple.datausage.messages', 1804220, 0));
      L.push(file('10:40:20', 'Library/SMS/Attachments/0b/08/IMG_4471.HEIC'));
    } else {
      L.push(use('09:40:51', 'com.apple.Maps', 812004, 40118));
      L.push(use('10:05:33', 'IMTransferAgent/com.apple.datausage.messages', 1204988, 0));
      L.push(file('10:05:34', 'Library/SMS/Attachments/52/02/IMG_2210.HEIC'));
    }
    return L.sort((x, y) => x[0] < y[0] ? -1 : 1);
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
    else if (!s.ran) view = `<h4>${esc(sel.owner)} · ${esc(sel.model)}</h4><p class="c-dim">Backup ready. The check reads the logs in the backup and lists, in time order, which programs used network data and which files changed today.</p><div><button class="btn" data-run>Run timeline check</button></div>`;
    else {
      const f = G.bkFilter.toLowerCase();
      const rows = timeline(sel).filter(r => !f || r.join(' ').toLowerCase().includes(f));
      view = `<h4>${esc(sel.owner)} · ${esc(sel.model)} · iOS ${sel.ios}</h4>
        <div class="bk-tools"><label for="bkFilter">Filter</label><input id="bkFilter" data-filter value="${esc(G.bkFilter)}" autocomplete="off" spellcheck="false" placeholder="e.g. Datausage"><span class="c-dim">${rows.length} lines</span></div>
        <div class="tl" role="table" aria-label="Timeline">${rows.map(r => `<div class="tl-row" role="row"><span>${r[0]}</span><span class="${r[1] === 'Datausage' ? 'use' : 'fil'}">${r[1]}</span><span>${esc(r[2])}</span><span class="c-dim">${r[3]}</span></div>`).join('') || '<p class="c-dim">No lines match.</p>'}</div>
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
        ? `<p>Clean? Then why did this phone send megabytes to a domain nobody had seen before, right after an iMessage attachment came in?</p><p>Read the timeline again: which program used the network just after the attachment arrived, and does it have any reason to?</p>`
        : `<p>What in this timeline shows spyware? <span class="mono">BackupAgent2</span> is the normal iOS backup service, and every other line belongs to an ordinary app.${d.fp ? ' The big upload comes from the ClipVault app.' : ''}</p><p>Every phone that gets marked infected gets erased, and its owner has to explain why.</p>`;
      dialog('Head of research', why + '<p class="note">Verdict not saved. One minute lost.</p>', [{ label: 'Back to the timeline' }]);
      return;
    }
    s.verdict = v;
    renderBk(); renderMdm(); renderRep();
    if (v === 'clean' && d.fp) toast('Head of research', 'Agreed: that\'s Marketing\'s video app, not spyware. A new domain with a big upload is a reason to look, not proof.', 'good');
    if (counts().confirmed === INFECTED.length && !G.toldAll) {
      G.toldAll = true;
      toast('Head of research', 'Three phones, the same traces in each. Now cut the spyware off from its servers, clean the phones, and tell Apple how it got in. Everything is listed in the Incident report.', 'good', () => openApp('report'), 14000);
    }
  }

  /* ---------- Corporate DNS: the blocklist ---------- */
  function domInfo(x) {
    if (x.kind === 'c2') { const n = INFECTED.filter(d => d.c2.some(i => C2[i] === x.d)).length; return { what: 'unknown', phones: n, seen: 'today' }; }
    if (x.kind === 'fp') return { what: 'unknown', phones: 1, seen: 'today' };
    return { what: x.what, phones: x.kind === 'apple' ? DEVICES.length : DEVICES.length - 2, seen: 'years ago' };
  }
  function renderDns() {
    const b = G.dnsBody; if (!b) return;
    b.innerHTML = `<div class="dns"><p class="c-dim">Domains the phones on the mobile Wi-Fi used today. A blocked domain stops resolving on every office network.</p>
      <table class="tbl"><thead><tr><th>Domain</th><th>Used for</th><th>Phones</th><th>First seen</th><th></th></tr></thead><tbody>
      ${DOMAINS.map((x, i) => { const inf = domInfo(x), on = G.blocked[x.d]; return `<tr class="${on ? 'blocked' : ''}"><td class="mono">${x.d}</td><td>${inf.what === 'unknown' ? '<span class="c-warn">unknown</span>' : esc(inf.what)}</td><td class="num">${inf.phones}</td><td>${inf.seen === 'today' ? tag('new', 'today') : inf.seen}</td><td>${on ? `<button class="mini" data-un="${i}">Unblock</button>` : `<button class="mini warn" data-bl="${i}">Block</button>`}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    $$('[data-bl]', b).forEach(x => x.onclick = () => block(DOMAINS[+x.dataset.bl]));
    $$('[data-un]', b).forEach(x => x.onclick = () => { delete G.blocked[DOMAINS[+x.dataset.un].d]; renderDns(); renderSiem(); renderRep(); });
  }
  function block(x) {
    if (x.kind === 'c2') {
      G.blocked[x.d] = true;
      renderDns(); renderSiem(); renderRep();
      if (!G.toldBlock) { G.toldBlock = true; toast('Corporate DNS', `${esc(x.d)} now answers "not found" on every office network. Phones that call it get nowhere, as long as they are in the building.`, 'good'); }
      return;
    }
    G.wrong++;
    const why = x.kind === 'apple'
      ? `<p>Within minutes the helpdesk lights up: iMessage, iCloud and iOS updates stop working on every phone in the building.</p><p>It wouldn't hold the attackers back for long either. They use Apple's services to deliver the attack, but the domains the phone talks to <i>afterwards</i> are theirs. Those are the ones to block.</p>`
      : x.kind === 'fp'
        ? `<p>Marketing calls within a minute: their video uploads to the agency's ClipVault account have stopped.</p><p>A new domain with a big upload is suspicious, but it isn't proof. Check that phone's backup before you block something people depend on.</p>`
        : `<p>${esc(x.d)} is used by almost every phone in the building and has been for years. Nothing in the SIEM ties it to the strange traffic.</p>`;
    dialog(`Blocked ${x.d}`, why + '<p class="note">Simulation: the block was undone. One minute lost.</p>', [{ label: 'Undo (+1:00)', cls: 'danger', fn: () => penalty(60) }]);
  }

  /* ---------- Incident report ---------- */
  const ENTRIES = [
    ['link', 'The owners tapped a link in a text message'],
    ['imessage', 'An iMessage attachment that ran without anyone tapping it'],
    ['app', 'An app installed from the App Store'],
    ['cable', 'A charging cable or USB device'],
  ];
  const ENTRY_WHY = {
    link: '<p>Nobody tapped anything, and the SIEM shows no web page being opened before the traffic starts.</p><p>Look at what came in just before, on all three phones: a push from Apple\'s iMessage service, a 242 KB download from iCloud, and a folder under SMS/Attachments that is empty afterwards.</p>',
    app: '<p>None of the three timelines shows an app being installed. The first trace on every phone is an iMessage attachment arriving, and its folder is empty afterwards: the message deleted itself.</p>',
    cable: '<p>The phones were infected at different times, in different places, over Wi-Fi. On every phone the first trace is an iMessage attachment arriving.</p>',
  };
  function renderRep() {
    const b = G.repBody; if (!b) return;
    const c = counts(), n = INFECTED.length;
    const ready = c.confirmed === n && c.blocked === C2.length && c.cleaned === n;
    const item = (done, text, k, of) => `<li class="${done ? 'done' : ''}"><span>${text}</span><b>${k}/${of}</b></li>`;
    b.innerHTML = `<div class="rep"><h4>Incident report: spyware on company iPhones</h4>
      <p class="c-dim">To: Apple Product Security · Cc: Head of research</p>
      <ul class="chk">${item(c.confirmed === n, 'Infected phones confirmed from their backups', c.confirmed, n)}${item(c.blocked === C2.length, 'Control domains blocked on the corporate DNS', c.blocked, C2.length)}${item(c.cleaned === n, 'Infected phones erased and updated', c.cleaned, n)}</ul>
      <fieldset ${G.sent ? 'disabled' : ''}><legend>How did the spyware get onto the phones?</legend>${ENTRIES.map(([k, t]) => `<label class="opt-row"><input type="radio" name="entry" value="${k}" ${G.entry === k ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</fieldset>
      <div class="upd-send"><button class="btn" data-send ${ready && G.entry && !G.sent ? '' : 'disabled'}>Send report</button><span>${G.sent ? 'Sent.' : ready ? (G.entry ? 'Ready to send.' : 'Answer the question to send.') : 'Finish the checklist first.'}</span></div></div>`;
    $$('input[name=entry]', b).forEach(x => x.onchange = () => { G.entry = x.value; renderRep(); });
    const send = b.querySelector('[data-send]'); if (send) send.onclick = sendReport;
  }
  function sendReport() {
    if (G.sent || !G.entry) return;
    if (G.entry !== 'imessage') {
      G.wrong++; penalty(60);
      dialog('Head of research', ENTRY_WHY[G.entry] + '<p class="note">Report not sent. One minute lost.</p>', [{ label: 'Back to the report' }]);
      return;
    }
    G.sent = true; renderRep(); win();
  }

  /* ---------- level definition ---------- */
  window.KS.engine.run({
    id: 3,
    objective: 'Find the spyware on your colleagues\' iPhones, cut it off and report how it got in',
    mode: window.KS.desktop.mode({
      label: 'SOC-WS',
      clock: { start: [11, 6], speed: 6, date: 'early 2023' },
      icons: [['mail', 'Mail'], ['siem', 'SIEM'], ['mdm', 'MDM'], ['backup', 'Backup inspector'], ['firewall', 'Corporate DNS'], ['report', 'Incident report']],
      apps: {
        mail: { title: 'Mail', w: 760, h: 470, mount(b) { G.mailBody = b; renderMail(); }, unmount() { G.mailBody = null; } },
        siem: { title: 'SIEM: mobile Wi-Fi', w: 1060, h: 580, dark: true, mount(b) { G.siemBody = b; renderSiem(); }, unmount() { G.siemBody = null; } },
        mdm: { title: 'MDM: company phones', w: 940, h: 640, dark: true, mount(b) { G.mdmBody = b; renderMdm(); }, unmount() { G.mdmBody = null; } },
        backup: { title: 'Backup inspector', w: 1000, h: 540, dark: true, mount(b) { G.bkBody = b; renderBk(); }, unmount() { G.bkBody = null; } },
        firewall: { title: 'Corporate DNS: blocklist', w: 780, h: 600, dark: true, mount(b) { G.dnsBody = b; renderDns(); }, unmount() { G.dnsBody = null; } },
        report: { title: 'Incident report', w: 600, h: 500, dark: true, mount(b) { G.repBody = b; renderRep(); }, unmount() { G.repBody = null; } },
      },
    }),
    hints: [
      'Open the SIEM and sort by data out. For each suspicious phone, look at what happened just <i>before</i> the strange traffic started. Before you touch a phone, back it up in the MDM: that backup is your only evidence.',
      'In the Backup inspector, run the check and look at which programs used network data (filter on <span class="mono">Datausage</span>). One of them is an old system program that has no reason to go online at all. Careful: a program with almost the same name is normal.',
      'Infected: Dmitri Orlov, Irina Morozova and Sergei Volkov. Mark Lebedev only uploads a video. Back up each phone and mark it infected when its timeline shows <span class="mono">BackupAgent</span> using data (not <span class="mono">BackupAgent2</span>). In Corporate DNS block the three unknown domains, but not <span class="mono">clipvault-upload.example</span>. Erase &amp; update the three phones, then report: an iMessage attachment that ran without a tap.',
    ],
    newState,
    onStart,
    onStop,
    onTick,
    win: {
      label: g => `Report sent · ${g.winClock}`,
      html: '<h2>The spyware is out, and Apple knows how it got in</h2><p>Three colleagues\' phones were listening and reporting to the attackers. Their traffic is cut off, the phones are clean, and the evidence is safe. With your report Apple can fix the flaws, which protects every iPhone, not just the ones in this building.</p>',
    },
    debrief: {
      title: g => `You caught the spyware at ${g.winClock}`,
      stats: g => [['Your time', fmt(g.endEl)], ['Hints used', g.hints], ['Sent to the attackers', mb(INFECTED.reduce((a, d) => a + g.dev[d.id].out, 0))], ['Wrong moves', g.wrong]],
      quiz: [
        { q: 'How did the Triangulation spyware get onto the phones?', o: ['The owners tapped a link in a text message', 'An iMessage attachment ran an exploit without any tap', 'A fake app from the App Store', 'A hacked charging station'], a: 1, why: 'It was a "zero-click" attack: the phone only had to receive the iMessage. The message and its attachment were deleted afterwards.' },
        { q: 'Why did Kaspersky check backups instead of scanning the phones with antivirus?', o: ['Antivirus for iPhones is too expensive', 'iOS doesn\'t let any app look inside the system, so a backup was the best view in', 'Backups are faster to scan than phones', 'The phones were switched off'], a: 1, why: 'Modern iPhones can\'t be inspected from the inside. A backup contains logs, such as which programs used network data, that can be read on a computer.' },
        { q: 'An infected phone was restarted and the spyware was gone. Why was that not a fix?', o: ['The spyware hid in the phone\'s firmware', 'The attackers could send a new invisible message, and the spyware blocked updates', 'A restart only works on Android', 'The restart restored an old backup'], a: 1, why: 'The implant only lived in memory, so a restart removed it. The attackers simply infected the phone again. Kaspersky\'s advice was a factory reset, followed straight away by an update.' },
        { q: 'Which trace in the backups was the most reliable sign of infection?', o: ['BackupAgent2 using network data', 'The old BackupAgent program using network data', 'An app installed from outside the App Store', 'A warning that the storage was full'], a: 1, why: 'BackupAgent is an old, deprecated system program with no reason to use the network. BackupAgent2 is the normal backup service, so the names have to be read carefully.' },
      ],
    },
  });
})();
