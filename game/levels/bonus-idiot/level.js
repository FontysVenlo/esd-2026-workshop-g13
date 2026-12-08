/* bonus level: "you are an idiot" (joke program), content and logic only
 * the frame (hud, hints, messages, win, debrief) comes from shared/engine.js, no desktop mode
 *
 * everything happens on the fake desktop inside the page, nothing touches the real browser
 * it stays with what the original did: small windows that bounce around, flip between
 * black and white, play the song, and multiply when one is closed
 * win path: start -> type taskmgr in the run box -> end the browser process
 * the colours flip once a second (not at all with reduced motion), and there is a mute button
 */
(function () {
  'use strict';
  const { $, $$, rand, fmt } = window.KS;
  const { toast, win } = window.KS.game;

  // this attempt's state, set in onStart
  let G = null;
  let stage = null;
  let loop = null;
  let audio = null;
  let song = null;

  // most windows at once, windows opened for every one that is closed, window size in px
  const MAX = 40, CLONES = 6, W = 300, H = 230;
  const FACE = '<div class="f">☺ ☺ ☺</div><div>you are an idiot</div>';

  function newState() { return { items: [], closed: 0, peak: 0, muted: false, beat: null, tm: false }; }

  /* ---------- windows ---------- */
  function spawn(n) {
    for (let i = 0; i < n && G.items.length < MAX; i++) {
      const it = { x: rand(Math.max(1, stage.clientWidth - W)), y: rand(Math.max(1, stage.clientHeight - H - 40)), vx: (6 + rand(7)) * (rand(2) ? 1 : -1), vy: (6 + rand(7)) * (rand(2) ? 1 : -1) };
      it.el = document.createElement('div'); it.el.className = 'idiot';
      it.el.innerHTML = `<div class="idiot-t"><span>You are an idiot</span><button aria-label="Close window">×</button></div><div class="idiot-b">${FACE}</div>`;
      const close = () => {
        if (!G.items.includes(it)) return;
        G.items = G.items.filter(x => x !== it); it.el.remove(); G.closed++; spawn(CLONES);
      };
      // the window moves on while the mouse button is down, so a click (press and release on the
      // same spot) almost never lands: the x reacts to the press, and click stays for the keyboard
      const x = it.el.querySelector('button');
      x.onpointerdown = close; x.onclick = close;
      stage.appendChild(it.el);
      G.items.push(it);
    }
    G.peak = Math.max(G.peak, G.items.length);
    paintBar();
  }
  function step() {
    if (!G || G.dead || G.won) return;
    const maxX = stage.clientWidth - W, maxY = stage.clientHeight - 40 - H;
    G.items.forEach(it => {
      it.x += it.vx; it.y += it.vy;
      if (it.x < 0 || it.x > maxX) { it.vx = -it.vx; it.x = Math.max(0, Math.min(maxX, it.x)); }
      if (it.y < 0 || it.y > maxY) { it.vy = -it.vy; it.y = Math.max(0, Math.min(maxY, it.y)); }
      it.el.style.transform = `translate(${it.x}px,${it.y}px)`;
    });
  }
  function stopAll() {
    clearInterval(loop); loop = null;
    if (G) { G.items.forEach(it => it.el.remove()); G.items = []; }
    sound(false);
  }
  // the reflex key makes it worse, as trying to get out of the original did
  const onKey = e => { if (e.key === 'Escape' && G && !G.won && loop) spawn(CLONES); };

  /* ---------- sound ---------- */
  // plays idiot.mp3 from this folder if it is there, and the built-in jingle otherwise
  function sound(on) {
    if (G) clearInterval(G.beat);
    if (audio) { audio.close(); audio = null; }
    if (song) { song.pause(); song = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (!on) return;
    song = new Audio('idiot.mp3'); song.loop = true; song.volume = .7;
    song.onerror = jingle;
    song.play().catch(jingle);
  }
  // a tune of our own and the browser's speech voice, used when there is no mp3
  function jingle() {
    if (audio || !song || !window.AudioContext) return;
    audio = new AudioContext();
    const gain = audio.createGain(); gain.gain.value = .05; gain.connect(audio.destination);
    const tune = [523, 659, 784, 659, 523, 659, 784, 1047, 784, 659, 523, 392];
    let i = 0;
    G.beat = setInterval(() => {
      const o = audio.createOscillator(); o.type = 'square'; o.frequency.value = tune[i % tune.length];
      o.connect(gain); o.start(); o.stop(audio.currentTime + .16);
      if (i % 24 === 0 && window.speechSynthesis) { const u = new SpeechSynthesisUtterance('You are an idiot. Ha ha ha ha ha ha ha.'); u.volume = .5; u.rate = 1.1; speechSynthesis.speak(u); }
      i++;
    }, 250);
  }

  /* ---------- the bar and task manager ---------- */
  function paintBar() {
    const n = $('#tmCount'); if (n) n.textContent = G.items.length;
    const row = $('#tmRow'); if (row) row.textContent = `iexplore.exe · ${G.items.length} windows`;
  }
  // there is no shortcut to task manager: start opens the run box, and the command has to be typed
  function runBox() {
    const r = $('#run');
    r.classList.toggle('hidden');
    if (r.classList.contains('hidden')) return;
    $('#tm').classList.add('hidden');
    r.innerHTML = '<div class="tm-t">Run</div><form><label for="runIn">Open:</label><input id="runIn" autocomplete="off" spellcheck="false" autocapitalize="off"><button>OK</button><p id="runMsg" aria-live="polite"></p></form>';
    const inp = $('#runIn');
    r.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const c = inp.value.trim().toLowerCase();
      if (c === 'taskmgr' || c === 'taskmgr.exe') { r.classList.add('hidden'); taskmgr(); return; }
      $('#runMsg').textContent = c ? `Windows cannot find '${inp.value.trim()}'. Make sure you typed the name correctly.` : '';
      inp.select();
    };
    inp.focus();
  }
  function taskmgr() {
    const p = $('#tm');
    p.classList.remove('hidden');
    p.innerHTML = `<div class="tm-t">Task Manager</div><table><tr><td>explorer.exe</td><td><button data-end="explorer">End process</button></td></tr><tr><td id="tmRow"></td><td><button data-end="browser">End process</button></td></tr><tr><td>winamp.exe</td><td><button data-end="winamp">End process</button></td></tr></table>`;
    paintBar();
    $$('[data-end]', p).forEach(b => b.onclick = () => {
      if (b.dataset.end === 'browser') { stopAll(); p.classList.add('hidden'); win(); return; }
      toast('Task Manager', b.dataset.end === 'explorer' ? 'That is your desktop. The windows are still there.' : 'The music player was innocent. The windows are still there.', 'bad', null, 5000);
    });
  }

  /* ---------- level definition ---------- */
  window.KS.engine.run({
    id: 6,
    objective: 'Make it stop',
    hints: [
      'Count the windows before and after you close one.',
      'You can\'t win by clicking faster than it opens windows. What do you do with a program that won\'t stop?',
      'Press <span class="mono">Start</span> at the bottom left, type <span class="mono">taskmgr</span> and press Enter. In Task Manager, end the browser process: <span class="mono">iexplore.exe</span>.',
    ],
    newState,
    setup(s) {
      stage = s;
      stage.insertAdjacentHTML('beforeend', '<div class="bonus-bar"><button class="btn" id="startBtn">Start</button><span><b id="tmCount">0</b> windows</span><button class="btn ghost" id="muteBtn">Sound off</button></div><div id="run" class="tm run hidden"></div><div id="tm" class="tm hidden"></div>');
      $('#startBtn').onclick = runBox;
      $('#muteBtn').onclick = () => { G.muted = !G.muted; sound(!G.muted); $('#muteBtn').textContent = G.muted ? 'Sound on' : 'Sound off'; };
      document.addEventListener('keydown', onKey);
    },
    onStart(state) {
      G = state;
      $('#tm').classList.add('hidden'); $('#run').classList.add('hidden'); $('#muteBtn').textContent = 'Sound off';
      spawn(1);
      sound(true);
      loop = setInterval(step, 60);
    },
    onStop() { stopAll(); },
    win: {
      label: g => `Process ended · ${g.closed} window${g.closed === 1 ? '' : 's'} closed by hand first`,
      html: '<h2>You stopped clicking and ended the program</h2><p>Every window you closed opened six more. The windows were never the problem: the program opening them was. Ending that one process closed all of them at once.</p>',
    },
    debrief: {
      title: g => g.closed ? `You closed ${g.closed} window${g.closed === 1 ? '' : 's'} before you ended the process` : 'You went straight for the process',
      stats: g => [['Your time', fmt(g.endEl)], ['Hints used', g.hints], ['Closed by hand', g.closed], ['Most at once', g.peak]],
      quiz: [
        { q: 'Why couldn\'t you get rid of the windows by closing them?', o: ['They were too fast to hit', 'Closing one opened more', 'The close button was fake', 'They were part of Windows'], a: 1, why: 'The page opened new windows whenever one was closed. Closing them fed it.' },
        { q: 'What actually stopped it?', o: ['Closing the right window first', 'Waiting', 'Ending the program that opened the windows', 'Restarting the game'], a: 2, why: 'All the windows belonged to one process. In the 2000s that meant Task Manager and ending the browser, or switching the PC off.' },
        { q: 'Why can\'t a web page do this to your real screen today?', o: ['Web pages can no longer run code', 'Browsers only let a page open a window when you click something', 'Antivirus removes such pages', 'Windows no longer has pop-ups'], a: 1, why: 'Pop-up blockers became standard in the mid-2000s. A page can open a window on your click, but not by itself and not while you are closing one.' },
      ],
    },
  });
})();
