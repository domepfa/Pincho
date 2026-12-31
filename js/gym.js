/* js/gym.js — Gym-Tab: Plan-Editor, Freestyle/Plan-Ausführung (Phasenmaschine, Timer), Supersätze, Pausen-Bildschirm, Maschinen-Notiz */
/* Kompakte Satz-Anzeige fürs Verlauf: geplante Einträge (fester Wert für
   alle Sätze) und Freestyle-Einträge (jeder Satz einzeln erfasst) sehen
   unterschiedlich aus, laufen aber in derselben Liste zusammen. */
function fbExerciseSetsText(ex) {
  if (Array.isArray(ex.sets)) {
    return ex.sets.map((s) => {
      const suffix = setUnitSuffix(ex.exerciseId, s);
      const note = s.note ? ` (${s.note})` : '';
      return (s.weight !== '' && s.weight != null ? `${s.weight}kg×${s.reps}${suffix}` : `${s.reps}${suffix}`) + note;
    }).join(', ');
  }
  const suffix = exerciseIsHold(ex.exerciseId) ? 's' : '';
  return `${ex.sets}×${ex.reps}${suffix}${ex.weight ? ' @ ' + ex.weight + 'kg' : ''}`;
}

function renderLogBuilderPanel() {
  const holder = document.getElementById('log-builder-panel');
  if (!holder) return;
  // Wechsel zwischen den Unter-Modi (Plan/Freestyle/...) läuft nicht über
  // render() — ohne das blieb der "▶ STARTEN"-Button vom Plan-Tab z. B. im
  // Freestyle stehen. Der jeweilige Modus zeigt ihn/die Leiste selbst wieder.
  hideFabStart();
  hideFsDock();

  if (fsRecap) {
    holder.innerHTML = `
      <div class="fs-recap">
        <div class="fs-recap-title">Session gespeichert</div>
        ${fsRecap.map((r) => `<div class="fs-recap-row"><span>${esc(r.name)}</span><span class="fs-trend ${r.cls}">${r.symbol}</span></div>`).join('')}
        <button type="button" class="btn" id="fs-recap-close" style="width:100%;margin-top:12px;">Weiter</button>
      </div>
    `;
    document.getElementById('fs-recap-close').onclick = () => { fsRecap = null; renderLog(); };
    return;
  }

  if (logMode === 'wall') {
    renderWallBuilder(holder);
  } else if (logMode === 'flow') {
    renderFlowBuilderPanel(holder);
  } else if (logMode === 'freestyle') {
    // Freestyle als Setlist (Warm-up → Übungen → Cooldown → Beenden, siehe fsSetlistHtml in renderFsPanel).
    // Neue Übungen kommen über die grosse Auswahl (openFsChooser); unter der Setlist nur die aktive Übung.
    // Warm-up/Cooldown sind zeitbasierte Pseudo-Übungen (exerciseIsHold) und landen im selben Verlaufseintrag.
    holder.innerHTML = `
      <div id="fs-panel"></div>
      <div id="fs-discard-holder"></div>
    `;
    renderFsPanel();
  } else if (logMode === 'execute') {
    holder.innerHTML = `
      <div class="sec-head" style="margin-top:0;"><h2 class="sec-title" style="font-size:16px;">${esc(planExecution.planName)}</h2><div class="sec-rule"></div></div>
      <div id="fs-panel"></div>
      <button type="button" class="btn ghost accent-outline small" id="plan-execute-cancel" style="width:100%;margin-top:8px;">Ausführung abbrechen</button>
    `;
    hideFabStart(); // Ausführung läuft schon, kein Start-Button mehr nötig
    renderFsPanel();
    document.getElementById('plan-execute-cancel').onclick = () => {
      if (!confirm('Ausführung abbrechen? Noch nicht gespeicherte Sätze gehen verloren.')) return;
      stopAllFsTimers();
      planExecution = null;
      saveDraft('plan_exec', null);
      logMode = 'planned';
      renderLog();
    };
  } else {
    const customOptions = sessionPlans.length ? `<optgroup label="Eigene Pläne">
      ${sessionPlans.map((p) => `<option value="plan:${p.id}">${esc(p.name)}</option>`).join('')}
    </optgroup>` : '';
    const sharedPlans = sharedTemplatesOfKind('plan');
    const sharedOptions = sharedPlans.length ? `<optgroup label="Geteilte Pläne">
      ${sharedPlans.map((p) => `<option value="sharedplan:${p.id}">${esc(p.name)} (${esc(p.createdByName)})</option>`).join('')}
    </optgroup>` : '';
    holder.innerHTML = `
      <div class="field">
        <label>Plan laden</label>
        <div class="field-row">
          <select id="log-template" style="flex:2;">
            <option value="">— eigener Ablauf —</option>
            ${ROUTINE_TEMPLATES.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}
            ${customOptions}
            ${sharedOptions}
          </select>
          <button type="button" class="btn small ghost" id="plan-delete" style="flex:0 0 auto;" title="Eigenen Plan endgültig löschen" hidden>🗑 Löschen</button>
        </div>
      </div>

      <div class="field">
        <label>Übung hinzufügen</label>
        <div id="log-exercise-grid"></div>
        <button type="button" class="btn" id="log-exercise-add" style="width:100%;margin-top:8px;">+ Hinzufügen</button>
      </div>

      <div id="log-exercise-rows"></div>

      <div class="chip-row" style="margin-top:14px;">
        <button type="button" class="chip" id="plan-save">Als Plan speichern</button>
      </div>
      <button type="button" class="btn" id="plan-start" ${logBuilder.exercises.length ? '' : 'disabled'} style="width:100%;">PLAN STARTEN</button>
    `;
    renderLogExerciseRows();
    showFabStart('▶ STARTEN', 'plan-start');
    wireExercisePickerGrid('log-exercise-grid', EXERCISE_LIBRARY, logPickerExerciseId, (id) => { logPickerExerciseId = id; }, 'log-exercise-add');
    document.getElementById('log-template').onchange = (e) => {
      const val = e.target.value;
      let exercises = null;
      if (val.startsWith('plan:')) {
        const p = sessionPlans.find((pl) => pl.id === val.slice(5));
        if (p) exercises = p.exercises.map((ex) => ({ ...ex }));
      } else if (val.startsWith('sharedplan:')) {
        const p = sharedTemplatesOfKind('plan').find((pl) => pl.id === val.slice(11));
        if (p) exercises = p.exercises.map((ex) => ({ ...ex }));
      } else {
        const t = ROUTINE_TEMPLATES.find((r) => r.id === val);
        if (t) exercises = t.exercises.map((ex) => ({ ...ex, weight: '' }));
      }
      logBuilder.exercises = exercises || [];
      renderLogExerciseRows();
      const startBtn = document.getElementById('plan-start');
      if (startBtn) startBtn.disabled = !logBuilder.exercises.length;
      showFabStart('▶ STARTEN', 'plan-start');
      // Löschen-Button nur zeigen, wenn wirklich ein EIGENER Plan geladen ist
      // (nicht bei einer Fertig-Vorlage oder einem geteilten Plan der Crew,
      // die man ohnehin nicht löschen kann) — sonst sieht der Button wie ein
      // harmloser "Ablauf leeren"-Button aus, löscht aber die gespeicherte
      // Vorlage unwiderruflich, nicht nur die aktuell angezeigten Übungen.
      const deleteBtn = document.getElementById('plan-delete');
      if (deleteBtn) deleteBtn.hidden = !val.startsWith('plan:');
    };
    document.getElementById('log-exercise-add').onclick = () => {
      logBuilder.exercises.push({ exerciseId: logPickerExerciseId, sets: 3, reps: '', weight: '' });
      renderLogExerciseRows();
      const startBtn = document.getElementById('plan-start');
      if (startBtn) startBtn.disabled = !logBuilder.exercises.length;
      showFabStart('▶ STARTEN', 'plan-start');
    };
    document.getElementById('plan-save').onclick = async () => {
      if (!logBuilder.exercises.length) { toast('Erst Übungen zusammenstellen.', 'err'); return; }
      const name = prompt('Name für diesen Plan:');
      if (!name) return;
      const key = await fbPush(`sessionPlans/${state.member.id}`, { name, exercises: logBuilder.exercises, createdAt: Date.now() });
      if (!key) { toast('Speichern fehlgeschlagen.', 'err'); return; }
      await loadSessionPlans();
      if (confirm('Plan auch mit der Crew teilen?')) {
        const shared = await shareTemplate('plan', name, { exercises: logBuilder.exercises });
        if (shared) await loadSharedTemplates();
      }
      renderLogBuilderPanel();
      document.getElementById('log-template').value = `plan:${key}`;
      // .value direkt setzen löst kein change-Event aus — Löschen-Button
      // hier explizit einblenden (siehe onchange-Handler oben).
      const deleteBtnAfterSave = document.getElementById('plan-delete');
      if (deleteBtnAfterSave) deleteBtnAfterSave.hidden = false;
      toast('Plan gespeichert.', 'ok');
    };
    document.getElementById('plan-delete').onclick = async () => {
      const val = document.getElementById('log-template').value;
      const p = val.startsWith('plan:') && sessionPlans.find((pl) => pl.id === val.slice(5));
      if (!p) { toast('Nur eigene Pläne lassen sich löschen.', 'err'); return; }
      if (!confirm(`Gespeicherten Plan "${p.name}" unwiderruflich löschen? Das entfernt die Vorlage dauerhaft, nicht nur die aktuell angezeigten Übungen.`)) return;
      await fbDelete(`sessionPlans/${state.member.id}/${p.id}`);
      await loadSessionPlans();
      logBuilder.exercises = [];
      renderLogBuilderPanel();
      toast('Plan gelöscht.', 'ok');
    };
    document.getElementById('plan-start').onclick = () => {
      if (!logBuilder.exercises.length) return;
      const currentVal = document.getElementById('log-template').value;
      const loadedPlan = currentVal.startsWith('plan:')
        ? sessionPlans.find((pl) => pl.id === currentVal.slice(5))
        : currentVal.startsWith('sharedplan:')
          ? sharedTemplatesOfKind('plan').find((pl) => pl.id === currentVal.slice(11))
          : null;
      planExecution = {
        planName: loadedPlan ? loadedPlan.name : 'Eigener Plan',
        activeIndex: 0,
        sessionStartedAt: Date.now(),
        exercises: logBuilder.exercises.map((ex) => ({
          exerciseId: ex.exerciseId, sets: [],
          targetSets: ex.sets, targetReps: ex.reps, targetWeight: ex.weight,
          ...(ex.superset ? { superset: ex.superset } : {}),
        })),
      };
      logMode = 'execute';
      fsPhase = 'idle';
      stopFsRestTimer();
      stopFsWorkTimer();
      renderLog();
    };
  }
}

/* Übungsliste (Freestyle ODER Plan-Ausführung, siehe activeSetBuilder) mit
   dem Eingabefeld DIREKT bei der gerade aktiven Übung eingebettet, statt
   fest oben zu stehen — tippt man eine andere (bereits erfasste) Übung an,
   wandert das Eingabefeld mit an ihre Stelle, statt dass man zwischen der
   angetippten Übung weiter unten und dem Feld ganz oben hin- und
   herscrollen muss. Zeigt bei der aktiven Übung die Vergleichstabelle der
   letzten 3 Sessions plus (bei Plan-Ausführung) das geplante Ziel als
   Vorschlag in den Feldern an. */
/* Satz-Ablauf als kleine Phasenmaschine, für JEDE Übung gleich (nicht nur
   Isoholds — auch ein normaler Reps-Satz hat eine Dauer, die man
   nebenbei sehen kann; bei Halte-Übungen IST die gestoppte Zeit direkt
   der Wdh.-Wert, nicht extra einzutippen):
   'idle' → Übung ist gewählt, Uhr steht noch — erst "Start" antippen
            startet die Arbeits-Stoppuhr (Zeit zum Einrichten an der
            Übung, bevor die Zeit mitläuft).
   'working' → Arbeits-Stoppuhr läuft, "Satz beenden" stoppt sie
   'entering' → Gewicht/Wdh. eintragen (gestoppte Dauer wird angezeigt und
                bei Halte-Übungen direkt als Wdh.-Wert vorausgefüllt),
                "Satz speichern"
   'resting' → Pausenstoppuhr läuft (30s-Piepton), "Nächster Satz" startet
               direkt wieder die Arbeits-Stoppuhr (kein erneuter Start-
               Knopf nötig, man bleibt ja an derselben Übung).
   Eine einzige, modul-globale Phase/Uhr reicht, da jeweils nur eine
   Übung gleichzeitig aktiv ist. */
let fsPhase = 'idle';
// startedAt: Zeitstempel statt reinem Hochzählen — bei ausgeschaltetem
// Display drosselt/stoppt das Handy setInterval, die Sekunden werden daher
// bei jedem Tick aus der echten Uhr berechnet (sonst stand z. B. der
// Cooldown-Timer still, solange der Bildschirm aus war).
let fsWorkTimer = { seconds: 0, intervalId: null, startedAt: 0 };
let fsRestTimer = { seconds: 0, intervalId: null, startedAt: 0 };
let fsCapturedElapsed = 0;
// Satz, zu dem die Notiz im Pausen-Screen gehört (zuletzt gespeicherter Satz)
let fsNoteTarget = null;

function updateFsWorkTimerUI() {
  const el = document.getElementById('fs-work-timer');
  if (el) el.textContent = fmtMinSec(fsWorkTimer.seconds);
}
function startFsWorkTimer() {
  // Trainingszeit läuft ab dem ersten "Satz starten", nicht schon ab dem Auswählen einer Übung
  const b = activeSetBuilder();
  if (b && !b.sessionStartedAt) b.sessionStartedAt = Date.now();
  requestWakeLock(); // Bildschirm soll während einer laufenden Session nicht ausgehen (dieselbe Sperre wie im Fingerboard-Ablauf)
  clearInterval(fsWorkTimer.intervalId);
  fsWorkTimer.seconds = 0;
  fsWorkTimer.startedAt = Date.now();
  updateFsWorkTimerUI();
  fsWorkTimer.intervalId = setInterval(() => {
    fsWorkTimer.seconds = Math.floor((Date.now() - fsWorkTimer.startedAt) / 1000);
    updateFsWorkTimerUI();
  }, 1000);
}
// Versehentlich "Satz beenden": Stoppuhr läuft ab der schon gezählten Zeit weiter
function resumeFsWorkTimer(elapsedSec) {
  startFsWorkTimer();
  fsWorkTimer.startedAt = Date.now() - elapsedSec * 1000;
  fsWorkTimer.seconds = elapsedSec;
  updateFsWorkTimerUI();
}
function stopFsWorkTimer() {
  clearInterval(fsWorkTimer.intervalId);
  fsWorkTimer.intervalId = null;
}

function updateFsRestTimerUI() {
  const el = document.getElementById('fs-rest-timer');
  if (el) el.textContent = `PAUSE ${fmtMinSec(fsRestTimer.seconds)}`;
  const er = document.getElementById('fs-entry-rest'); // Eingabe nach Satz beenden: Pause läuft schon
  if (er) er.textContent = `Pause ${fmtMinSec(fsRestTimer.seconds)}`;
  const big = document.getElementById('fs-rest-big');
  if (big) {
    const target = fsRestTargetSec();
    const ready = fsRestTimer.seconds >= target;
    big.textContent = fmtMinSec(fsRestTimer.seconds);
    const ring = document.getElementById('fs-rest-ring');
    if (ring) ring.style.strokeDashoffset = String(FS_RING_LEN * (1 - Math.min(1, fsRestTimer.seconds / target)));
    document.getElementById('fs-rest-screen')?.classList.toggle('ready', ready);
    const st = document.getElementById('fs-rest-state');
    if (st) st.textContent = ready ? 'Bereit' : `noch ${fmtMinSec(target - fsRestTimer.seconds)}`;
  }
  // Einmal kurz vibrieren, sobald die empfohlene Pause um ist
  if (fsRestTimer.seconds === fsRestTargetSec()) fbBuzz([120, 80, 120]);
}
const FS_RING_LEN = 2 * Math.PI * 88;
/* Zielpause der laufenden Pause: längste eingestellte Pause der Übung bzw. der Supersatz-Gruppe */
function fsRestTargetSec() {
  const builder = activeSetBuilder();
  if (!builder || !builder.exercises.length || builder.activeIndex < 0) return REST_DEFAULT_SEC;
  return Math.max(...supersetMembers(builder.exercises, builder.activeIndex).map((j) => exerciseRestSec(builder.exercises[j].exerciseId)));
}
function startFsRestTimer() {
  requestWakeLock();
  clearInterval(fsRestTimer.intervalId);
  fsRestTimer.seconds = 0;
  fsRestTimer.startedAt = Date.now();
  updateFsRestTimerUI();
  fsRestTimer.intervalId = setInterval(() => {
    const prev = fsRestTimer.seconds;
    fsRestTimer.seconds = Math.floor((Date.now() - fsRestTimer.startedAt) / 1000);
    if (fsRestTimer.seconds === prev) return;
    updateFsRestTimerUI();
    // Gong je 30s: 0:30 → 1×, 1:00 → 2×, 1:30 → 3×, ab 2:00 → 4× (Obergrenze).
    // Nur wenn die 30er-Marke in diesem Tick überschritten wurde und nicht
    // nach langem Display-aus nachträglich (dann würde es verspätet gongen).
    const mark = Math.floor(fsRestTimer.seconds / 30);
    if (mark > Math.floor(prev / 30) && fsRestTimer.seconds - prev <= 2) gongStrikes(Math.min(4, mark));
  }, 1000);
}
// Ohne explizites Stoppen lief die Pausenuhr bisher im Hintergrund einfach
// weiter (auch nach dem Speichern/Verlassen der Session) — piepste also
// munter weiter, obwohl gar keine Pause mehr lief.
// Startet nach diesem Satz eine Pause? Nein, solange im Supersatz noch eine Übung der Runde folgt
function fsRestFollowsSet(builder) {
  const mem = supersetMembers(builder.exercises, builder.activeIndex);
  return !(mem.length > 1 && mem.some((j) => j > builder.activeIndex && !(logMode === 'execute' && fsExerciseDone(builder.exercises[j]))));
}
function stopFsRestTimer() {
  clearInterval(fsRestTimer.intervalId);
  fsRestTimer.intervalId = null;
}
function stopAllFsTimers() {
  stopFsWorkTimer();
  stopFsRestTimer();
  releaseWakeLock();
}

/* Plan-Ausführung in abgeänderter Reihenfolge: eine Übung gilt als
   "erledigt", sobald sie ihr Satz-Ziel erreicht hat (ohne Ziel schon ab
   einem Satz) — unabhängig davon, ob sie in der ursprünglichen Plan-
   Reihenfolge dran war. So kann man z. B. bei besetztem Gerät zur
   nächsten NOCH OFFENEN Übung springen (data-activate erlaubt das Antippen
   jeder Übung schon länger) und eine übersprungene später nachholen —
   nur der Fortschritt (erledigt/offen) zählt, nicht die Position. */
/* ---------- Supersätze ----------
   Übungen mit gleichem superset-Schlüssel gehören zusammen und werden im Wechsel gemacht
   (A → B → A → B …); die Pause kommt erst nach einer ganzen Runde. */
function supersetKey() { return 'ss' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
function supersetMembers(list, i) {
  const k = list[i] && list[i].superset;
  if (!k) return [i];
  return list.map((g, j) => (g.superset === k ? j : -1)).filter((j) => j >= 0);
}
/* Zwei Nachbarn verbinden bzw. lösen (a < b). Hängt a schon an einer Gruppe, kommt b dazu. */
function supersetLink(list, a, b) {
  const k = list[a].superset || list[b].superset || supersetKey();
  const old = list[b].superset;
  list.forEach((g) => { if (old && g.superset === old) g.superset = k; });
  list[a].superset = k; list[b].superset = k;
}
function supersetUnlink(list, a, b) {
  // Gruppe zwischen a und b trennen: alles ab b bekommt einen neuen Schlüssel, Einzelne verlieren ihn
  const k = list[a].superset;
  const members = list.map((g, j) => (g.superset === k ? j : -1)).filter((j) => j >= 0);
  const after = members.filter((j) => j >= b), before = members.filter((j) => j < b);
  const k2 = supersetKey();
  after.forEach((j) => { list[j].superset = after.length > 1 ? k2 : undefined; });
  before.forEach((j) => { if (before.length < 2) list[j].superset = undefined; });
  list.forEach((g) => { if (g.superset === undefined) delete g.superset; });
}
/* Gruppen mit nur noch einer Übung auflösen */
function supersetCleanup(list) {
  const count = {};
  list.forEach((g) => { if (g.superset) count[g.superset] = (count[g.superset] || 0) + 1; });
  list.forEach((g) => { if (g.superset && count[g.superset] < 2) delete g.superset; });
}
function supersetLabel(list, i, short = false) {
  const m = supersetMembers(list, i);
  return m.length > 1 ? `${short ? '' : 'Supersatz '}${String.fromCharCode(65 + m.indexOf(i))}` : '';
}

/* Nach der Pause: erste noch offene Übung der aktuellen Supersatz-Gruppe (Freestyle: die erste).
   Nur wenn die Runde gerade mit einem Satz abgeschlossen wurde, nicht nach einem eigenen Wechsel. */
let fsRoundDone = false;
function fsRoundStart(builder) {
  if (!fsRoundDone) return null;
  const mem = supersetMembers(builder.exercises, builder.activeIndex);
  if (mem.length < 2) return null;
  const open = mem.filter((j) => !(logMode === 'execute' && fsExerciseDone(builder.exercises[j])));
  return open.length ? open[0] : null;
}
function fsExerciseDone(g) {
  return g.targetSets != null ? g.sets.length >= g.targetSets : g.sets.length > 0;
}
/* Sucht ab fromIndex vorwärts (mit Umlauf ans Ende der Liste) die nächste
   noch offene Übung — nicht einfach fromIndex+1, sonst würde "Nächste
   Übung" nach einem Sprung ausser der Reihe eine bereits erledigte Übung
   nochmal vorschlagen, statt eine wirklich noch offene. null, wenn schon
   alles erledigt ist. */
function findNextUnfinishedExerciseIndex(builder, fromIndex) {
  const n = builder.exercises.length;
  for (let step = 1; step <= n; step++) {
    const idx = (fromIndex + step) % n;
    if (!fsExerciseDone(builder.exercises[idx])) return idx;
  }
  return null;
}

/* Eine neue oder bereits vorhandene Übung wird aktiv: normalerweise erstmal
   nur die Phase auf 'idle' setzen (Stoppuhr steht still) — die Uhr läuft
   nicht automatisch los, sondern erst nachdem man bewusst "Start" antippt.
   Läuft aber gerade die Pause zwischen zwei Sätzen, soll die über einen
   Übungswechsel hinweg WEITERLAUFEN (die Erholung pausiert ja nicht, nur
   weil man sich eine andere Übung anschaut) — erst ein bewusstes "Start"
   für die neue Übung beendet sie dann wirklich. */
// Warm-up/Cooldown hinzufügen und gleich aktiv machen
function fsAddPseudo(exerciseId) {
  freestyleBuilder.exercises.push({ exerciseId, sets: [] });
  freestyleBuilder.activeIndex = freestyleBuilder.exercises.length - 1;
  fsPhase = 'idle';
  stopFsRestTimer();
  stopFsWorkTimer();
  renderFsPanel();
}
// Übung aus der Auswahl übernehmen. Nur angetippte Übungen ohne Satz fallen dabei wieder weg,
// statt als leere Übung in der Setlist stehen zu bleiben.
function fsPickExercise(id) {
  const b = freestyleBuilder;
  b.pickerExerciseId = id;
  const keep = (g) => g.exerciseId === id || (g.sets && g.sets.length) || (g.note && g.note.trim());
  if (b.exercises.some((g) => !keep(g))) {
    const activeId = b.exercises[b.activeIndex]?.exerciseId;
    b.exercises = b.exercises.filter(keep);
    b.activeIndex = b.exercises.findIndex((g) => g.exerciseId === activeId);
  }
  let idx = b.exercises.findIndex((g) => g.exerciseId === id);
  if (idx === -1) { b.exercises.push({ exerciseId: id, sets: [] }); idx = b.exercises.length - 1; }
  closeFsPicker();
  if (idx === b.activeIndex) renderFsPanel(); else activateFsGroup(b, idx);
  document.getElementById('fs-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const FS_CAT_LABEL = { push: 'Drücken', zug: 'Ziehen', beine: 'Beine', rumpf: 'Rumpf', arm: 'Arme', antagonist: 'Ausgleich', mobility: 'Mobilität', agility: 'Beweglichkeit', yoga: 'Yoga', pilates: 'Pilates' };
/* Vorschläge für die nächste Übung: zuletzt trainierte Übungen, die heute noch fehlen; zuerst solche aus einem
   Bereich (Drücken, Ziehen, Beine …), der heute noch nicht dran war */
function fsSuggestions(limit = 6) {
  const b = freestyleBuilder;
  const today = new Set(b.exercises.map((g) => g.exerciseId));
  const cat = (id) => EXERCISE_LIBRARY.find((e) => e.id === id)?.category;
  const todayCats = new Set(b.exercises.filter((g) => g.sets.length).map((g) => cat(g.exerciseId)));
  const seen = new Map();
  (state.logs || []).forEach((e) => (e.exercises || []).forEach((ex) => {
    const id = ex.exerciseId;
    if (id === 'warmup_general' || id === 'cooldown_general' || today.has(id) || seen.has(id) || !cat(id)) return;
    if (!Array.isArray(ex.sets) || !ex.sets.length) return;
    seen.set(id, e.date);
  }));
  const list = [...seen].map(([id, date]) => ({ id, date, open: todayCats.size > 0 && !todayCats.has(cat(id)) }));
  list.sort((x, y) => (y.open - x.open));
  return list.slice(0, limit).map((x) => ({ ...x, reason: x.open ? `${FS_CAT_LABEL[cat(x.id)] || cat(x.id)} noch offen` : `zuletzt ${fmtShortDate(x.date)}` }));
}
/* Grosse Auswahl der nächsten Übung (Vollbild): Vorschläge als Kacheln, darunter "Andere Übung suchen" mit der
   bekannten Auswahl (Suche, Körperkarte). Ohne Verlauf gleich die Suche. */
function openFsChooser() {
  if (document.getElementById('fs-chooser')) return;
  const sugs = fsSuggestions();
  const first = !freestyleBuilder.exercises.some((g) => g.exerciseId !== 'warmup_general' && g.exerciseId !== 'cooldown_general');
  const el = document.createElement('div');
  el.id = 'fs-chooser';
  el.className = 'info-sheet-backdrop';
  el.innerHTML = `
    <div class="info-sheet-card fs-chooser-card">
      <div class="fs-finish-head"><h3>${first ? 'Womit startest du?' : 'Was machst du als Nächstes?'}</h3><button type="button" class="info-sheet-close" id="fs-chooser-close" aria-label="Schliessen">✕</button></div>
      <div id="fs-chooser-grid-wrap"><div id="fs-exercise-grid"></div></div>
      ${sugs.length ? `<div class="fs-chooser-tiles">${sugs.map((x) => {
        const last = lastValueForExercise(x.id);
        const lastTxt = last && last.reps !== '' && last.reps != null ? fsFmtSet(last, setUnitSuffix(x.id, last) === 's') : '';
        return `<button type="button" class="fs-chooser-tile ${x.open ? 'open' : ''}" data-choose="${esc(x.id)}"><b>${esc(exerciseName(x.id))}</b><small>${esc(x.reason)}</small>${lastTxt ? `<span>letztes Mal ${esc(lastTxt)}</span>` : ''}</button>`;
      }).join('')}</div>` : ''}
      <button type="button" class="btn ghost" id="fs-chooser-search" ${sugs.length ? '' : 'hidden'}>Nach Muskel wählen</button>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target === el) closeFsPicker(); });
  document.getElementById('fs-chooser-close').onclick = closeFsPicker;
  el.querySelectorAll('[data-choose]').forEach((t) => { t.onclick = () => fsPickExercise(t.dataset.choose); });
  const wireGrid = () => wireExercisePickerGrid('fs-exercise-grid', EXERCISE_LIBRARY, freestyleBuilder.pickerExerciseId, fsPickExercise, null, true,
    { dice: true, excludeIds: () => freestyleBuilder.exercises.filter((g) => g.sets && g.sets.length).map((g) => g.exerciseId) });
  // Suchfeld steht immer oben (compact: nur das Feld, Treffer erst beim Tippen, die Vorschläge verschwinden dann
  // per CSS). "Nach Muskel wählen" zeigt die ganze Auswahl mit Körperkarte.
  wireGrid();
  const openFull = () => {
    el.classList.remove('compact');
    document.getElementById('fs-chooser-search').hidden = true;
    el.querySelector('.fs-chooser-tiles')?.remove();
  };
  document.getElementById('fs-chooser-search').onclick = openFull;
  if (sugs.length) el.classList.add('compact');
  else { openFull(); el.querySelector('#fs-exercise-grid .ex-search-input')?.focus(); }
}
// "+ Übung" (Leiste, Pause, Ruhemodus): im Freestyle die grosse Auswahl, im Plan zur Übungsliste
function openFsPicker() {
  if (logMode === 'freestyle') { openFsChooser(); return; }
  document.getElementById('fs-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeFsPicker() {
  document.getElementById('fs-chooser')?.remove();
}
function activateFsGroup(builder, idx) {
  builder.activeIndex = idx;
  fsRoundDone = false; // selbst gewechselt: nicht automatisch zurückspringen
  fsNoteEditing = false;
  if (fsPhase !== 'resting') {
    fsPhase = 'idle';
    stopFsWorkTimer();
  }
  renderFsPanel();
}

/* Sichtbar sobald mindestens eine Übung im Freestyle-Aufbau steckt — ohne
   das gäbe es keinen offensichtlichen Weg, eine begonnene Freestyle-Session
   wieder zu verwerfen (anders als die Plan-Ausführung, die schon einen
   "Ausführung abbrechen"-Knopf hat). Eigene Funktion statt Teil des
   statischen renderLogBuilderPanel()-Templates, weil sie bei jeder
   Änderung an freestyleBuilder.exercises (Übung hinzufügen/entfernen) neu
   auswerten muss, nicht nur beim einmaligen Öffnen des Freestyle-Tabs. */
function renderFsDiscardButton() {
  const holder = document.getElementById('fs-discard-holder');
  if (!holder) return;
  // Freestyle: Verwerfen steckt im Abschluss-Bildschirm (Leiste unten > Beenden)
  if (logMode !== 'freestyle' || !freestyleBuilder.exercises.length || document.getElementById('log-finish-block')) { holder.innerHTML = ''; return; }
  holder.innerHTML = `<button type="button" class="btn ghost small" id="fs-discard" style="width:100%;margin-top:10px;">🗑 Freestyle verwerfen</button>`;
  document.getElementById('fs-discard').onclick = () => {
    if (!confirm('Freestyle-Session verwerfen? Alle noch nicht gespeicherten Sätze gehen verloren.')) return;
    stopAllFsTimers();
    freestyleBuilder = { exercises: [], activeIndex: -1, pickerExerciseId: EXERCISE_LIBRARY[0].id, sessionStartedAt: null };
    saveDraft('freestyle', freestyleBuilder);
    renderLog();
  };
}

/* Hochwischen auf der Leiste unten (einmal je Leiste verdrahtet): ruft onUp, wenn der Finger klar nach oben zieht */
function wireDockSwipeUp(dock, onUp) {
  if (!dock || dock.dataset.swipe) return;
  dock.dataset.swipe = '1';
  let y0 = null;
  dock.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  dock.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const dy = y0 - e.changedTouches[0].clientY;
    y0 = null;
    if (dy > 50) onUp();
  });
}

/* Knopf, der nur durch Gedrückthalten auslöst (ms): füllt sich dabei sichtbar (--hold 0..1); ein kurzer Tipp
   zeigt nur den Hinweis. Gegen versehentliches Beenden mitten im Training. */
function wireHoldButton(btn, ms, onDone) {
  let t0 = 0, raf = 0, done = false;
  const set = (v) => btn.style.setProperty('--hold', v.toFixed(3));
  const step = () => {
    const v = Math.min(1, (performance.now() - t0) / ms);
    set(v);
    if (v >= 1) { done = true; t0 = 0; fbBuzz([40]); setTimeout(() => set(0), 200); onDone(); return; }
    raf = requestAnimationFrame(step);
  };
  const start = (e) => { e.preventDefault(); done = false; t0 = performance.now(); btn.classList.add('holding'); raf = requestAnimationFrame(step); };
  const stop = () => {
    if (!t0 && !done) return;
    cancelAnimationFrame(raf); btn.classList.remove('holding');
    if (!done && t0) toast('Zum Beenden gedrückt halten.', 'ok');
    t0 = 0; set(0);
  };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', (e) => e.preventDefault()); // kein Kontextmenü beim langen Drücken
  btn.onclick = null;
}

/* ---------- Training beenden (nur Freestyle) ----------
   Immer erreichbar über "Beenden" in der Leiste unten: Zusammenfassung, Notiz, RPE, Speichern und – klein und
   abgesetzt – Verwerfen. Notiz/RPE/Speichern sind die Felder aus dem Formular (log.js, #log-finish-block): sie
   werden nur hierher verschoben und beim Schliessen zurückgelegt, so bleibt die Speicher-Logik an einer Stelle. */
function openFsFinishScreen() {
  const block = document.getElementById('log-finish-block');
  if (!block || document.getElementById('fs-finish-screen')) return;
  const b = freestyleBuilder, done = b.exercises.filter((g) => g.sets.length);
  const sets = done.reduce((n, g) => n + g.sets.length, 0);
  const el = document.createElement('div');
  el.id = 'fs-finish-screen';
  el.className = 'info-sheet-backdrop';
  el.innerHTML = `
    <div class="info-sheet-card fs-finish-card">
      <div class="fs-rest-grip" aria-hidden="true"></div>
      <div class="fs-finish-head"><h3>Training beenden</h3><button type="button" class="info-sheet-close" id="fs-finish-close" aria-label="Schliessen">✕</button></div>
      <div class="fs-finish-sum mono">
        <div><b>${b.sessionStartedAt ? fmtSessionClock(b.sessionStartedAt) : '–'}</b><span>Trainingszeit</span></div>
        <div><b>${done.length}</b><span>${done.length === 1 ? 'Übung' : 'Übungen'}</span></div>
        <div><b>${sets}</b><span>${sets === 1 ? 'Satz' : 'Sätze'}</span></div>
      </div>
      ${fsFinishProgressHtml(done)}
      <div id="fs-finish-slot"></div>
      <button type="button" class="btn ghost small fs-finish-discard" id="fs-finish-discard">Training verwerfen</button>
    </div>`;
  document.body.appendChild(el);
  document.getElementById('fs-finish-slot').appendChild(block);
  block.hidden = false;
  wireSheetSwipeDown(el, () => closeFsFinishScreen());
  el.addEventListener('click', (e) => { if (e.target === el) closeFsFinishScreen(); });
  document.getElementById('fs-finish-close').onclick = () => closeFsFinishScreen();
  document.getElementById('fs-finish-discard').onclick = () => {
    if (!confirm('Training verwerfen? Alle noch nicht gespeicherten Sätze gehen verloren.')) return;
    closeFsFinishScreen(true);
    stopAllFsTimers();
    freestyleBuilder = { exercises: [], activeIndex: -1, pickerExerciseId: EXERCISE_LIBRARY[0].id, sessionStartedAt: null };
    saveDraft('freestyle', freestyleBuilder);
    renderLog();
  };
}
/* Fortschritt fürs Beenden-Fenster: Volumen gegen dieselben Übungen beim letzten Mal, je Übung Trend und Rekord */
function fsFinishProgressHtml(done) {
  const real = done.filter((g) => g.exerciseId !== 'warmup_general' && g.exerciseId !== 'cooldown_general');
  if (!real.length) return '';
  let vol = 0, prevVol = 0, compared = 0;
  const rows = real.map((g) => {
    const prevSets = historyForExercise(g.exerciseId, 1)[0]?.sets;
    const v = g.sets.reduce((a, st) => a + (st.weight !== '' && st.weight != null ? setVolume(st) || 0 : 0), 0);
    vol += v;
    if (prevSets) { prevVol += prevSets.reduce((a, st) => a + (st.weight !== '' && st.weight != null ? setVolume(st) || 0 : 0), 0); compared++; }
    const trend = prevSets ? exerciseTrend(g.exerciseId, g.sets, prevSets) : null;
    // Rekord: bester Satz heute schlägt den besten Satz aller früheren Trainings dieser Übung
    const best = bestSetOf(g.exerciseId, g.sets);
    let prevBest = null;
    state.logs.forEach((e) => (e.exercises || []).forEach((ex) => {
      if (ex.exerciseId !== g.exerciseId || !Array.isArray(ex.sets) || !ex.sets.length) return;
      const b = bestSetOf(g.exerciseId, ex.sets);
      if (b && (!prevBest || b.score > prevBest.score)) prevBest = b;
    }));
    const record = best && prevBest && best.score > prevBest.score;
    return `<div class="fs-finish-row"><span>${esc(exerciseName(g.exerciseId))}</span><span>${record ? '<b class="fs-finish-pr">Rekord</b> ' : ''}${trend ? `<span class="fs-trend ${trend.cls}">${trend.symbol}</span>` : '<span class="fs-finish-new">neu</span>'}</span></div>`;
  }).join('');
  const pct = compared && prevVol ? Math.round(((vol - prevVol) / prevVol) * 100) : null;
  return `<div class="fs-finish-prog">
    ${vol ? `<div class="fs-finish-vol"><b>${Math.round(vol).toLocaleString('de-CH')} kg</b> bewegt${pct != null ? ` · <span class="fs-trend ${pct >= 0 ? 'fs-trend-up' : 'fs-trend-down'}">${pct > 0 ? '+' : ''}${pct} %</span> gegenüber letztem Mal` : ''}</div>` : ''}
    ${rows}
  </div>`;
}
// gone: Formular wird ohnehin neu aufgebaut (nach Speichern/Verwerfen) – Felder nicht zurücklegen
function closeFsFinishScreen(gone) {
  const el = document.getElementById('fs-finish-screen');
  if (!el) return;
  const block = document.getElementById('log-finish-block'), home = document.getElementById('log-builder-panel');
  if (!gone && block && home) { block.hidden = true; home.after(block); }
  el.remove();
}

/* ---------- Pausen-Bildschirm (Gym) ----------
   Während der Pause gross: Pausenzeit mit Ring bis zur empfohlenen Pause, was als Nächstes kommt
   (Übung, Satz, Vorschlag) und ein grosser Knopf. Wegwischen/Zurück blendet ihn aus, die Uhr läuft
   klein in der Leiste weiter (antippen holt ihn zurück). Der grosse Knopf klickt den echten Knopf in
   der Leiste, damit der Ablauf (nächster Satz, Runde, nächste Übung) nur an einer Stelle steckt. */
let fsRestHidden = false;
/* Referenz für den nächsten Satz: derselbe Satz vom letzten Training ("letztes Mal", Satz 2 ↔ Satz 2).
   Im Plan das Plan-Ziel; mehr Sätze als letztes Mal: dessen letzter Satz; noch nie gemacht: null.
   Bewusst kein Vorschlag für mehr Gewicht oder Wdh. – das entscheidet man selbst. */
function fsWeightStep(exerciseId, w) {
  if (exerciseId.startsWith('kb_')) return 4;
  return w < 10 ? 1 : 2.5;
}
function fsSetGoal(g) {
  const n = g.sets.length;
  const isTime = exerciseUnit(g.exerciseId) === 'time';
  if (g.targetReps != null && g.targetReps !== '') {
    return { weight: g.targetWeight !== '' && g.targetWeight != null ? Number(g.targetWeight) : '', reps: g.targetReps, isTime, kind: 'plan' };
  }
  const prev = historyForExercise(g.exerciseId, 1)[0]?.sets || [];
  // mehr Sätze als letztes Mal: dessen letzter Satz
  const base = prev[n] || prev[prev.length - 1];
  if (!base) return null;
  const baseTime = (base.unit || (isTime ? 'time' : 'reps')) === 'time';
  return { weight: base.weight !== '' && base.weight != null ? Number(base.weight) : '', reps: base.reps, isTime: baseTime, kind: 'last' };
}
const FS_REF_LABEL = { plan: 'Ziel', last: 'letztes Mal' };
function fsFmtSet(st, isTime) {
  const w = st.weight !== '' && st.weight != null ? `${String(st.weight).replace('.', ',')} kg × ` : '';
  return `${w}${st.reps}${isTime ? ' s' : ''}`;
}
// Ergebnis eines Satzes gegen denselben Satz vom letzten Training: 1 besser, 0 gleich, -1 weniger, null ohne Vergleich
function fsCompareToLast(exerciseId, idx, set) {
  const base = (historyForExercise(exerciseId, 1)[0]?.sets || [])[idx];
  if (!base) return null;
  const vol = (st) => (Number(st.weight) || 1) * (Number(st.reps) || 0);
  const a = vol(set), b = vol(base);
  return a > b ? 1 : a === b ? 0 : -1;
}

/* Die letzten 3 Trainings dieser Übung im Pausen-Bildschirm, je Zeile alle Sätze. */
// markIdx: dieser Satz im jüngsten Training wird fett (der als Nächstes zu schlagende)
function fsRestHistoryHtml(exerciseId, markIdx, limit = 3) {
  const sessions = historyForExercise(exerciseId, limit);
  if (!sessions.length) return '';
  const setTxt = (s) => {
    const w = s.weight !== '' && s.weight != null ? `${String(s.weight).replace('.', ',')} kg × ` : '';
    return `${w}${s.reps}${setUnitSuffix(exerciseId, s) ? ' s' : ''}`;
  };
  return `<ul class="fs-rest-hist">${sessions.map((sess, si) =>
    `<li><span class="mono">${esc(fmtShortDate(sess.date))}</span>${sess.sets.map((st, i) => (si === 0 && i === markIdx ? `<b>${esc(setTxt(st))}</b>` : esc(setTxt(st)))).join(' · ')}</li>`).join('')}</ul>`;
}
function hideFsRestScreen() {
  const el = document.getElementById('fs-rest-screen');
  if (el) el.remove();
  if (history.state && history.state.fsRest) history.back();
}
window.addEventListener('popstate', () => {
  if (document.getElementById('fs-rest-screen')) { fsRestHidden = true; document.getElementById('fs-rest-screen').remove(); }
});
function renderFsRestScreen(builder) {
  const dock = document.getElementById('fs-dock');
  const primary = dock && (dock.querySelector('#fs-next-exercise') || dock.querySelector('#fs-next-set'));
  if (fsPhase !== 'resting' || fsRestHidden || !primary) {
    const el = document.getElementById('fs-rest-screen');
    if (el) { el.remove(); if (history.state && history.state.fsRest) history.back(); }
    return;
  }
  // Was kommt als Nächstes: nächste Übung des Plans, neue Supersatz-Runde oder weiter dieselbe
  const nextIdx = primary.id === 'fs-next-exercise' ? Number(primary.dataset.nextIdx) : (fsRoundStart(builder) ?? builder.activeIndex);
  const group = supersetMembers(builder.exercises, nextIdx);
  const lines = group.map((j) => {
    const g = builder.exercises[j];
    // Supersatz: nur das letzte Training je Übung, damit alles auf einen Bildschirm passt
    const hist = fsRestHistoryHtml(g.exerciseId, g.sets.length, group.length > 1 ? 1 : 2);
    // Ziel gross, "letztes Mal" steht (fett markiert) in der Verlaufsliste darunter
    const goal = fsSetGoal(g);
    const goalHtml = goal ? `<span class="fs-rest-goal"><small>Satz ${g.sets.length + 1} · ${FS_REF_LABEL[goal.kind]}</small>${esc(fsFmtSet(goal, goal.isTime))}</span>`
      : `<span class="fs-rest-next-sub"><b>Satz ${g.sets.length + 1}</b></span>`;
    const letter = group.length > 1 ? `<span class="ss-badge">${String.fromCharCode(65 + group.indexOf(j))}</span>` : '';
    return `<div class="fs-rest-next-row">${letter}<b>${esc(exerciseName(g.exerciseId))}</b>${goalHtml}${hist}</div>`;
  }).join('');
  // Nach dem letzten Satz einer Übung (Plan): klar machen, dass die Werte zur NÄCHSTEN Übung gehören
  const isNextExercise = primary.id === 'fs-next-exercise';
  const target = fsRestTargetSec();
  const extra = dock.querySelector('#fs-next-set') && primary.id === 'fs-next-exercise';
  const noteSet = fsNoteTarget && builder.exercises[fsNoteTarget.gi] ? builder.exercises[fsNoteTarget.gi].sets[fsNoteTarget.si] : null;
  let el = document.getElementById('fs-rest-screen');
  const isNew = !el;
  if (!el) {
    el = document.createElement('div');
    el.id = 'fs-rest-screen';
    el.className = 'info-sheet-backdrop';
    document.body.appendChild(el);
    wireSheetSwipeDown(el, () => { fsRestHidden = true; hideFsRestScreen(); });
    history.pushState({ fsRest: true }, '');
  }
  el.innerHTML = `
    <div class="info-sheet-card fs-rest-card${group.length > 1 ? ' compact' : ''}">
      <div class="fs-rest-grip" aria-hidden="true"></div>
      <div class="fs-rest-dial">
        <svg viewBox="0 0 200 200" aria-hidden="true"><circle class="fs-rest-track" cx="100" cy="100" r="88"/><circle id="fs-rest-ring" class="fs-rest-ring" cx="100" cy="100" r="88" stroke-dasharray="${FS_RING_LEN.toFixed(1)}" stroke-dashoffset="${FS_RING_LEN.toFixed(1)}"/></svg>
        <div class="fs-rest-center">
          <span class="fs-rest-label">Pause</span>
          <span class="fs-rest-big mono" id="fs-rest-big">${fmtMinSec(fsRestTimer.seconds)}</span>
          <span class="fs-rest-state" id="fs-rest-state"></span>
        </div>
      </div>
      ${builder.sessionStartedAt ? `<div class="fs-rest-total mono">Training gesamt <b id="fs-rest-total">${fmtSessionClock(builder.sessionStartedAt)}</b></div>` : ''}
      <div class="fs-rest-target">
        <button type="button" class="fs-rest-adj" data-rest-adj="-15" aria-label="Pause 15 Sekunden kürzer">−15 s</button>
        <span>Ziel ${fmtMinSec(target)}</span>
        <button type="button" class="fs-rest-adj" data-rest-adj="15" aria-label="Pause 15 Sekunden länger">+15 s</button>
      </div>
      ${noteSet ? `<label class="fs-rest-label fs-rest-note-label" for="fs-rest-note">Notiz zu ${esc(exerciseName(builder.exercises[fsNoteTarget.gi].exerciseId))} · Satz ${fsNoteTarget.si + 1}</label>` : ''}
      ${noteSet ? `<input type="text" class="fs-rest-note" id="fs-rest-note" enterkeyhint="done" maxlength="80" placeholder="Notiz zum Satz, z. B. Untergriff, Sitz 4" value="${esc(noteSet.note || '')}">` : ''}
      <div class="fs-rest-next">
        <span class="fs-rest-label">${isNextExercise ? 'Nächste Übung' : group.length > 1 ? `Runde ${builder.exercises[group[0]].sets.length + 1}` : 'Als Nächstes'}</span>
        ${lines}
      </div>
      <button type="button" class="btn fs-rest-go" id="fs-rest-go">${primary.innerHTML}</button>
      <div class="fs-rest-actions">
        ${extra ? '<button type="button" class="btn ghost small" id="fs-rest-extra">+ Extra-Satz</button>' : ''}
        <button type="button" class="btn ghost fs-rest-switch" id="fs-rest-switch">Übung wechseln</button>
      </div>
    </div>`;
  if (isNew) el.querySelector('.fs-rest-card').style.animation = '';
  document.getElementById('fs-rest-go').onclick = () => { fsRestHidden = false; primary.click(); };
  const noteInput = document.getElementById('fs-rest-note');
  if (noteInput) {
    noteInput.oninput = () => {
      noteSet.note = noteInput.value.trim();
      if (!noteSet.note) delete noteSet.note;
      saveTrainingDraft();
    };
    noteInput.onkeydown = (e) => { if (e.key === 'Enter') noteInput.blur(); };
  }
  const ex = document.getElementById('fs-rest-extra');
  if (ex) ex.onclick = () => dock.querySelector('#fs-next-set')?.click();
  document.getElementById('fs-rest-switch').onclick = () => {
    fsRestHidden = true;
    const goToPicker = () => {
      document.getElementById('fs-dock-add')?.click();
      if (logMode === 'execute') document.getElementById('fs-panel')?.scrollIntoView({ behavior: 'smooth' });
    };
    // hideFsRestScreen geht im Verlauf zurück, und der Browser stellt dabei die alte
    // Scrollposition wieder her: erst danach hochscrollen, sonst wird es überschrieben.
    if (history.state && history.state.fsRest) {
      window.addEventListener('popstate', () => setTimeout(goToPicker, 0), { once: true });
      hideFsRestScreen();
    } else {
      hideFsRestScreen();
      goToPicker();
    }
  };
  el.querySelectorAll('[data-rest-adj]').forEach((b) => {
    b.onclick = () => {
      const sec = Math.min(600, Math.max(30, fsRestTargetSec() + Number(b.dataset.restAdj)));
      supersetMembers(builder.exercises, builder.activeIndex).forEach((j) => setExerciseRestSec(builder.exercises[j].exerciseId, sec));
      renderFsRestScreen(builder);
    };
  });
  updateFsRestTimerUI();
}

/* ---------- Freestyle-Setlist ----------
   Ablauf als Liste: Warm-up, Übungen in der Reihenfolge, "+ Nächste Übung", Cooldown, Beenden.
   Erledigte Übungen als kurze Zeile, die aktive hervorgehoben; Antippen macht eine Übung aktiv. */
function fsSetsShort(g) {
  if (!g.sets.length) return '';
  const isT = (st) => (st.unit || 'reps') === 'time';
  const ws = g.sets.map((st) => (st.weight !== '' && st.weight != null ? String(st.weight).replace('.', ',') : ''));
  const sameW = ws.every((w) => w === ws[0]);
  const reps = g.sets.map((st) => `${st.reps}${isT(st) ? ' s' : ''}`);
  if (sameW) return `${ws[0] ? ws[0] + ' kg × ' : ''}${reps.join(' · ')}`;
  return g.sets.map((st, i) => `${ws[i] ? ws[i] + '×' : ''}${reps[i]}`).join(' · ');
}
function fsSetlistHtml(b) {
  const isPseudo = (id) => id === 'warmup_general' || id === 'cooldown_general';
  const idx = b.exercises.map((g, gi) => gi);
  const warm = idx.find((gi) => b.exercises[gi].exerciseId === 'warmup_general');
  const cool = idx.find((gi) => b.exercises[gi].exerciseId === 'cooldown_general');
  const main = idx.filter((gi) => !isPseudo(b.exercises[gi].exerciseId));
  const anySets = b.exercises.some((g) => g.sets.length);
  const row = (gi, n) => {
    const g = b.exercises[gi], now = gi === b.activeIndex, done = !now && g.sets.length;
    const st = now ? (fsPhase === 'working' ? 'läuft' : fsPhase === 'resting' ? 'Pause' : 'jetzt') : g.sets.length ? `✓ ${g.sets.length}` : '';
    const sub = fsSetsShort(g) || (now ? 'noch keine Sätze' : 'angetippt');
    return `<button type="button" class="fs-sl-row ${now ? 'now' : ''} ${done ? 'done' : ''}" data-activate="${gi}">
      <span class="fs-sl-n">${n}</span><span class="fs-sl-main"><b>${g.superset ? `<span class="ss-badge">${supersetLabel(b.exercises, gi)}</span>` : ''}${esc(exerciseName(g.exerciseId))}</b><small>${esc(sub)}</small></span><span class="fs-sl-st">${st}</span></button>`;
  };
  const addRow = (attr, n, title, sub) => `<button type="button" class="fs-sl-row add" ${attr}><span class="fs-sl-n">${n}</span><span class="fs-sl-main"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="fs-sl-st"></span></button>`;
  return `<div class="fs-setlist" aria-label="Ablauf des Trainings">
    ${warm != null ? row(warm, '↑') : (!anySets ? addRow('data-sl-add="warmup_general"', '↑', 'Warm-up', 'optional, mit Zeit') : '')}
    ${main.map((gi, k) => row(gi, k + 1)).join('')}
    ${addRow('data-sl-next', '+', main.length ? 'Nächste Übung' : 'Erste Übung wählen', 'Vorschläge und Suche')}
    ${cool != null ? row(cool, '↓') : (main.length ? addRow('data-sl-add="cooldown_general"', '↓', 'Cooldown', 'optional, mit Zeit') : '')}
    ${anySets ? addRow('data-sl-finish', '✓', 'Beenden', 'Zusammenfassung und speichern') : ''}
  </div>`;
}
function renderFsPanel() {
  const holder = document.getElementById('fs-panel');
  if (!holder) return;
  const builder = activeSetBuilder();
  saveTrainingDraft();
  renderFsDiscardButton();

  if (!builder.exercises.length) {
    hideFsDock();
    // Freestyle vor dem Start: nur die Setlist (Warm-up oder erste Übung wählen)
    if (logMode === 'freestyle') {
      holder.innerHTML = `<p class="fs-sl-intro">Dein Ablauf: Warm-up, Übungen, Cooldown, Beenden.</p>${fsSetlistHtml(builder)}`;
      holder.querySelectorAll('[data-sl-add]').forEach((el) => { el.onclick = () => fsAddPseudo(el.dataset.slAdd); });
      holder.querySelectorAll('[data-sl-next]').forEach((el) => { el.onclick = openFsChooser; });
    } else holder.innerHTML = '<p class="login-hint">Übung wählen und "+ Übung" antippen, um Sätze zu erfassen.</p>';
    return;
  }

  // Satz-Steuerung (Start / Satz beenden / Nächster Satz) sitzt in der
  // grossen Leiste unten (#fs-dock, siehe ensureFsDock) — nur die Eingabe
  // von Gewicht/Wdh. ('entering') steht in der Karte der aktiven Übung.
  // Kleine Phasenmaschine je Übung (siehe activateFsGroup/fsPhase):
  // 'idle' → 'working' (Arbeits-Stoppuhr) → 'entering' (Gewicht/Wdh.
  // eintragen) → 'resting' (Pausenstoppuhr) → zurück zu 'working'.
  const dockHtml = (g) => {
    const head = `
      <div class="fs-dock-head mono">
        <span class="fs-dock-name">▸ ${esc(exerciseName(g.exerciseId))}</span>
        ${builder.sessionStartedAt ? `<span class="fs-session-clock" id="fs-session-clock" title="Trainingszeit gesamt">${uiIcon('clock')}<span id="fs-session-clock-t">${fmtSessionClock(builder.sessionStartedAt)}</span></span>` : ''}
        ${logMode === 'freestyle' ? `<button type="button" class="btn ghost small" id="fs-dock-add">+ Übung</button><button type="button" class="btn small fs-dock-finish" id="fs-dock-finish">✓ Beenden</button>` : ''}
      </div>`;
    // Supersatz direkt in der Leiste: aktive Übung mit der vorherigen verbinden bzw. lösen (wie in der Karte)
    const gi = builder.activeIndex, prevG = builder.exercises[gi - 1];
    const ssOn = gi >= 1 && !!g.superset && g.superset === prevG.superset;
    // Gehört die vorherige Übung schon zu einem anderen Supersatz, würde die neue dort anhängen statt einen neuen
    // zu beginnen: dann hier nicht anbieten (eine dritte Übung dazu geht bewusst über die Karte)
    const prevInOther = gi >= 1 && !ssOn && supersetMembers(builder.exercises, gi - 1).length > 1;
    const ssOk = logMode !== 'execute' && gi >= 1 && !prevInOther && ![prevG, g].some((x) => x.exerciseId === 'warmup_general' || x.exerciseId === 'cooldown_general');
    const ssChip = ssOk ? `<button type="button" class="fs-dock-ss ${ssOn ? 'on' : ''}" data-fs-ss="${gi}" title="${ssOn ? 'Supersatz lösen' : `Supersatz mit ${esc(exerciseName(prevG.exerciseId))}`}">${ssOn ? '✓ ' : '＋ '}Supersatz</button>` : '';
    // "letztes Mal" für den nächsten Satz gross und farbig (auch in der Pause, ggf. für die nächste Übung)
    const refBox = (gx) => {
      const goal = fsSetGoal(gx);
      const who = gx !== g ? `${esc(exerciseName(gx.exerciseId))} · ` : '';
      return goal
        ? `<div class="fs-dock-goal"><span class="fs-dock-goal-label">${who}Satz ${gx.sets.length + 1} · ${FS_REF_LABEL[goal.kind]}</span><span class="fs-dock-goal-val">${esc(fsFmtSet(goal, goal.isTime))}</span></div>`
        : `<div class="fs-dock-hint">${who}Satz ${gx.sets.length + 1}${gx.sets.length ? '' : ' · Erstes Mal – Gewicht wählen, 8–12 Wdh.'}</div>`;
    };
    if (fsPhase === 'idle') {
      return `${head}
        ${ssChip ? `<div class="fs-dock-ssrow">${ssChip}</div>` : ''}
        ${refBox(g)}
        <button type="button" class="btn fs-dock-btn" id="fs-start-set">▶ Satz starten</button>`;
    }
    if (fsPhase === 'working') {
      return `${head}
        <div class="fs-work-timer mono" id="fs-work-timer">${fmtMinSec(fsWorkTimer.seconds)}</div>
        ${refBox(g)}
        <button type="button" class="btn fs-dock-btn" id="fs-end-set">■ Satz beenden</button>`;
    }
    // 'resting' — während der Pause zur Übung gewechselt (siehe
    // activateFsGroup): für die noch satzlose neue Übung ist es der ERSTE
    // Satz, nicht der "nächste" einer schon begonnenen.
    const isExecute = logMode === 'execute';
    const reachedTarget = isExecute && g.targetSets != null && g.sets.length >= g.targetSets;
    // Nächste NOCH OFFENE Übung, nicht einfach die nächste im Array —
    // sonst würde ein Sprung ausser der Reihe (z. B. Gerät besetzt, erst
    // eine andere gemacht) hier eine bereits erledigte Übung nochmal
    // vorschlagen statt eine wirklich offene.
    const nextUnfinishedIdx = isExecute ? findNextUnfinishedExerciseIndex(builder, builder.activeIndex) : null;
    const restTimer = `<div class="fs-rest-timer mono" id="fs-rest-timer">PAUSE ${fmtMinSec(fsRestTimer.seconds)}</div>`;
    const restHtml = ssChip ? `<div class="fs-dock-restrow">${ssChip}${restTimer}</div>` : restTimer;
    const roundStart = fsRoundStart(builder);
    if (roundStart != null) {
      return `${head}${restHtml}${refBox(builder.exercises[roundStart])}
      <button type="button" class="btn fs-dock-btn" id="fs-next-set" aria-label="Nächste Supersatz-Runde, beginnt mit ${esc(exerciseName(builder.exercises[roundStart].exerciseId))}">▶ Runde ${builder.exercises[roundStart].sets.length + 1}</button>`;
    }
    if (reachedTarget && nextUnfinishedIdx != null) {
      // Plan-Ziel für diese Übung erreicht — automatisch die nächste offene
      // Übung vorschlagen. Ein Extra-Satz bleibt trotzdem manuell möglich;
      // das ändert nur DIESE Ausführung, nicht den gespeicherten Plan.
      return `${head}${restHtml}${refBox(builder.exercises[nextUnfinishedIdx])}
        <div class="fs-dock-row">
          <button type="button" class="btn ghost fs-dock-btn fs-dock-secondary" id="fs-next-set">+ Extra</button>
          <button type="button" class="btn fs-dock-btn" id="fs-next-exercise" data-next-idx="${nextUnfinishedIdx}">▶ ${esc(exerciseName(builder.exercises[nextUnfinishedIdx].exerciseId))}</button>
        </div>`;
    }
    const label = g.sets.length ? (reachedTarget ? '+ Extra-Satz' : '▶ Nächster Satz') : '▶ Satz starten';
    return `${head}${restHtml}${refBox(g)}
      <button type="button" class="btn fs-dock-btn" id="fs-next-set">${label}</button>`;
  };

  const enteringHtml = (g) => {
    const unit = exerciseUnit(g.exerciseId);
    const isHold = unit === 'time';
    // 'entering': Vorschlag fürs Gewicht-Feld zuerst der zuletzt in DIESER
    // Session geloggte Satz (damit ein zweiter, dritter... Satz nicht
    // wieder den alten Session-übergreifenden Wert zeigt), erst wenn noch
    // keiner erfasst wurde die Historie als Ausgangspunkt. Wdh. kommt nur
    // vom Vorsatz DIESER Session (gleiche Einheit) — beim ersten Satz
    // bleibt sie leer. Vorausgefüllt wird sie beim Fokussieren markiert,
    // eine neue Zahl ersetzt sie also direkt.
    // Vorbelegung: Gewicht wie heute schon gewählt (ab Satz 2) bzw. wie letztes Mal; Wdh. wie derselbe Satz letztes Mal
    const goal = fsSetGoal(g);
    const todayLast = g.sets.length ? g.sets[g.sets.length - 1] : null;
    const last = todayLast || goal || lastValueForExercise(g.exerciseId);
    const prevReps = goal && !goal.isTime ? String(goal.reps ?? '') : '';
    // Bei Isohold-Übungen IST die gestoppte Dauer die Angabe — die wird
    // direkt übernommen statt sie erst manuell als "Wiederholung" abtippen
    // oder per Extra-Knopf umdeuten zu müssen. Sekunden sind eine Zeit,
    // keine Wiederholung.
    return `
      <div class="fs-captured-duration mono">Dauer: ${fmtMinSec(fsCapturedElapsed)}${fsRestTimer.intervalId ? ` · <span class="fs-entry-rest" id="fs-entry-rest">Pause ${fmtMinSec(fsRestTimer.seconds)}</span>` : ''}</div>
      <div class="chip-row" id="fs-unit-toggle" style="margin-bottom:8px;">
        <button type="button" class="chip ${!isHold ? 'active' : ''}" data-unit="reps">Wdh.</button>
        <button type="button" class="chip ${isHold ? 'active' : ''}" data-unit="time">Zeit</button>
      </div>
      <div class="field-row">
        <div class="field"><label>Gewicht (kg)</label><div class="fs-stepper"><button type="button" class="fs-step" data-step="fs-weight" data-dir="-1" aria-label="Gewicht weniger">−</button><input type="number" inputmode="decimal" enterkeyhint="next" id="fs-weight" data-entry-key="${builder.activeIndex}:${g.sets.length}" value="${last && last.weight != null ? esc(String(last.weight)) : ''}" step="0.5"><button type="button" class="fs-step" data-step="fs-weight" data-dir="1" aria-label="Gewicht mehr">+</button></div></div>
        <div class="field"><label>${isHold ? 'Dauer (s)' : 'Wdh.'}</label><div class="fs-stepper"><button type="button" class="fs-step" data-step="fs-reps" data-dir="-1" aria-label="weniger">−</button><input type="text" inputmode="numeric" enterkeyhint="done" id="fs-reps" data-entry-key="${builder.activeIndex}:${g.sets.length}:${unit}" value="${isHold ? fsCapturedElapsed : esc(prevReps)}"><button type="button" class="fs-step" data-step="fs-reps" data-dir="1" aria-label="mehr">+</button></div></div>
      </div>
      <button type="button" class="btn small" id="fs-add-set" style="width:100%;">Satz speichern</button>
      <div class="fs-entry-undo">
        <button type="button" class="btn ghost small" id="fs-resume-set">↩ Weiter im Satz</button>
        <button type="button" class="btn ghost small" id="fs-discard-set">Verwerfen</button>
      </div>
    `;
  };

  // Plan-Ausführung zeigt die Übungen in fester Plan-Reihenfolge,
  // Freestyle die neueste ganz oben (Übungen kommen nach und nach dazu).
  const isExecute = logMode === 'execute';
  const activeGroup = builder.exercises[builder.activeIndex];
  const orderedExercises = builder.exercises.map((g, gi) => ({ g, gi }));
  if (!isExecute) orderedExercises.reverse();
  // Freestyle: begonnene Übungen als Reiter oben, ein Tipp wechselt (für Supersätze ohne Suchen)
  // Freestyle: Setlist statt Reiter, darunter nur die aktive Übung (bei einem Supersatz alle der Runde)
  const tabsHtml = !isExecute ? fsSetlistHtml(builder) : '';
  if (!isExecute) {
    const shown = new Set(supersetMembers(builder.exercises, builder.activeIndex));
    for (let k = orderedExercises.length - 1; k >= 0; k--) if (!shown.has(orderedExercises[k].gi)) orderedExercises.splice(k, 1);
  }
  const fsLinkHtml = (gi) => {
    if (isExecute || gi < 1) return '';
    const prev = builder.exercises[gi - 1], cur = builder.exercises[gi];
    // kein Supersatz mit Warm-up oder Cooldown
    if ([prev, cur].some((g) => g.exerciseId === 'warmup_general' || g.exerciseId === 'cooldown_general')) return '';
    const linked = cur.superset && cur.superset === prev.superset;
    const joins = !linked && supersetMembers(builder.exercises, gi - 1).length > 1; // vorherige ist schon in einem Supersatz
    const label = linked ? `Supersatz mit ${esc(exerciseName(prev.exerciseId))} lösen`
      : joins ? `＋ Zum Supersatz von ${esc(exerciseName(prev.exerciseId))} dazunehmen` : `＋ Supersatz mit ${esc(exerciseName(prev.exerciseId))}`;
    return `<button type="button" class="ss-link ${linked ? 'linked' : ''}" data-fs-ss="${gi}">${label}</button>`;
  };
  // Schon eingetippte Werte (Gewicht/Wdh.) über das Neu-Zeichnen retten —
  // z. B. ✎ Maschineneinstellungen zeichnet die Karte neu, und die Felder
  // kämen sonst wieder mit dem Vorschlag vom letzten Mal zurück.
  const prevWeightEl = document.getElementById('fs-weight');
  const prevRepsEl = document.getElementById('fs-reps');
  const typedEntry = prevWeightEl && prevRepsEl
    ? { key: prevWeightEl.dataset.entryKey, unitKey: prevRepsEl.dataset.entryKey, weight: prevWeightEl.value, reps: prevRepsEl.value }
    : null;
  holder.innerHTML = `${tabsHtml}
    ${orderedExercises.map(({ g, gi }) => {
      const isActive = gi === builder.activeIndex;
      const isDone = isExecute && fsExerciseDone(g);
      const targetText = g.targetReps != null
        ? `Ziel: ${g.targetSets}×${g.targetReps}${g.targetWeight ? ' @ ' + g.targetWeight + 'kg' : ''}`
        : '';
      return `
    <div class="fs-group ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}" id="fs-group-${gi}">
      <div class="fs-group-head">
        <span data-activate="${gi}" style="cursor:pointer;">${isDone ? '<span class="fs-done-check">✓</span> ' : ''}${g.superset ? `<span class="ss-badge">${supersetLabel(builder.exercises, gi)}</span>` : ''}${esc(exerciseName(g.exerciseId))}</span>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="ex-row-remove" data-info="${gi}" title="Info zur Übung">ℹ</button>
          ${logMode === 'freestyle' ? `<button type="button" class="ex-row-remove" data-remove-group="${gi}" title="Übung entfernen">×</button>` : ''}
        </div>
      </div>
      ${isActive ? fsLinkHtml(gi) : ''}
      ${isActive && fsPhase === 'entering' ? `<div class="fs-inline-input" id="fs-entry-box">${enteringHtml(g)}</div>` : ''}
      ${g.infoOpen ? fsExerciseInfoHtml(g.exerciseId) : ''}
      ${isActive ? fsMachineNoteHtml(g.exerciseId) : ''}
      ${isActive && targetText ? `<div class="fs-target-value mono">${esc(targetText)}</div>` : ''}
      ${isActive ? exerciseHistoryTableHtml(g.exerciseId) : ''}
      ${(() => {
        // Vergleich mit demselben Satz (gleicher Index) der letzten Session
        // mit dieser Übung — zeigt sofort, ob man sich gegenüber letztem
        // Mal gesteigert hat, statt das erst in der Verlaufstabelle
        // nachrechnen zu müssen. Nur bei gleicher Einheit (Wdh. vs. Zeit)
        // vergleichbar — sonst stünden Sekunden gegen Wiederholungen. Basis
        // ist das Volumen (Gewicht × Wdh./Zeit), nicht die reine
        // Wiederholungszahl — sonst hätte mehr Gewicht bei bewusst weniger
        // Wiederholungen (ein schwererer, kein schwächerer Satz) fälschlich
        // als Verschlechterung gegolten.
        const prevSession = historyForExercise(g.exerciseId, 1)[0];
        return g.sets.length ? g.sets.map((s, si) => ({ s, si })).reverse().map(({ s, si }) => {
          const setIsHold = setUnitSuffix(g.exerciseId, s) === 's';
          const prevSet = prevSession && prevSession.sets[si];
          let deltaHtml = '';
          if (prevSet && setUnitSuffix(g.exerciseId, prevSet) === (setIsHold ? 's' : '')) {
            const curVol = setVolume(s);
            const prevVol = setVolume(prevSet);
            if (curVol != null && prevVol != null && prevVol > 0) {
              const pct = Math.round(((curVol - prevVol) / prevVol) * 100);
              if (pct !== 0) {
                deltaHtml = `<span class="fs-set-delta ${pct > 0 ? 'fs-delta-up' : 'fs-delta-down'}">${pct > 0 ? '+' : ''}${pct}%</span>`;
              }
            }
          }
          return `
        <div class="fs-set-row mono">
          <span>Satz ${si + 1}</span>
          ${deltaHtml}
          <input type="number" inputmode="decimal" step="0.5" class="ex-row-input" data-edit="${gi}:${si}:weight" value="${s.weight !== '' && s.weight != null ? esc(String(s.weight)) : ''}" placeholder="kg" title="Gewicht">
          <input type="text" inputmode="numeric" class="ex-row-input" data-edit="${gi}:${si}:reps" value="${esc(String(s.reps))}" placeholder="${setIsHold ? 's' : 'Wdh'}" title="${setIsHold ? 'Dauer (s)' : 'Wiederholungen'}">
          <button type="button" class="ex-row-remove" data-remove-set="${gi}:${si}" title="Satz entfernen">×</button>
        </div>
        ${s.note ? `<div class="fs-set-note">${esc(s.note)}</div>` : ''}
      `;
        }).join('') : '<div class="fs-set-row mono" style="color:var(--ink-faint);">noch keine Sätze</div>';
      })()}
    </div>
  `;
    }).join('')}`;
  if (activeGroup && fsPhase !== 'entering') {
    const dock = ensureFsDock();
    // In der Pause: Griff oben – Leiste hochwischen (oder antippen) holt den Pausen-Bildschirm mit den letzten Trainings zurück
    dock.innerHTML = (fsPhase === 'resting' ? '<div class="fs-dock-grip" aria-hidden="true"></div>' : '') + dockHtml(activeGroup);
    dock.classList.toggle('resting', fsPhase === 'resting');
    dock.classList.remove('hidden');
    document.body.classList.add('has-fs-dock');
    document.body.classList.toggle('training-locked', trainingLocked());
  } else {
    hideFsDock();
  }
  updateFsWorkTimerUI();
  updateFsRestTimerUI();

  const dockFinish = document.getElementById('fs-dock-finish');
  if (dockFinish) wireHoldButton(dockFinish, 700, openFsFinishScreen);
  const dockAdd = document.getElementById('fs-dock-add');
  if (dockAdd) {
    dockAdd.onclick = openFsPicker;
  }
  const startSetBtn = document.getElementById('fs-start-set');
  if (startSetBtn) {
    startSetBtn.onclick = () => {
      fsPhase = 'working';
      startFsWorkTimer();
      renderFsPanel();
    };
  }
  const endSetBtn = document.getElementById('fs-end-set');
  if (endSetBtn) {
    endSetBtn.onclick = () => {
      stopFsWorkTimer();
      fsCapturedElapsed = fsWorkTimer.seconds;
      // Pause läuft ab "Satz beenden", die Werte trägt man währenddessen ein
      if (fsRestFollowsSet(builder)) startFsRestTimer();
      fsPhase = 'entering';
      renderFsPanel();
      // Direkt in die Zahleneingabe springen, Ziffern-Tastatur gleich
      // offen — sonst müsste man nach "Satz beenden" erst nochmal aufs
      // Gewicht-Feld tippen, obwohl man da eh sofort hinwill. Funktioniert
      // nur zuverlässig, weil das noch im selben Klick-Handler (also
      // innerhalb der Nutzer-Geste) passiert.
      document.getElementById('fs-weight')?.focus();
      // Die Eingabe steht in der Karte der Übung, nicht unten in der
      // Leiste — dorthin scrollen, sobald die Tastatur aufgegangen ist
      // (vorher stimmt die sichtbare Höhe noch nicht), damit das Feld
      // oben im Bild steht und nicht von der Tastatur verdeckt wird.
      setTimeout(() => {
        const box = document.getElementById('fs-entry-box');
        if (!box) return;
        const topbarH = document.querySelector('.topbar')?.getBoundingClientRect().height || 0;
        box.style.scrollMarginTop = `${topbarH + 8}px`;
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 300);
    };
  }
  // −/+ neben Gewicht und Wdh.: kleine Korrekturen ohne Tastatur (Eintippen geht weiterhin)
  holder.querySelectorAll('[data-step]').forEach((btn) => {
    btn.onclick = () => {
      const input = document.getElementById(btn.dataset.step);
      const g = builder.exercises[builder.activeIndex];
      if (!input || !g) return;
      const cur = parseFloat(String(input.value).replace(',', '.')) || 0;
      const step = btn.dataset.step === 'fs-weight' ? fsWeightStep(g.exerciseId, cur) : (exerciseUnit(g.exerciseId) === 'time' ? 5 : 1);
      const next = Math.max(0, Math.round((cur + Number(btn.dataset.dir) * step) * 10) / 10);
      input.value = btn.dataset.step === 'fs-weight' && next === 0 ? '' : String(next);
    };
  });
  const resumeSetBtn = document.getElementById('fs-resume-set');
  if (resumeSetBtn) {
    resumeSetBtn.onclick = () => {
      stopFsRestTimer();
      fsPhase = 'working';
      resumeFsWorkTimer(fsCapturedElapsed);
      renderFsPanel();
    };
  }
  const discardSetBtn = document.getElementById('fs-discard-set');
  if (discardSetBtn) {
    discardSetBtn.onclick = () => {
      stopFsRestTimer();
      fsPhase = 'idle';
      renderFsPanel();
    };
  }
  const nextSetBtn = document.getElementById('fs-next-set');
  if (nextSetBtn) {
    nextSetBtn.onclick = () => {
      stopFsRestTimer();
      const start = fsRoundStart(builder);
      if (start != null) builder.activeIndex = start;
      fsRoundDone = false;
      fsPhase = 'working';
      startFsWorkTimer();
      renderFsPanel();
    };
  }
  const nextExerciseBtn = document.getElementById('fs-next-exercise');
  if (nextExerciseBtn) {
    // Anders als ein blosser Übungswechsel (z. B. über den Picker mitten in
    // der Pause, siehe activateFsGroup): "Nächste Übung" im Plan ist eine
    // bewusste "ich bin bereit"-Entscheidung, kein zufälliges Hinschauen —
    // deshalb hier direkt die Arbeits-Stoppuhr für die neue Übung starten,
    // ohne nochmal "Start" verlangen zu müssen.
    nextExerciseBtn.onclick = () => {
      builder.activeIndex = Number(nextExerciseBtn.dataset.nextIdx);
      fsNoteEditing = false;
      stopFsRestTimer();
      fsPhase = 'working';
      startFsWorkTimer();
      renderFsPanel();
    };
  }

  // Pausenuhr in der Leiste antippen holt den Pausen-Bildschirm zurück
  const restPill = document.getElementById('fs-rest-timer');
  if (restPill) restPill.onclick = () => { fsRestHidden = false; renderFsRestScreen(builder); };
  const dock = document.getElementById('fs-dock'), grip = dock && dock.querySelector('.fs-dock-grip');
  if (grip) grip.onclick = () => { fsRestHidden = false; renderFsRestScreen(builder); };
  wireDockSwipeUp(dock, () => { if (fsPhase === 'resting') { fsRestHidden = false; renderFsRestScreen(activeSetBuilder()); } });
  renderFsRestScreen(builder);

  holder.querySelectorAll('[data-sl-add]').forEach((el) => { el.onclick = () => fsAddPseudo(el.dataset.slAdd); });
  holder.querySelectorAll('[data-sl-next]').forEach((el) => { el.onclick = openFsChooser; });
  holder.querySelectorAll('[data-sl-finish]').forEach((el) => { el.onclick = openFsFinishScreen; });
  holder.querySelectorAll('[data-activate]').forEach((el) => {
    el.onclick = () => {
      const idx = Number(el.dataset.activate);
      if (idx === builder.activeIndex) return;
      activateFsGroup(builder, idx);
    };
  });
  document.querySelectorAll('#fs-panel [data-fs-ss], #fs-dock [data-fs-ss]').forEach((btn) => {
    btn.onclick = () => {
      const gi = Number(btn.dataset.fsSs), L = builder.exercises;
      if (L[gi].superset && L[gi].superset === L[gi - 1].superset) supersetUnlink(L, gi - 1, gi); else supersetLink(L, gi - 1, gi);
      renderFsPanel();
    };
  });
  holder.querySelectorAll('[data-info]').forEach((btn) => {
    btn.onclick = () => {
      const g = builder.exercises[Number(btn.dataset.info)];
      g.infoOpen = !g.infoOpen;
      renderFsPanel();
    };
  });
  holder.querySelectorAll('[data-remove-group]').forEach((btn) => {
    btn.onclick = () => {
      const gi = Number(btn.dataset.removeGroup);
      const [removed] = builder.exercises.splice(gi, 1);
      supersetCleanup(builder.exercises);
      if (builder.activeIndex >= builder.exercises.length) builder.activeIndex = builder.exercises.length - 1;
      // Warm-up/Cooldown entfernt: Knopfreihe oben neu, damit man ihn wieder hinzufügen kann
      if (removed && (removed.exerciseId === 'warmup_general' || removed.exerciseId === 'cooldown_general')) renderLogBuilderPanel();
      else renderFsPanel();
    };
  });
  holder.querySelectorAll('[data-remove-set]').forEach((btn) => {
    btn.onclick = () => {
      const [gi, si] = btn.dataset.removeSet.split(':').map(Number);
      builder.exercises[gi].sets.splice(si, 1);
      renderFsPanel();
    };
  });
  holder.querySelectorAll('[data-edit]').forEach((inp) => {
    inp.oninput = () => {
      const [gi, si, f] = inp.dataset.edit.split(':');
      const set = builder.exercises[Number(gi)].sets[Number(si)];
      set[f] = f === 'weight' ? (inp.value === '' ? '' : Number(inp.value)) : inp.value;
      saveTrainingDraft();
    };
  });
  holder.querySelectorAll('[data-machine-note]').forEach((ta) => {
    ta.onchange = () => {
      const id = ta.dataset.machineNote;
      exerciseSettings[id] = ta.value;
      fbPut(`exerciseSettings/${state.member.id}/${id}`, ta.value);
    };
    // Zurück zur kompakten Textanzeige, sobald man das Feld verlässt —
    // ändert nichts an "change" oben, das feuert unabhängig davon vorher.
    ta.onblur = () => { fsNoteEditing = false; renderFsPanel(); };
  });
  const noteEditBtn = document.getElementById('fs-machine-note-edit');
  if (noteEditBtn) {
    noteEditBtn.onclick = () => { fsNoteEditing = true; renderFsPanel(); };
  }
  const noteInput = document.getElementById('fs-machine-note-input');
  if (noteInput) {
    noteInput.focus();
    noteInput.setSelectionRange(noteInput.value.length, noteInput.value.length);
  }
  holder.querySelectorAll('#fs-unit-toggle .chip').forEach((btn) => {
    btn.onclick = () => {
      setExerciseUnit(activeGroup.exerciseId, btn.dataset.unit);
      renderFsPanel();
    };
  });
  const weightEl = document.getElementById('fs-weight');
  const repsEl = document.getElementById('fs-reps');
  if (weightEl) {
    if (typedEntry && typedEntry.key === weightEl.dataset.entryKey) {
      weightEl.value = typedEntry.weight;
      // Wdh. nur bei gleicher Einheit übernehmen (Umschalten auf Zeit setzt die gestoppte Dauer ein)
      if (typedEntry.unitKey === repsEl.dataset.entryKey) repsEl.value = typedEntry.reps;
    }
    // Beim Fokussieren den Wert markieren statt zu löschen — Tippen
    // ersetzt eine markierte Auswahl automatisch, aber man sieht den
    // vorgeschlagenen Wert noch kurz, bevor man drüberschreibt. Wichtig
    // seit "Satz beenden" das Feld selbst fokussiert (siehe fs-end-set):
    // ein Leeren beim Fokus hätte den hilfreichen Vorschlag sofort wieder
    // gelöscht, bevor man ihn überhaupt sieht.
    weightEl.onfocus = (e) => { e.target.select(); };
    repsEl.onfocus = (e) => { e.target.select(); };
    const submitSet = () => {
      const reps = repsEl.value.trim();
      if (!reps) { toast('Wiederholungen eingeben.', 'err'); return; }
      const weightRaw = weightEl.value;
      // Feld VOR dem Neu-Rendern aktiv verlassen (Tastatur zu) — sonst
      // entscheidet auf Android manchmal die virtuelle Tastatur selbst,
      // wohin der Fokus springt, sobald das fokussierte Element beim
      // Re-Render verschwindet (z. B. zurück auf einen älteren Satz). Das
      // Neu-Rendern (das den Fokus zerstört) erst einen Tick später, damit
      // der Blur zuverlässig zuerst durchläuft, bevor Android reagiert.
      weightEl.blur();
      repsEl.blur();
      setTimeout(() => {
        const unit = exerciseUnit(builder.exercises[builder.activeIndex].exerciseId);
        builder.exercises[builder.activeIndex].sets.push({ weight: weightRaw === '' ? '' : Number(weightRaw), reps, elapsedSec: fsCapturedElapsed, unit, at: Date.now() }); // at: für Puls je Satz (Uhr-Daten)
        const gNow = builder.exercises[builder.activeIndex];
        const cmp = fsCompareToLast(gNow.exerciseId, gNow.sets.length - 1, gNow.sets[gNow.sets.length - 1]);
        if (cmp === 1) toast('Stärker als letztes Mal ↑', 'ok');
        fsNoteTarget = { gi: builder.activeIndex, si: builder.exercises[builder.activeIndex].sets.length - 1 };
        // Supersatz: ohne Pause weiter zur nächsten Übung der Runde; Pause erst nach der letzten
        const mem = supersetMembers(builder.exercises, builder.activeIndex);
        const nextInRound = mem.find((j) => j > builder.activeIndex && !(logMode === 'execute' && fsExerciseDone(builder.exercises[j])));
        if (mem.length > 1 && nextInRound != null) {
          builder.activeIndex = nextInRound;
          fsPhase = 'idle';
          fsRoundDone = false;
          toast(`Supersatz: weiter mit ${exerciseName(builder.exercises[nextInRound].exerciseId)}`);
          renderFsPanel();
          return;
        }
        fsRoundDone = mem.length > 1; // Runde komplett: nach der Pause wieder bei der ersten Übung
        fsRestHidden = false;
        fsPhase = 'resting';
        if (!fsRestTimer.intervalId) startFsRestTimer(); // läuft meist schon seit Satz beenden
        renderFsPanel();
      }, 0);
    };
    // Enter im Gewicht-Feld springt nur weiter zu Wdh. (wie Tab) — Enter im
    // Wdh.-Feld loggt den Satz direkt und schliesst die Tastatur, ohne dass
    // man extra den Button antippen muss.
    weightEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); repsEl.focus(); } };
    repsEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submitSet(); } };
    document.getElementById('fs-add-set').onclick = submitSet;
  }
}

function renderLogExerciseRows() {
  saveDraft('log_exercises', logBuilder.exercises);
  const holder = document.getElementById('log-exercise-rows');
  if (!holder) return;
  const L = logBuilder.exercises;
  const linkHtml = (i) => {
    if (i >= L.length - 1) return '';
    const linked = L[i].superset && L[i].superset === L[i + 1].superset;
    return `<button type="button" class="ss-link ${linked ? 'linked' : ''}" data-ss-link="${i}">${linked ? 'Supersatz lösen' : '＋ Als Supersatz verbinden'}</button>`;
  };
  holder.innerHTML = L.length ? L.map((ex, i) => `
    <div class="ex-row ${ex.superset ? 'in-superset' : ''}" id="log-exercise-row-${i}">
      <span class="ex-row-name">${ex.superset ? `<span class="ss-badge" title="Supersatz">${supersetLabel(L, i, true)}</span>` : ''}${esc(exerciseName(ex.exerciseId))}</span>
      <input type="number" data-i="${i}" data-f="sets" value="${ex.sets}" placeholder="Sätze" class="ex-row-input" title="Sätze">
      <button type="button" class="ex-row-step" data-step="${i}" title="Zusätzlicher Satz">+</button>
      <input type="text" inputmode="numeric" data-i="${i}" data-f="reps" value="${esc(String(ex.reps))}" placeholder="Wdh" class="ex-row-input" title="Wiederholungen">
      <input type="number" data-i="${i}" data-f="weight" value="${ex.weight}" placeholder="kg" step="0.5" class="ex-row-input" title="Gewicht">
      <button type="button" class="ex-row-remove" data-remove="${i}">×</button>
    </div>
    ${linkHtml(i)}
  `).join('') : '<div class="list-empty" style="margin-bottom:14px;">Noch keine Übungen — Vorlage laden oder unten hinzufügen.</div>';
  holder.querySelectorAll('[data-ss-link]').forEach((btn) => {
    btn.onclick = () => {
      const i = Number(btn.dataset.ssLink);
      if (L[i].superset && L[i].superset === L[i + 1].superset) supersetUnlink(L, i, i + 1); else supersetLink(L, i, i + 1);
      renderLogExerciseRows();
    };
  });

  holder.querySelectorAll('input').forEach((inp) => {
    inp.oninput = () => {
      const i = Number(inp.dataset.i);
      const f = inp.dataset.f;
      logBuilder.exercises[i][f] = f === 'reps' ? inp.value : (Number(inp.value) || 0);
      saveDraft('log_exercises', logBuilder.exercises);
    };
  });
  holder.querySelectorAll('[data-step]').forEach((btn) => {
    btn.onclick = () => {
      const i = Number(btn.dataset.step);
      logBuilder.exercises[i].sets = (Number(logBuilder.exercises[i].sets) || 0) + 1;
      renderLogExerciseRows();
    };
  });
  holder.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.onclick = () => {
      logBuilder.exercises.splice(Number(btn.dataset.remove), 1);
      supersetCleanup(logBuilder.exercises);
      renderLogExerciseRows();
      const startBtn = document.getElementById('plan-start');
      if (startBtn) startBtn.disabled = !logBuilder.exercises.length;
      showFabStart('▶ STARTEN', 'plan-start');
    };
  });
}

/* Maschineneinstellungen (Sitzhöhe, ROM, Pin-Position...) braucht man JEDES
   Mal an derselben Maschine wieder — anders als Ausführung/Zielmuskeln (die
   man höchstens einmal nachschaut) gehört das direkt sichtbar zur aktiven
   Übung, nicht hinter dem ℹ-Umschalter versteckt. Wert kommt automatisch
   vom letzten Mal, da er dauerhaft pro Übung in exerciseSettings liegt.
   Standardmässig nur als kompakter Text angezeigt (nicht als leeres,
   mehrzeiliges Eingabefeld, das viel Platz frisst, auch wenn nichts oder
   nur ein kurzer Satz drinsteht) — erst der ✎-Button schaltet auf ein
   echtes, fokussiertes Textfeld um; nur EINE Übung ist je aktiv, daher
   reicht ein einzelnes modul-globales Flag statt einem pro Übung. */
let fsNoteEditing = false;

/* Kurze Trend-Übersicht direkt nach "Fertig & Speichern" — {name, symbol,
   cls} pro geloggter Übung dieser Session, bevor der Screen wieder in den
   normalen (leeren) Zustand zurückspringt. null = keine Übersicht aktiv. */
let fsRecap = null;
function fsMachineNoteHtml(exerciseId) {
  const note = exerciseSettings[exerciseId] || '';
  if (!fsNoteEditing) {
    return `
      <div class="fs-machine-note-view">
        <span class="fs-machine-note-text">${note ? esc(note) : 'Keine Maschineneinstellungen notiert.'}</span>
        <button type="button" class="ex-row-remove" id="fs-machine-note-edit" title="Maschineneinstellungen bearbeiten">✎</button>
      </div>
    `;
  }
  return `
    <div class="field fs-machine-note">
      <label>Maschineneinstellungen (optional)</label>
      <textarea data-machine-note="${exerciseId}" id="fs-machine-note-input" placeholder="z. B. Sitz Stufe 4, ROM oben eingeschränkt…">${esc(note)}</textarea>
    </div>
  `;
}

/* ---------- Ruhemodus (Akku) ----------
   Läuft ein Gym-Training und wurde 15 s nichts berührt, wird in der Pause und während eines Satzes alles schwarz bis
   auf eine gedämpfte grosse Uhr. Auf OLED-Displays braucht Schwarz praktisch keinen Strom; die Helligkeit selbst darf
   eine Web-App nicht ändern. Ein Tipp irgendwo weckt die Anzeige (der Tipp löst sonst nichts aus). Ton und Vibration
   am Pausenende laufen unverändert weiter. */
const DIM_AFTER_MS = 15000;
let dimLastTouch = Date.now();
function dimClockText() {
  // action: Knopf der Leiste, den der Ruhemodus direkt anbietet (ein Tipp weniger)
  if (fsPhase === 'resting') {
    const target = fsRestTargetSec(), left = target - fsRestTimer.seconds;
    const action = document.getElementById('fs-next-exercise') || document.getElementById('fs-next-set');
    const b = activeSetBuilder();
    const nextIdx = action && action.id === 'fs-next-exercise' ? Number(action.dataset.nextIdx) : (fsRoundStart(b) ?? b.activeIndex);
    return { label: 'Pause', time: fmtMinSec(fsRestTimer.seconds), sub: left > 0 ? `noch ${fmtMinSec(left)}` : 'Bereit', ready: left <= 0, action, ref: dimRefText(b.exercises[nextIdx]) };
  }
  if (fsPhase === 'working') {
    const b = activeSetBuilder();
    return { label: 'Satz läuft', time: fmtMinSec(fsWorkTimer.seconds), sub: '', ready: false, action: document.getElementById('fs-end-set'), ref: dimRefText(b.exercises[b.activeIndex]) };
  }
  return null;
}
// Ruhemodus: "Übung · Satz N" und darunter "letztes Mal …" (HTML)
function dimRefText(g) {
  if (!g) return '';
  const ref = fsSetGoal(g);
  const n = g.sets.length + 1;
  return `<span>${esc(exerciseName(g.exerciseId))} · Satz ${n}</span>${ref ? `<b>${FS_REF_LABEL[ref.kind]} ${esc(fsFmtSet(ref, ref.isTime))}</b>` : ''}`;
}
function dimTick() {
  const el = document.getElementById('dim-overlay');
  const info = document.body.classList.contains('training-locked') && state.route === 'log' ? dimClockText() : null;
  if (!info) { if (el) el.remove(); return; }
  if (!el && Date.now() - dimLastTouch < DIM_AFTER_MS) return;
  let ov = el;
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'dim-overlay';
    ov.innerHTML = '<div class="dim-total mono"></div><div class="dim-label"></div><div class="dim-time mono"></div><div class="dim-sub"></div><div class="dim-ref"></div><button type="button" class="dim-action dim-main"></button><button type="button" class="dim-action dim-switch">Übung wechseln</button><div class="dim-hint">Sonst irgendwo tippen zum Aufwecken</div>';
    document.body.appendChild(ov);
    // In der Pause direkt zur Übungswahl (wie "Übung wechseln" im Pausen-Bildschirm)
    ov.querySelector('.dim-switch').onclick = () => {
      ov.remove();
      dimLastTouch = Date.now();
      const sw = document.getElementById('fs-rest-switch');
      if (sw) sw.click();
      else if (logMode === 'execute') document.getElementById('fs-panel')?.scrollIntoView({ behavior: 'smooth' });
      else openFsPicker();
    };
    ov.querySelector('.dim-main').onclick = () => {
      const target = document.getElementById(ov.querySelector('.dim-main').dataset.target);
      ov.remove();
      dimLastTouch = Date.now();
      target?.click(); // noch in derselben Geste, damit "Satz beenden" die Zahlentastatur öffnen darf
    };
  }
  const actBtn = ov.querySelector('.dim-main');
  actBtn.hidden = !info.action;
  ov.querySelector('.dim-switch').hidden = fsPhase !== 'resting';
  if (info.action) {
    actBtn.dataset.target = info.action.id;
    actBtn.textContent = info.action.textContent.trim();
  }
  ov.querySelector('.dim-label').textContent = info.label;
  ov.querySelector('.dim-time').textContent = info.time;
  ov.querySelector('.dim-sub').textContent = info.sub;
  ov.querySelector('.dim-ref').innerHTML = info.ref || '';
  const b = activeSetBuilder();
  ov.querySelector('.dim-total').textContent = b && b.sessionStartedAt ? `Training gesamt ${fmtSessionClock(b.sessionStartedAt)}` : '';
  ov.classList.toggle('ready', info.ready);
}
// jede Berührung zählt als Aktivität; liegt der Ruhemodus an, weckt sie nur – der zugehörige Klick wird verschluckt,
// damit er nicht den Knopf unter der schwarzen Fläche auslöst (z. B. "Nächster Satz")
let dimWokeAt = 0;
const dimWake = (e) => {
  dimLastTouch = Date.now();
  const ov = document.getElementById('dim-overlay');
  if (!ov || e.target.closest?.('.dim-action')) return; // Knopf im Ruhemodus: normal auslösen
  dimWokeAt = Date.now();
  e.preventDefault(); e.stopPropagation();
  setTimeout(() => ov.remove(), 400);
};
['pointerdown', 'keydown', 'touchstart'].forEach((t) => window.addEventListener(t, dimWake, { capture: true, passive: false }));
['click', 'pointerup', 'touchend'].forEach((t) => window.addEventListener(t, (e) => {
  if (Date.now() - dimWokeAt < 700) { e.preventDefault(); e.stopPropagation(); }
}, { capture: true, passive: false }));
setInterval(dimTick, 1000);
