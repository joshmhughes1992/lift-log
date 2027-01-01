"use strict";
(function () {
  var KEY = "liftlog.v1";
  var APP_VERSION = 10;
  var LIMITS = { barbellMaxKg: 220, dumbbellMaxKgEach: 40, smallestPlateKg: 1.25 };
  var ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
  var FOCUS_NAMES = { squat: "Squat", bench: "Bench press", deadlift: "Deadlift" };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- state ----------
  var state = load();
  var tab = "today";
  var picked = null;      // session chosen from the Programme tab
  var importMsg = null;

  function defaults() {
    return {
      programme: null, isSample: false, logs: {}, active: null, weights: {}, goal: { kg: null, date: null },
      settings: { restMain: 180, restAccessory: 90, sound: true, plateCounts: { "25": 0, "20": 8, "15": 2, "10": 2, "5": 4, "2.5": 4, "1.25": 2 }, platesSet: 5 }
    };
  }
  function load() {
    var s = defaults();
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw) { for (var k in raw) s[k] = raw[k]; s.settings = Object.assign(defaults().settings, raw.settings || {}); if ((raw.settings || {}).platesSet !== 5) { s.settings.plateCounts = defaults().settings.plateCounts; s.settings.platesSet = 5; delete s.settings.plates; } }
    } catch (e) { /* start fresh if storage is unreadable */ }
    var builtin = window.BUILTIN_PROGRAMME || window.SAMPLE_PROGRAMME;
    if (!s.programme && builtin) {
      var r = readProgramme(builtin);
      if (r.programme) { s.programme = r.programme; s.isSample = !window.BUILTIN_PROGRAMME; }
    }
    return s;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast("Could not save to this phone. Back up from Settings."); }
  }

  // ---------- programme reading and checking ----------
  // Returns { programme, errors[], warnings[] }. programme is null when there are errors.
  function readProgramme(src) {
    var errors = [], warnings = [];
    if (!src || typeof src !== "object") return { programme: null, errors: ["This is not a programme file."], warnings: [] };
    if (src.formatVersion !== 1) errors.push("formatVersion must be 1.");
    if (!Array.isArray(src.weeks) || !src.weeks.length) errors.push("The programme needs at least one week.");
    var bar = typeof src.barWeightKg === "number" ? src.barWeightKg : 20;
    var out = { formatVersion: 1, name: String(src.name || "My programme"), barWeightKg: bar, weeks: [] };
    (src.weeks || []).forEach(function (w, wi) {
      var week = { week: wi + 1, label: w.label ? String(w.label) : "", sessions: [] };
      if (!Array.isArray(w.sessions) || !w.sessions.length) errors.push("Week " + (wi + 1) + " has no sessions.");
      (w.sessions || []).forEach(function (s, si) {
        var where = "Week " + (wi + 1) + ", session " + (si + 1);
        if (!FOCUS_NAMES[s.focus]) errors.push(where + ": focus must be squat, bench or deadlift.");
        var ses = { id: "w" + (wi + 1) + "s" + (si + 1), name: String(s.name || FOCUS_NAMES[s.focus] || "Session"), focus: s.focus, exercises: [] };
        if (!Array.isArray(s.exercises) || !s.exercises.length) errors.push(where + " has no exercises.");
        (s.exercises || []).forEach(function (x) {
          var xn = where + ", " + (x.name || "unnamed exercise");
          if (!x.name) errors.push(where + ": an exercise has no name.");
          if (["barbell", "dumbbell", "bodyweight"].indexOf(x.equipment) < 0) errors.push(xn + ": equipment must be barbell, dumbbell or bodyweight.");
          var ex = {
            name: String(x.name || ""), type: x.type === "main" ? "main" : "accessory", equipment: x.equipment,
            restSec: typeof x.restSec === "number" && x.restSec > 0 ? Math.round(x.restSec) : null,
            notes: x.notes ? String(x.notes) : "", sets: [], keepInShort: !!x.keepInShort,
            lift: FOCUS_NAMES[x.lift] ? x.lift : (x.type === "main" && FOCUS_NAMES[s.focus] ? s.focus : null)
          };
          if (x.lift != null && !FOCUS_NAMES[x.lift]) errors.push(xn + ": lift must be squat, bench or deadlift.");
          if (!Array.isArray(x.sets) || !x.sets.length) errors.push(xn + " has no sets.");
          (x.sets || []).forEach(function (t) {
            var n = t.count == null ? 1 : t.count;
            if (!(Number.isInteger(n) && n > 0 && n <= 20)) { errors.push(xn + ": count must be a whole number from 1 to 20."); n = 1; }
            if (!(Number.isInteger(t.reps) && t.reps > 0)) errors.push(xn + ": reps must be a whole number above 0.");
            var wkg = t.weightKg == null ? null : t.weightKg;
            if (x.equipment !== "bodyweight" && !(typeof wkg === "number" && wkg > 0)) errors.push(xn + ": every set needs weightKg.");
            if (typeof wkg === "number") {
              if (x.equipment === "barbell") {
                if (wkg > LIMITS.barbellMaxKg) warnings.push(xn + ": " + wkg + " kg is above the " + LIMITS.barbellMaxKg + " kg available.");
                if (wkg < bar) warnings.push(xn + ": " + wkg + " kg is lighter than the empty bar.");
                else if (Math.abs(((wkg - bar) / (2 * LIMITS.smallestPlateKg)) % 1) > 1e-6) warnings.push(xn + ": " + wkg + " kg cannot be loaded with " + LIMITS.smallestPlateKg + " kg plates.");
              }
              if (x.equipment === "dumbbell" && wkg > LIMITS.dumbbellMaxKgEach) warnings.push(xn + ": " + wkg + " kg is above the " + LIMITS.dumbbellMaxKgEach + " kg dumbbells.");
            }
            for (var i = 0; i < n; i++) ex.sets.push({ kind: t.kind === "warmup" ? "warmup" : "work", reps: t.reps, weightKg: wkg, amrap: !!t.amrap });
          });
          ses.exercises.push(ex);
        });
        week.sessions.push(ses);
      });
      out.weeks.push(week);
    });
    return { programme: errors.length ? null : out, errors: errors, warnings: warnings };
  }

  function allSessions() {
    var list = [];
    if (!state.programme) return list;
    state.programme.weeks.forEach(function (w) {
      w.sessions.forEach(function (s, i) { list.push({ week: w.week, label: w.label, day: i + 1, s: s }); });
    });
    return list;
  }
  function findSession(id) { return allSessions().filter(function (e) { return e.s.id === id; })[0] || null; }
  function nextSession() { return allSessions().filter(function (e) { return !state.logs[e.s.id]; })[0] || null; }

  // ---------- small helpers ----------
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function kg(v) { return v == null ? "" : String(Math.round(v * 100) / 100); }
  function clock(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function platesPerSide(total) {
    var bar = state.programme ? state.programme.barWeightKg : 20;
    var target = Math.round((total - bar) / 2 * 100), best = null;
    if (target < 0) return null;
    // Sizes in hundredths of a kg, with how many fit on one side of the bar.
    var sizes = ALL_PLATES.map(function (p) { return { p: p, c: Math.round(p * 100), n: Math.floor((state.settings.plateCounts[p] || 0) / 2) }; });
    (function search(i, left, used) {
      if (left === 0) { if (!best || used.length < best.length) best = used.slice(); return; }
      if (i >= sizes.length || (best && used.length >= best.length)) return;
      var z = sizes[i], max = Math.min(z.n, Math.floor(left / z.c));
      for (var k = max; k >= 0; k--) {
        for (var j = 0; j < k; j++) used.push(z.p);
        search(i + 1, left - k * z.c, used);
        used.length -= k;
      }
    })(0, target, []);
    if (best) return { plates: best, exact: true };
    var near = [], rest = target;
    sizes.forEach(function (z) { for (var k = 0; k < z.n && rest >= z.c; k++) { near.push(z.p); rest -= z.c; } });
    return { plates: near, exact: false };
  }
  function barHtml(total, small) {
    var r = platesPerSide(total);
    if (!r) return "";
    var p = r.plates.map(function (v) { return '<span class="plate k' + String(v).replace(".", "_") + '">' + v + "</span>"; }).join("");
    var text = r.plates.length ? "<b>" + r.plates.join(" + ") + "</b> each side" : "Empty bar";
    if (!r.exact) text += " (closest with your plates, not exact)";
    return '<div class="bar' + (small ? " small" : "") + '" aria-hidden="true"><span class="shaft"></span><span class="collar"></span><span class="sleeve">' + p + '</span><span class="end"></span></div><p class="perside">' + text + "</p>";
  }
  function setSummary(ex) {
    var work = ex.sets.filter(function (t) { return t.kind === "work"; });
    if (!work.length) work = ex.sets;
    var top = work.reduce(function (a, b) { return (b.weightKg || 0) > (a.weightKg || 0) ? b : a; });
    return work.length + " × " + top.reps + (top.weightKg != null ? " at " + kg(top.weightKg) + " kg" : "");
  }
  function topSet(ses) {
    var main = ses.exercises.filter(function (x) { return x.type === "main"; })[0] || ses.exercises[0];
    var work = main.sets.filter(function (t) { return t.kind === "work"; });
    if (!work.length) work = main.sets;
    return { ex: main, set: work.reduce(function (a, b) { return (b.weightKg || 0) > (a.weightKg || 0) ? b : a; }), count: work.length };
  }
  var toastT;
  function toast(text) {
    var t = $("toast"); t.textContent = text; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2600);
  }

  // ---------- bodyweight ----------
  // Weights and the goal are entered on the phone and stored only there.
  function dayKey(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dayNum(key) { var p = key.split("-"); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 86400000); }
  function niceDay(key) { var p = key.split("-"); return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
  function one(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function weighIns() { return Object.keys(state.weights).sort().map(function (k) { return { key: k, kg: state.weights[k] }; }); }

  // Straight-line trend over the last 21 days; needs 3 entries spread across at least a week.
  function trend(list) {
    if (!list.length) return null;
    var end = dayNum(list[list.length - 1].key);
    var pts = list.map(function (w) { return { x: dayNum(w.key) - end, y: w.kg }; }).filter(function (p) { return p.x >= -21; });
    if (pts.length < 3 || -pts[0].x < 7) return null;
    var n = pts.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
    pts.forEach(function (p) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; });
    var slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    return { perWeek: slope * 7, perDay: slope, now: (sy - slope * sx) / n };
  }

  function weightCard() {
    var list = weighIns(), last = list[list.length - 1], g = state.goal, lines = [], warn = "";
    var t = trend(list);
    if (last && g.kg) {
      var gap = last.kg - g.kg;
      var left = g.date ? dayNum(g.date) - dayNum(dayKey(new Date())) : null;
      if (gap <= 0) lines.push("At or under your " + kg(g.kg) + " kg target.");
      else {
        var text = one(gap) + " kg to go to " + kg(g.kg) + " kg";
        if (left > 0) text += ", " + left + (left === 1 ? " day" : " days") + " left";
        else if (left === 0) text += ", and today is the day";
        else if (left < 0) text += ". Your target date has passed";
        lines.push(text + ".");
        if (left >= 7) lines.push("That needs about " + one(gap / (left / 7)) + " kg a week.");
        if (left >= 0 && gap / Math.max(left / 7, 1) > 1) warn = "That is faster than is sensible to lose through food. Ask the organiser about moving up a class, or speak to a doctor.";
      }
      if (t && left > 0) {
        var onDay = t.now + t.perDay * (dayNum(g.date) - dayNum(last.key));
        lines.push(onDay <= g.kg + 0.05 ? "On track at your recent pace." : "Behind: at your recent pace you would be about " + one(onDay) + " kg on the day.");
      }
    }
    if (t) {
      lines.push("Recent pace: " + (Math.abs(t.perWeek) < 0.1 ? "holding steady." : (t.perWeek < 0 ? "losing " : "gaining ") + one(Math.abs(t.perWeek)) + " kg a week."));
      if (t.perWeek < -1 && !warn) warn = "Losing more than about 1 kg a week tends to cost strength.";
    } else if (last) lines.push("Your pace appears after a week of entries.");
    if (!last) lines.push("Log your weight to start tracking it.");
    return '<section class="bw"><div class="bwh"><div><h3>Bodyweight</h3>' +
      (last ? '<p class="bwn">' + one(last.kg) + "<small>kg</small> <span>" + (last.key === dayKey(new Date()) ? "today" : niceDay(last.key)) + "</span></p>" : "") +
      '</div><button class="btn pri" data-act="bw-open">Log weight</button></div>' +
      lines.map(function (l) { return "<p>" + l + "</p>"; }).join("") + (warn ? '<p class="bww">' + warn + "</p>" : "") +
      (g.kg ? "" : '<button class="link" data-tab="settings">Set a target weight and date in Settings</button>') + "</section>";
  }

  function openWeightSheet() {
    var list = weighIns(), today = dayKey(new Date());
    var start = state.weights[today] || (list.length ? list[list.length - 1].kg : "");
    var sh = $("sheet"); sh.hidden = false;
    sh.innerHTML = '<div class="panel" role="dialog" aria-label="Log weight"><h3>Log weight</h3><p class="lab">Today, in kg. Weigh at the same time of day if you can.</p>' +
      '<input class="num" id="bwInput" type="number" inputmode="decimal" step="0.1" min="40" max="250" value="' + start + '" aria-label="Bodyweight in kg">' +
      '<div class="acts"><button class="btn" data-act="sh-cancel">Cancel</button><button class="btn pri" data-act="bw-save">Save weight</button></div></div>';
  }

  function goalSettings() {
    var recent = weighIns().reverse().slice(0, 7);
    return '<div class="field"><h3>Bodyweight target</h3><p>Stored only on this phone.</p>' +
      '<label class="lab2">Target weight (kg)<input class="num" id="goalKg" type="number" inputmode="decimal" step="0.5" value="' + (state.goal.kg || "") + '"></label>' +
      '<label class="lab2">Target date<input class="num" id="goalDate" type="date" value="' + (state.goal.date || "") + '"></label>' +
      '<button class="btn pri" data-act="goal-save">Save target</button>' +
      (recent.length ? '<p style="margin-top:10px">Recent entries</p>' + recent.map(function (w) {
        return '<div class="prow"><span>' + one(w.kg) + " kg</span><div>" + niceDay(w.key) + ' <button class="link" data-act="bw-del" data-key="' + w.key + '">Remove</button></div></div>';
      }).join("") : "") + "</div>";
  }

  // ---------- shorter sessions ----------
  // "short": main lift, the other competition lift less one work set, and the grip hold.
  // "main": the main lift only. Set positions never change, so logged sets stay matched.
  var MODES = { full: "Full", short: "Short session", main: "Main lift only" };
  function inMode(ses, mode, ei, si) {
    var x = ses.exercises[ei];
    if (!mode || mode === "full" || x.type === "main") return true;
    if (mode === "main") return false;
    if (x.keepInShort || x.name === "Rack hold") return true;   // name check covers programmes loaded before keepInShort
    if (!x.lift) return false;
    var work = [];
    x.sets.forEach(function (t, i) { if (t.kind === "work") work.push(i); });
    return work.length < 2 || si !== work[work.length - 1];
  }
  // Light warm-ups get a short rest. The last warm-up before the work sets keeps the full rest.
  var WARMUP_REST = 90;
  function restAfter(ses, ei, si) {
    var x = ses.exercises[ei], next = x.sets[si + 1];
    var full = x.restSec || (x.type === "main" ? state.settings.restMain : state.settings.restAccessory);
    return x.sets[si].kind === "warmup" && next && next.kind === "warmup" ? Math.min(full, WARMUP_REST) : full;
  }
  // Rough length: each set's rest plus about 40 seconds of lifting.
  function minutes(ses, mode) {
    var total = 0, last = 0;
    ses.exercises.forEach(function (x, ei) {
      x.sets.forEach(function (t, si) {
        if (!inMode(ses, mode, ei, si)) return;
        last = restAfter(ses, ei, si);
        total += last + 40;
      });
    });
    return Math.round((total - last) / 300) * 5;
  }

  // ---------- session actions ----------
  function startSession(id, mode) {
    state.active = { sessionId: id, mode: MODES[mode] ? mode : "full", startedAt: Date.now(), sets: {}, rest: null };
    picked = null; save(); keepAwake(); render(); window.scrollTo(0, 0);
  }
  function current(ei, si) {
    var ses = findSession(state.active.sessionId).s, plan = ses.exercises[ei].sets[si];
    var rec = state.active.sets[ei + "-" + si];
    return { plan: plan, ex: ses.exercises[ei], weightKg: rec && rec.weightKg !== undefined ? rec.weightKg : plan.weightKg, reps: rec && rec.reps !== undefined ? rec.reps : plan.reps, done: !!(rec && rec.done) };
  }
  function toggleSet(ei, si) {
    var c = current(ei, si), k = ei + "-" + si;
    if (c.done) { state.active.sets[k].done = false; save(); render(); return; }
    state.active.sets[k] = { weightKg: c.weightKg, reps: c.reps, done: true, at: Date.now() };
    var ses = findSession(state.active.sessionId).s;
    var remaining = 0;
    ses.exercises.forEach(function (x, a) { x.sets.forEach(function (t, b) { if (inMode(ses, state.active.mode, a, b) && !(state.active.sets[a + "-" + b] || {}).done) remaining++; }); });
    if (remaining) {
      var secs = restAfter(ses, ei, si);
      state.active.rest = { endsAt: Date.now() + secs * 1000, total: secs, after: c.ex.name, rung: false };
    } else { state.active.rest = null; toast("All sets done. Tap Finish to save."); }
    save(); render();
  }
  function finishSession() {
    var a = state.active, ses = findSession(a.sessionId).s, total = 0, done = 0;
    ses.exercises.forEach(function (x, ei) { x.sets.forEach(function (t, si) { if (!inMode(ses, a.mode, ei, si)) return; total++; if ((a.sets[ei + "-" + si] || {}).done) done++; }); });
    if (done < total && !confirm("Finish with " + (total - done) + " of " + total + " sets not ticked?")) return;
    var sh = $("sheet"); sh.hidden = false; editing = null;
    sh.innerHTML = '<div class="panel" role="dialog" aria-label="How did the session feel"><h3>How did that feel?</h3><p class="lab">Saved with the session, so the plan can be adjusted.</p>' +
      [["easy", "Too easy"], ["right", "About right"], ["hard", "Too hard"]].map(function (f) { return '<button class="btn feel" data-act="feel" data-v="' + f[0] + '">' + f[1] + "</button>"; }).join("") +
      '<div class="acts"><button class="btn" data-act="sh-cancel">Back to session</button></div></div>';
  }
  function completeSession(feel) {
    var a = state.active;
    state.logs[a.sessionId] = { startedAt: a.startedAt, finishedAt: Date.now(), sets: a.sets, feel: feel, mode: a.mode || "full" };
    state.active = null; save(); releaseAwake(); $("sheet").hidden = true;
    tab = "history"; render(); window.scrollTo(0, 0); toast("Session saved");
  }
  var FEEL = { easy: "Too easy", right: "About right", hard: "Too hard" };
  function summaryText() {
    var ids = Object.keys(state.logs).sort(function (a, b) { return state.logs[a].finishedAt - state.logs[b].finishedAt; });
    var out = ["Lift Log summary, " + state.programme.name];
    ids.forEach(function (id) {
      var e = findSession(id), log = state.logs[id]; if (!e) return;
      out.push("");
      out.push("Week " + e.week + ", " + e.s.name + ", " + new Date(log.finishedAt).toLocaleDateString("en-GB") + ", " + Math.round((log.finishedAt - log.startedAt) / 60000) + " min, felt: " + (FEEL[log.feel] || "not rated") + (log.mode && log.mode !== "full" ? ", " + MODES[log.mode].toLowerCase() : ""));
      e.s.exercises.forEach(function (x, ei) {
        var done = [], missed = 0, changed = false, left = 0;
        x.sets.forEach(function (t, si) {
          if (!inMode(e.s, log.mode, ei, si)) { left++; return; }
          var r = log.sets[ei + "-" + si];
          if (!r || !r.done) { missed++; return; }
          if (r.weightKg !== t.weightKg || r.reps !== t.reps) changed = true;
          done.push((r.weightKg != null ? kg(r.weightKg) + "x" : "") + r.reps);
        });
        if (left === x.sets.length) { out.push("- " + x.name + ": left out"); return; }
        out.push("- " + x.name + ": " + (done.join(", ") || "none done") + (left ? " (" + left + " left out)" : "") + (missed ? " (" + missed + " sets not done)" : "") + (changed ? " (differs from plan)" : ""));
      });
    });
    var w = weighIns().slice(-14);
    if (w.length) {
      out.push("");
      out.push("Bodyweight" + (state.goal.kg ? " (target " + kg(state.goal.kg) + " kg" + (state.goal.date ? " by " + niceDay(state.goal.date) : "") + ")" : "") + ":");
      out.push(w.map(function (x) { return niceDay(x.key) + " " + one(x.kg); }).join(", "));
    }
    return out.join("\n");
  }
  function discardSession() {
    if (!confirm("Discard this session? Ticked sets will not be saved.")) return;
    state.active = null; save(); releaseAwake(); render();
  }

  // ---------- timers ----------
  var wake = null;
  function keepAwake() {
    if (navigator.wakeLock && !wake) navigator.wakeLock.request("screen").then(function (w) { wake = w; w.addEventListener("release", function () { wake = null; }); }).catch(function () {});
  }
  function releaseAwake() { if (wake) { wake.release(); wake = null; } }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && state.active) { keepAwake(); tick(); } });

  var audio;
  function beep() {
    if (navigator.vibrate) navigator.vibrate([350, 150, 350]);
    if (!state.settings.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28].forEach(function (d) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.25, audio.currentTime + d);
        g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.22);
        o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.24);
      });
    } catch (e) { /* no sound available */ }
  }
  function tick() {
    var a = state.active;
    var c = $("sessionClock");
    if (a && c) c.textContent = clock((Date.now() - a.startedAt) / 1000);
    var dock = $("rest");
    if (!a || !a.rest) { if (!dock.hidden) { dock.hidden = true; document.body.classList.remove("resting"); } return; }
    var left = (a.rest.endsAt - Date.now()) / 1000;
    if (left <= 0 && !a.rest.rung) { a.rest.rung = true; save(); beep(); }
    if (left < -90) { a.rest = null; save(); tick(); return; }
    if (dock.hidden || dock.dataset.over !== String(left <= 0)) renderRest();
    var t = $("restT"), bar = $("restBar");
    if (t) t.textContent = left > 0 ? clock(Math.ceil(left)) : "Go";
    if (bar) bar.style.transform = "scaleX(" + Math.max(0, Math.min(1, left / a.rest.total)) + ")";
  }
  function renderRest() {
    var a = state.active, dock = $("rest"), over = a.rest.endsAt <= Date.now();
    dock.hidden = false; dock.dataset.over = String(over); dock.className = over ? "over" : "";
    document.body.classList.add("resting");
    dock.innerHTML = '<div class="prog"><i id="restBar"></i></div><div class="in"><div><span class="lbl">' +
      (over ? "Rest over" : "Rest after " + esc(a.rest.after)) + '</span><span class="t" id="restT"></span></div><div class="ctl">' +
      (over ? "" : '<button data-act="rest-less" aria-label="15 seconds less">−15</button><button data-act="rest-more" aria-label="15 seconds more">+15</button>') +
      '<button class="skip" data-act="rest-skip">' + (over ? "Dismiss" : "Skip") + "</button></div></div>";
  }
  setInterval(tick, 250);

  // ---------- views ----------
  function render() {
    var a = state.active, ses = a ? findSession(a.sessionId) : null;
    if (a && !ses) { state.active = a = null; save(); }
    document.body.dataset.focus = a ? ses.s.focus : "";
    $("top").innerHTML = '<div class="topin">' + (a
      ? '<div class="clock"><small>' + esc(ses.s.name) + (a.mode && a.mode !== "full" ? ", " + MODES[a.mode].toLowerCase() : "") + '</small><span id="sessionClock">0:00</span></div><button class="btn-finish" data-act="finish">Finish session</button>'
      : "<h1>Lift Log</h1>") + "</div>";
    var tabs = [["today", a ? "Session" : "Today"], ["programme", "Programme"], ["history", "History"], ["settings", "Settings"]];
    $("nav").innerHTML = '<div class="in">' + tabs.map(function (t) {
      return '<button data-tab="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : "") + ">" + t[1] + "</button>";
    }).join("") + "</div>";
    $("view").innerHTML = tab === "today" ? (a ? viewActive(ses) : viewToday()) : tab === "programme" ? viewProgramme() : tab === "history" ? viewHistory() : viewSettings();
    tick();
  }

  function sampleBanner() {
    return state.isSample ? '<p class="banner">This is a placeholder programme, not a real plan. Load yours in Settings.</p>' : "";
  }

  function viewToday() {
    if (!state.programme) return '<div class="empty"><h2>No programme loaded</h2><p>Load a programme file in Settings to see your sessions here.</p></div>';
    var e = picked ? findSession(picked) : nextSession();
    if (!e) return weightCard() + '<div class="empty"><h2>Programme complete</h2><p>Every session is logged. Load the next programme in Settings, or pick a session in Programme to repeat it.</p></div>';
    var s = e.s, t = topSet(s), redo = !!state.logs[s.id];
    return sampleBanner() + '<div data-focus="' + s.focus + '"><section class="hero">' +
      '<p class="when">' + (picked ? "Chosen session" : "Next session") + ", week " + e.week + " day " + e.day + (redo ? " (already logged)" : "") + "</p>" +
      "<h2>" + esc(t.ex.name) + "</h2>" +
      '<p class="top">' + t.count + " × " + t.set.reps + (t.set.weightKg != null ? " at <b>" + kg(t.set.weightKg) + " kg</b>" : "") + "</p>" +
      (t.ex.equipment === "barbell" && t.set.weightKg != null ? barHtml(t.set.weightKg) : "") +
      '<button class="start" data-act="start" data-id="' + s.id + '">Start session</button>' +
      '<p class="tight">Short of time?</p><div class="alt">' + ["short", "main"].map(function (m) {
        return '<button data-act="start" data-id="' + s.id + '" data-mode="' + m + '">' + (m === "short" ? "Short" : "Main lift only") + "<span>about " + minutes(s, m) + " min</span></button>";
      }).join("") + "</div></section>" + weightCard() +
      '<section class="sec"><h3>' + esc(s.name) + '</h3><ul class="plan">' + s.exercises.map(function (x) {
        return "<li><span>" + esc(x.name) + '</span><span class="sum">' + setSummary(x) + "</span></li>";
      }).join("") + "</ul></section></div>";
  }

  function viewActive(e) {
    var a = state.active, nextFound = false;
    var html = e.s.exercises.map(function (x, ei) {
      var nextLoad = null, warm = 0, work = 0;
      if (!x.sets.some(function (t, si) { return inMode(e.s, a.mode, ei, si); })) return "";
      var rows = x.sets.map(function (t, si) {
        if (!inMode(e.s, a.mode, ei, si)) return "";
        var c = current(ei, si), isNext = !c.done && !nextFound;
        if (isNext) nextFound = true;
        if (!c.done && nextLoad === null) nextLoad = c.weightKg;
        var label = t.kind === "warmup" ? '<span class="n w">W' + (++warm) + "</span>" : '<span class="n">' + (++work) + "</span>";
        var changed = c.weightKg !== t.weightKg || c.reps !== t.reps;
        var unit = x.equipment === "dumbbell" ? "kg each" : "kg";
        return '<li class="set' + (c.done ? " done" : "") + (isNext ? " next" : "") + '">' + label +
          '<button class="load" data-act="edit" data-e="' + ei + '" data-s="' + si + '" aria-label="Change weight or reps">' +
          (c.weightKg != null ? '<span class="kg">' + kg(c.weightKg) + "<small>" + unit + '</small></span><span class="x">× ' + c.reps + (t.amrap ? "+" : "") + "</span>"
            : '<span class="kg">' + c.reps + (t.amrap ? "+" : "") + "<small>reps</small></span>") +
          (changed ? '<span class="chg">Plan was ' + (t.weightKg != null ? kg(t.weightKg) + " kg × " : "") + t.reps + "</span>" : (t.amrap ? '<span class="tag">As many reps as possible</span>' : "")) +
          '</button><button class="tick" data-act="tick" data-e="' + ei + '" data-s="' + si + '" aria-pressed="' + c.done + '" aria-label="' + (c.done ? "Set done, tap to undo" : "Mark set done") + '"><svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg></button></li>';
      }).join("");
      return '<section class="ex ' + x.type + '"><div class="exh"><h3>' + esc(x.name) + "</h3>" + (x.notes ? '<p class="note">' + esc(x.notes) + "</p>" : "") + "</div>" +
        (x.equipment === "barbell" && nextLoad != null ? '<div class="exbar">' + barHtml(nextLoad, x.type !== "main") + "</div>" : "") +
        '<ul class="sets">' + rows + "</ul></section>";
    }).join("");
    return html + '<p style="margin-top:22px"><button class="btn danger" data-act="discard">Discard session</button></p>';
  }

  function viewProgramme() {
    if (!state.programme) return '<div class="empty"><h2>No programme loaded</h2><p>Load a programme file in Settings.</p></div>';
    var nx = nextSession();
    return sampleBanner() + '<section class="sec"><h3>' + esc(state.programme.name) + "</h3></section>" + state.programme.weeks.map(function (w) {
      return '<section class="week"><h3>Week ' + w.week + (w.label ? ", " + esc(w.label) : "") + "</h3>" + w.sessions.map(function (s) {
        var done = !!state.logs[s.id], isNext = nx && nx.s.id === s.id, t = topSet(s);
        return '<button class="row" data-focus="' + s.focus + '" data-act="pick" data-id="' + s.id + '"><span class="ti"><b>' + esc(s.name) + "</b><span>" + esc(t.ex.name) + " " + setSummary(t.ex) + '</span></span><span class="st' + (done ? " done" : isNext ? " next" : "") + '">' + (done ? "Done" : isNext ? "Next up" : "") + "</span></button>";
      }).join("") + "</section>";
    }).join("");
  }

  function logStats(id) {
    var log = state.logs[id], e = findSession(id), vol = 0, done = 0, bests = {};
    if (!e) return null;
    e.s.exercises.forEach(function (x, ei) {
      x.sets.forEach(function (t, si) {
        var r = log.sets[ei + "-" + si];
        if (!r || !r.done) return;
        done++;
        if (r.weightKg != null) vol += r.weightKg * r.reps * (x.equipment === "dumbbell" ? 2 : 1);
        var lift = x.lift || (x.type === "main" ? e.s.focus : null);
        if (lift && t.kind === "work" && r.weightKg != null && (!bests[lift] || r.weightKg > bests[lift].weightKg)) bests[lift] = { weightKg: r.weightKg, reps: r.reps };
      });
    });
    return { e: e, vol: vol, done: done, bests: bests, feel: log.feel, mode: log.mode, mins: Math.round((log.finishedAt - log.startedAt) / 60000) };
  }

  function viewHistory() {
    var ids = Object.keys(state.logs).sort(function (a, b) { return state.logs[b].finishedAt - state.logs[a].finishedAt; });
    var stats = ids.map(logStats).filter(Boolean);
    if (!stats.length) return '<div class="empty"><h2>Nothing logged yet</h2><p>Finished sessions appear here, with your heaviest set for each main lift.</p></div>';
    var tiles = ["squat", "bench", "deadlift"].map(function (f) {
      var mine = stats.filter(function (s) { return s.bests[f]; }).map(function (s) { return { best: s.bests[f] }; });
      var latest = mine[0], first = mine[mine.length - 1];
      var diff = latest && first && latest !== first ? latest.best.weightKg - first.best.weightKg : 0;
      return '<div class="lift" data-focus="' + f + '"><span>' + FOCUS_NAMES[f] + "</span><b>" + (latest ? kg(latest.best.weightKg) : "–") + "</b><em>" +
        (latest ? "kg × " + latest.best.reps + (diff ? ", " + (diff > 0 ? "up " : "down ") + kg(Math.abs(diff)) : "") : "not logged") + "</em></div>";
    }).join("");
    return '<section class="sec"><h3>Latest heaviest set</h3><div class="lifts">' + tiles + '</div></section><section class="sec"><h3>Sessions</h3><p style="margin-bottom:6px"><button class="btn" data-act="copy">Copy summary to share</button></p>' + stats.map(function (s, i) {
      var d = new Date(state.logs[ids[i]].finishedAt);
      return '<div class="row" data-focus="' + s.e.s.focus + '"><span class="ti"><b>' + esc(s.e.s.name) + "</b><span>Week " + s.e.week + ", " +
        d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + (s.feel ? ", " + FEEL[s.feel].toLowerCase() : "") + (s.mode && s.mode !== "full" ? ", " + MODES[s.mode].toLowerCase() : "") + '</span></span><span class="st">' + s.mins + " min<br>" + s.done + " sets<br>" + Math.round(s.vol).toLocaleString("en-GB") + " kg</span></div>";
    }).join("") + "</section>";
  }

  function stepperHtml(key, label, value) {
    return '<div class="field"><h3>' + label + '</h3><div class="stepper"><button data-act="rest-set" data-key="' + key + '" data-d="-15" aria-label="Less">−</button><output>' + clock(value) + '</output><button data-act="rest-set" data-key="' + key + '" data-d="15" aria-label="More">+</button></div></div>';
  }
  function viewSettings() {
    return '<div class="field"><h3>Programme</h3><p>' + (state.programme ? "Loaded: " + esc(state.programme.name) : "None loaded") + ". An updated version with the same name keeps your logged sessions. A differently named programme starts fresh.</p>" +
      (importMsg || "") +
      '<textarea id="paste" placeholder="Paste programme text here" aria-label="Programme text"></textarea>' +
      '<button class="btn pri" data-act="import-paste">Load pasted programme</button><label class="btn">Choose a file<input type="file" id="file" accept=".json,application/json" hidden></label></div>' +
      stepperHtml("restMain", "Rest after main lift sets", state.settings.restMain) +
      stepperHtml("restAccessory", "Rest after accessory sets", state.settings.restAccessory) +
      '<p style="color:var(--dust);font-size:15px;margin-top:8px">A programme can set its own rest per exercise, which overrides these. Warm-ups rest for 90 seconds, except the last one before your work sets.</p>' +
      '<div class="field"><h3>Plates you own</h3><p>Total number of each size. The loading guide only suggests what these can build.</p>' +
      ALL_PLATES.map(function (p) { return '<div class="stepper pl"><span>' + p + ' kg</span><button data-act="plate" data-p="' + p + '" data-d="-2" aria-label="Fewer ' + p + ' kg plates">−</button><output>' + (state.settings.plateCounts[p] || 0) + '</output><button data-act="plate" data-p="' + p + '" data-d="2" aria-label="More ' + p + ' kg plates">+</button></div>'; }).join("") + "</div>" +
      goalSettings() +
      '<div class="field"><h3>Rest timer sound</h3><p>Beeps and vibrates when rest ends.</p><button class="btn" data-act="sound">' + (state.settings.sound ? "Sound is on" : "Sound is off") + "</button></div>" +
      '<div class="field"><h3>Backup</h3><p>Your log is stored only on this phone. Save a backup file now and then.</p><button class="btn pri" data-act="backup">Save backup file</button><label class="btn">Restore from backup<input type="file" id="restore" accept=".json,application/json" hidden></label></div>' +
      '<div class="field"><h3>App version ' + APP_VERSION + '</h3><p>If a change has not appeared, fetch the latest version. Needs a connection. Your log and settings are kept.</p><button class="btn" data-act="update">Get latest version</button></div>' +
      '<div class="field"><h3>Start again</h3><p>Removes the programme and every logged session from this phone.</p><button class="btn danger" data-act="wipe">Delete everything</button></div>';
  }

  // ---------- importing ----------
  function importText(text) {
    var data;
    try { data = JSON.parse(text); }
    catch (e) { importMsg = '<p class="msg bad">That text is not valid programme data. Copy the whole block, from the first { to the last }.</p>'; render(); return; }
    var r = readProgramme(data);
    if (!r.programme) { importMsg = '<p class="msg bad">Not loaded. Fix these and try again:\n' + esc(r.errors.slice(0, 12).join("\n")) + "</p>"; render(); return; }
    if (state.active && !confirm("A session is in progress and will be discarded. Load anyway?")) return;
    var same = state.programme && !state.isSample && state.programme.name === r.programme.name, kept = {};
    if (same) {
      var ids = {}; r.programme.weeks.forEach(function (w) { w.sessions.forEach(function (x) { ids[x.id] = 1; }); });
      Object.keys(state.logs).forEach(function (id) { if (ids[id]) kept[id] = state.logs[id]; });
    } else if (Object.keys(state.logs).length && !confirm("Load \"" + r.programme.name + "\"? It has a different name, so your progress through the current programme will be cleared.")) return;
    state.programme = r.programme; state.isSample = false; state.logs = kept; state.active = null; picked = null;
    save();
    importMsg = '<p class="msg">Loaded "' + esc(r.programme.name) + '": ' + r.programme.weeks.length + " weeks." + (same ? " Kept " + Object.keys(kept).length + " logged sessions." : "") +
      (r.warnings.length ? "\nCheck these:\n" + esc(r.warnings.slice(0, 12).join("\n")) : "") + "</p>";
    render();
  }
  function readFile(input, cb) {
    var f = input.files && input.files[0]; if (!f) return;
    var rd = new FileReader(); rd.onload = function () { cb(String(rd.result)); }; rd.readAsText(f);
  }

  // ---------- edit sheet ----------
  var editing = null;
  function openSheet(ei, si) {
    var c = current(ei, si);
    editing = { ei: ei, si: si, weightKg: c.weightKg, reps: c.reps, step: c.ex.equipment === "barbell" ? 2.5 : 1, name: c.ex.name };
    drawSheet();
  }
  function drawSheet() {
    var e = editing, sh = $("sheet");
    sh.hidden = false;
    sh.innerHTML = '<div class="panel" role="dialog" aria-label="Change set"><h3>' + esc(e.name) + "</h3>" +
      (e.weightKg != null ? '<p class="lab">Weight (kg)</p><div class="stepper"><button data-act="sh" data-f="weightKg" data-d="-' + e.step + '">−</button><output>' + kg(e.weightKg) + '</output><button data-act="sh" data-f="weightKg" data-d="' + e.step + '">+</button></div>' : "") +
      '<p class="lab">Reps</p><div class="stepper"><button data-act="sh" data-f="reps" data-d="-1">−</button><output>' + e.reps + '</output><button data-act="sh" data-f="reps" data-d="1">+</button></div>' +
      '<div class="acts"><button class="btn" data-act="sh-cancel">Cancel</button><button class="btn pri" data-act="sh-save">Save change</button></div></div>';
  }

  // ---------- events ----------
  document.addEventListener("click", function (ev) {
    if (ev.target.id === "sheet") { $("sheet").hidden = true; return; }
    var b = ev.target.closest("[data-tab],[data-act]"); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; importMsg = null; render(); window.scrollTo(0, 0); return; }
    var act = b.dataset.act, a = state.active, ei = +b.dataset.e, si = +b.dataset.s;
    if (act === "start") startSession(b.dataset.id, b.dataset.mode);
    else if (act === "pick") {
      if (a) { toast("Finish the current session first"); return; }
      picked = b.dataset.id; tab = "today"; render(); window.scrollTo(0, 0);
    }
    else if (act === "tick") toggleSet(ei, si);
    else if (act === "edit") openSheet(ei, si);
    else if (act === "finish") finishSession();
    else if (act === "discard") discardSession();
    else if (act === "rest-skip") { a.rest = null; save(); tick(); }
    else if (act === "rest-more" || act === "rest-less") {
      var d = act === "rest-more" ? 15 : -15;
      a.rest.endsAt += d * 1000; a.rest.total = Math.max(15, a.rest.total + d); save(); tick();
    }
    else if (act === "sh") {
      var f = b.dataset.f, v = editing[f] + parseFloat(b.dataset.d);
      editing[f] = f === "reps" ? Math.max(0, v) : Math.max(0, Math.round(v * 100) / 100); drawSheet();
    }
    else if (act === "sh-cancel") $("sheet").hidden = true;
    else if (act === "bw-open") openWeightSheet();
    else if (act === "bw-save") {
      var v = parseFloat($("bwInput").value);
      if (!(v >= 40 && v <= 250)) { toast("Enter a weight between 40 and 250 kg"); return; }
      state.weights[dayKey(new Date())] = Math.round(v * 10) / 10; $("sheet").hidden = true; save(); render(); toast("Weight saved");
    }
    else if (act === "bw-del") { if (confirm("Remove this weight entry?")) { delete state.weights[b.dataset.key]; save(); render(); } }
    else if (act === "goal-save") {
      var gk = parseFloat($("goalKg").value);
      if ($("goalKg").value && !(gk >= 40 && gk <= 250)) { toast("Enter a target between 40 and 250 kg"); return; }
      state.goal = { kg: gk || null, date: $("goalDate").value || null }; save(); render(); toast("Target saved");
    }
    else if (act === "feel") completeSession(b.dataset.v);
    else if (act === "copy") {
      var text = summaryText();
      var done = function () { toast("Summary copied"); };
      var manual = function () { var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("Could not copy"); } ta.remove(); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, manual); else manual();
    }
    else if (act === "sh-save") {
      var k = editing.ei + "-" + editing.si, rec = a.sets[k] || { done: false };
      rec.weightKg = editing.weightKg; rec.reps = editing.reps; a.sets[k] = rec;
      $("sheet").hidden = true; save(); render();
    }
    else if (act === "rest-set") {
      var key = b.dataset.key; state.settings[key] = Math.min(600, Math.max(15, state.settings[key] + (+b.dataset.d))); save(); render();
    }
    else if (act === "plate") {
      var pc = state.settings.plateCounts;
      pc[b.dataset.p] = Math.min(20, Math.max(0, (pc[b.dataset.p] || 0) + (+b.dataset.d)));
      save(); render();
    }
    else if (act === "update") {
      if (!navigator.onLine) { toast("No connection. Try again with a signal."); return; }
      toast("Fetching the latest version");
      var wipe = window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve();
      var unreg = navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : Promise.resolve();
      Promise.all([wipe, unreg]).catch(function () {}).then(function () { location.replace(location.pathname + "?v=" + Date.now()); });
    }
    else if (act === "sound") { state.settings.sound = !state.settings.sound; save(); render(); if (state.settings.sound) beep(); }
    else if (act === "import-paste") importText($("paste").value);
    else if (act === "backup") {
      var blob = new Blob([JSON.stringify(state, null, 1)], { type: "application/json" });
      var link = document.createElement("a"); link.href = URL.createObjectURL(blob);
      link.download = "lift-log-backup-" + new Date().toISOString().slice(0, 10) + ".json"; link.click();
      toast("Backup file saved");
    }
    else if (act === "wipe") {
      if (confirm("Delete the programme and all logged sessions from this phone?")) { localStorage.removeItem(KEY); state = load(); picked = null; tab = "today"; render(); }
    }
  });
  document.addEventListener("change", function (ev) {
    if (ev.target.id === "file") readFile(ev.target, importText);
    if (ev.target.id === "restore") readFile(ev.target, function (text) {
      try {
        var d = JSON.parse(text);
        if (!d || typeof d.logs !== "object" || !d.settings) throw new Error("not a backup");
        if (!confirm("Replace everything on this phone with this backup?")) return;
        localStorage.setItem(KEY, JSON.stringify(d)); state = load(); render(); toast("Backup restored");
      } catch (e) { toast("That file is not a Lift Log backup"); }
    });
  });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () {});
  if (state.active) keepAwake();
  render();
})();
