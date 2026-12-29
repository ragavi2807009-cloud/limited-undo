(function () {
  "use strict";

  const STORAGE_KEY = "limited_undo_progress_v1";

  const LEVELS = [
    // Level 1: Easy intro to movement, crates, destination pads, and 3 limited undos
    {
      name: "First Calibration",
      hint: "Push both crates onto the emerald target pads. You have 3 Undos.",
      maxUndos: 3,
      par: 6,
      map: [
        "#######",
        "#.....#",
        "#.$.O.#",
        "#.@.$O#",
        "#.....#",
        "#######"
      ]
    },
    // Level 2: Harder obstacles, corner traps, and multi-step routing (60s countdown)
    {
      name: "Corner Trap",
      hint: "Avoid pushing crates against dead-end corners. Solve before time runs out!",
      maxUndos: 3,
      par: 12,
      timeLimit: 60,
      map: [
        "########",
        "#..O...#",
        "#.$$.#.#",
        "#..#O..#",
        "#..@...#",
        "########"
      ]
    },
    {
      name: "Thin Ice",
      hint: "Cracked tiles collapse into pits the moment you or a crate leaves them.",
      maxUndos: 3,
      par: 10,
      map: [
        "########",
        "#O..~..#",
        "#..##$.#",
        "#.@~$.O#",
        "#......#",
        "########"
      ]
    },
    {
      name: "Chrono Shard",
      hint: "Hold the cyan switch down to open the gate. Purple shards grant +1 Undo.",
      maxUndos: 2,
      par: 13,
      map: [
        "#########",
        "#C..#..O#",
        "#.$.G.$.#",
        "#..S#...#",
        "#.@.#...#",
        "#########"
      ]
    },
    {
      name: "Gatekeeper",
      hint: "One crate must hold the switch so the second can pass through the gate.",
      maxUndos: 2,
      par: 15,
      map: [
        "##########",
        "#...#....#",
        "#.$S#..O.#",
        "#.$G.....#",
        "#..@#..C.#",
        "#...#....#",
        "##########"
      ]
    },
    {
      name: "Crumbling Vault",
      hint: "Plan your route across fragile tiles before opening the gate.",
      maxUndos: 2,
      par: 17,
      map: [
        "##########",
        "#O.~...C.#",
        "#..$#~~#.#",
        "#...G..O.#",
        "#.@$S#...#",
        "#....#...#",
        "##########"
      ]
    },
    {
      name: "Twin Locks",
      hint: "Three crates, two targets, one switch. Keep your undo charges safe.",
      maxUndos: 2,
      par: 39,
      map: [
        "###########",
        "#...#..O..#",
        "#.$S#.$#..#",
        "#...G..#.O#",
        "#.$.#..~..#",
        "#..@#.C...#",
        "###########"
      ]
    },
    {
      name: "Zero Margin",
      hint: "Final calibration: only 1 starting Undo charge. Make every move count.",
      maxUndos: 1,
      par: 19,
      map: [
        "###########",
        "#O.~.#.C..#",
        "#..#G#.$..#",
        "#.$.S..#O.#",
        "#..~.#$...#",
        "#.@..#....#",
        "###########"
      ]
    }
  ];

  // --- Synthesized Web Audio ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    tone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    step() {
      this.tone(240, 0.055, "triangle", 0.05, 170);
    }

    push(onTarget) {
      this.tone(155, 0.09, "square", 0.05, 95);
      if (onTarget) {
        this.tone(523.25, 0.14, "sine", 0.08, 659.25, 0.03);
      }
    }

    undo() {
      this.tone(480, 0.15, "sine", 0.08, 220);
      this.tone(320, 0.14, "triangle", 0.05, 160, 0.03);
    }

    crystal() {
      this.tone(587.33, 0.11, "sine", 0.08);
      this.tone(880, 0.18, "triangle", 0.08, null, 0.07);
    }

    crack() {
      this.tone(130, 0.12, "sawtooth", 0.045, 55);
    }

    gate(open) {
      this.tone(open ? 330 : 260, 0.12, "triangle", 0.06, open ? 520 : 180);
    }

    blocked() {
      this.tone(110, 0.09, "sawtooth", 0.05, 80);
    }

    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this.tone(n, 0.22, "triangle", 0.08, null, idx * 0.08);
      });
    }
  }

  // --- DOM References ---
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const canvasFrame = document.getElementById("canvasFrame");
  const toastBanner = document.getElementById("toastBanner");

  const hudLevelNum = document.getElementById("hudLevelNum");
  const hudLevelName = document.getElementById("hudLevelName");
  const hudHint = document.getElementById("hudHint");
  const undoHudBlock = document.getElementById("undoHudBlock");
  const hudUndoCount = document.getElementById("hudUndoCount");
  const undoPips = document.getElementById("undoPips");
  const hudMoves = document.getElementById("hudMoves");
  const hudPar = document.getElementById("hudPar");
  const hudCores = document.getElementById("hudCores");
  const hudTimerDivider = document.getElementById("hudTimerDivider");
  const hudTimerItem = document.getElementById("hudTimerItem");
  const hudTimer = document.getElementById("hudTimer");
  const hudScore = document.getElementById("hudScore");

  const btnUndo = document.getElementById("btnUndo");
  const btnUndoBadge = document.getElementById("btnUndoBadge");
  const btnRestart = document.getElementById("btnRestart");
  const btnPrevLevel = document.getElementById("btnPrevLevel");
  const btnNextLevel = document.getElementById("btnNextLevel");
  const btnLevels = document.getElementById("btnLevels");
  const btnMenu = document.getElementById("btnMenu");
  const btnHelp = document.getElementById("btnHelp");
  const btnSound = document.getElementById("btnSound");
  const soundGlyph = document.getElementById("soundGlyph");

  const mainMenu = document.getElementById("mainMenu");
  const btnMenuPlay = document.getElementById("btnMenuPlay");
  const btnMenuLevels = document.getElementById("btnMenuLevels");
  const btnMenuInstructions = document.getElementById("btnMenuInstructions");

  const winModal = document.getElementById("winModal");
  const winStars = document.getElementById("winStars");
  const winTitle = document.getElementById("winTitle");
  const winSubtitle = document.getElementById("winSubtitle");
  const winMoves = document.getElementById("winMoves");
  const winPar = document.getElementById("winPar");
  const winUndosLeft = document.getElementById("winUndosLeft");
  const winScore = document.getElementById("winScore");
  const btnWinReplay = document.getElementById("btnWinReplay");
  const btnWinNext = document.getElementById("btnWinNext");

  const loseModal = document.getElementById("loseModal");
  const btnLoseRetry = document.getElementById("btnLoseRetry");
  const btnLoseMenu = document.getElementById("btnLoseMenu");

  const levelsModal = document.getElementById("levelsModal");
  const levelGrid = document.getElementById("levelGrid");
  const btnCloseLevels = document.getElementById("btnCloseLevels");

  const helpModal = document.getElementById("helpModal");
  const btnCloseHelp = document.getElementById("btnCloseHelp");

  const sound = new SoundEngine();

  // --- Progress Persistence ---
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          currentLevel: Number.isInteger(parsed.currentLevel) ? parsed.currentLevel : 0,
          muted: Boolean(parsed.muted),
          completed: parsed.completed && typeof parsed.completed === "object" ? parsed.completed : {}
        };
      }
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }
    return { currentLevel: 0, muted: false, completed: {} };
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {
      // Ignore storage errors
    }
  }

  const progress = loadProgress();
  sound.muted = progress.muted;

  // --- Game State ---
  let currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, progress.currentLevel));
  let gridW = 0;
  let gridH = 0;
  let baseGrid = [];
  let targets = [];
  let switches = [];

  let player = { x: 0, y: 0 };
  let facing = { dx: 0, dy: 1 };
  let crates = []; // [{ id, x, y }]
  let brokenSet = new Set(); // "x,y"
  let crystalSet = new Set(); // "x,y"
  let moves = 0;
  let undosLeft = 0;
  let maxUndosForDisplay = 0;
  let bonusUndosCollected = 0;
  let history = [];
  let won = false;
  let timedOut = false;
  let timeLeft = null;
  let timerInterval = null;
  let prevGatesOpen = true;

  // Visual interpolation & VFX
  let visPlayer = { x: 0, y: 0 };
  let visCrates = new Map(); // id -> { x, y }
  let particles = [];
  let floatTexts = [];
  let shakeTime = 0;
  let toastTimer = null;

  function posKey(x, y) {
    return `${x},${y}`;
  }

  function showToast(text, variant = "") {
    toastBanner.textContent = text;
    toastBanner.className = "toast-banner visible" + (variant ? " " + variant : "");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.classList.remove("visible");
    }, 2000);
  }

  function spawnParticles(gx, gy, color, count = 12, speed = 2.4) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const mag = (0.4 + Math.random() * 0.8) * speed;
      particles.push({
        x: gx + 0.5,
        y: gy + 0.5,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: 1,
        decay: 0.028 + Math.random() * 0.02,
        size: 2.5 + Math.random() * 3,
        color
      });
    }
  }

  function spawnFloatText(gx, gy, text, color) {
    floatTexts.push({
      x: gx + 0.5,
      y: gy + 0.2,
      text,
      color,
      life: 1
    });
  }

  // Dynamic stage geometry: switches (S) toggle energy gates (G) open/closed
  function areGatesOpen(p = player, crateList = crates) {
    if (switches.length === 0) return true;
    return switches.every((sw) => {
      if (p.x === sw.x && p.y === sw.y) return true;
      return crateList.some((c) => c.x === sw.x && c.y === sw.y);
    });
  }

  function getCrateAt(x, y) {
    return crates.find((c) => c.x === x && c.y === y) || null;
  }

  function isTargetAt(x, y) {
    return targets.some((t) => t.x === x && t.y === y);
  }

  function loadLevel(idx) {
    currentLevelIdx = idx;
    progress.currentLevel = idx;
    saveProgress(progress);

    const lvl = LEVELS[idx];
    gridH = lvl.map.length;
    gridW = Math.max(...lvl.map.map((row) => row.length));

    baseGrid = [];
    targets = [];
    switches = [];
    crates = [];
    brokenSet = new Set();
    crystalSet = new Set();
    history = [];
    particles = [];
    floatTexts = [];
    moves = 0;
    won = false;
    timedOut = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    timeLeft = typeof lvl.timeLimit === "number" ? lvl.timeLimit : null;
    if (timeLeft !== null) {
      timerInterval = setInterval(() => {
        if (won || timedOut || isAnyModalOpen()) return;
        timeLeft = Math.max(0, timeLeft - 1);
        updateHud();
        if (timeLeft === 0) {
          timedOut = true;
          clearInterval(timerInterval);
          timerInterval = null;
          sound.blocked();
          showToast("Time's up! Press R to retry", "warn");
          loseModal.classList.remove("hidden");
        }
      }, 1000);
    }
    // Fixed number of undo opportunities per level (e.g. 3 rewinds in early sectors)
    undosLeft = lvl.maxUndos;
    maxUndosForDisplay = lvl.maxUndos;
    bonusUndosCollected = 0;
    facing = { dx: 0, dy: 1 };

    let nextCrateId = 1;

    for (let y = 0; y < gridH; y++) {
      baseGrid[y] = [];
      for (let x = 0; x < gridW; x++) {
        const ch = lvl.map[y][x] || " ";
        if (ch === "@" || ch === "+") {
          player = { x, y };
          baseGrid[y][x] = ch === "+" ? "O" : ".";
          if (ch === "+") targets.push({ x, y });
        } else if (ch === "$" || ch === "*") {
          crates.push({ id: nextCrateId++, x, y });
          baseGrid[y][x] = ch === "*" ? "O" : ".";
          if (ch === "*") targets.push({ x, y });
        } else if (ch === "O") {
          baseGrid[y][x] = "O";
          targets.push({ x, y });
        } else if (ch === "S") {
          baseGrid[y][x] = "S";
          switches.push({ x, y });
        } else if (ch === "C") {
          baseGrid[y][x] = ".";
          crystalSet.add(posKey(x, y));
        } else {
          baseGrid[y][x] = ch;
        }
      }
    }

    visPlayer = { x: player.x, y: player.y };
    visCrates = new Map();
    crates.forEach((c) => visCrates.set(c.id, { x: c.x, y: c.y }));
    prevGatesOpen = areGatesOpen();

    closeAllModals();
    resizeCanvas();
    updateHud();
  }

  /**
   * Record the current player position and board state before each move.
   */
  function snapshotState() {
    return {
      player: { x: player.x, y: player.y },
      facing: { dx: facing.dx, dy: facing.dy },
      crates: crates.map((c) => ({ id: c.id, x: c.x, y: c.y })),
      broken: new Set(brokenSet),
      crystals: new Set(crystalSet),
      moves
    };
  }

  function isCellBlocked(x, y, gatesOpenNow, ignoreGateIfCrate = false) {
    if (x < 0 || x >= gridW || y < 0 || y >= gridH) return true;
    const tile = baseGrid[y][x];
    if (tile === "#" || tile === " " || brokenSet.has(posKey(x, y))) return true;
    if (tile === "G" && !gatesOpenNow && !ignoreGateIfCrate) return true;
    return false;
  }

  /**
   * Move the player one grid cell at a time (dx, dy in {-1, 0, 1}),
   * pushing a crate if present and updating cracked tiles, crystals, and gates.
   */
  function tryMove(dx, dy) {
    if (won || timedOut || isAnyModalOpen()) return;

    const nx = player.x + dx;
    const ny = player.y + dy;
    facing = { dx, dy };

    const gatesOpenNow = areGatesOpen();
    const crateAtDest = getCrateAt(nx, ny);

    if (isCellBlocked(nx, ny, gatesOpenNow, Boolean(crateAtDest))) {
      sound.blocked();
      shakeTime = 0.14;
      if (nx >= 0 && nx < gridW && ny >= 0 && ny < gridH && baseGrid[ny][nx] === "G" && !gatesOpenNow && !crateAtDest) {
        showToast("Gate locked — hold the cyan switch down", "warn");
      }
      return;
    }

    const nKey = posKey(nx, ny);
    let pushedCrate = null;
    if (crateAtDest) {
      const bx = nx + dx;
      const by = ny + dy;
      if (isCellBlocked(bx, by, gatesOpenNow) || getCrateAt(bx, by)) {
        sound.blocked();
        shakeTime = 0.14;
        if (bx >= 0 && bx < gridW && by >= 0 && by < gridH && baseGrid[by][bx] === "G" && !gatesOpenNow) {
          showToast("Gate locked — cannot push crate through", "warn");
        }
        return;
      }
      pushedCrate = crateAtDest;
    }

    // Valid move: push snapshot before mutating
    history.push(snapshotState());

    const prevPlayerPos = { x: player.x, y: player.y };
    player.x = nx;
    player.y = ny;
    moves += 1;

    if (pushedCrate) {
      pushedCrate.x = nx + dx;
      pushedCrate.y = ny + dy;
      const landedOnTarget = isTargetAt(pushedCrate.x, pushedCrate.y);
      sound.push(landedOnTarget);
      spawnParticles(
        pushedCrate.x,
        pushedCrate.y,
        landedOnTarget ? "#10b981" : "#f59e0b",
        landedOnTarget ? 14 : 7,
        landedOnTarget ? 2.8 : 1.7
      );

      // Cracked tile breaks if crate moved off it
      if (baseGrid[ny][nx] === "~" && !brokenSet.has(nKey)) {
        brokenSet.add(nKey);
        sound.crack();
        spawnParticles(nx, ny, "#64748b", 10, 2.0);
        spawnFloatText(nx, ny, "CRACK!", "#94a3b8");
      }
    } else {
      sound.step();
    }

    // Cracked tile breaks if player moved off it
    const prevKey = posKey(prevPlayerPos.x, prevPlayerPos.y);
    if (baseGrid[prevPlayerPos.y][prevPlayerPos.x] === "~" && !brokenSet.has(prevKey)) {
      brokenSet.add(prevKey);
      sound.crack();
      spawnParticles(prevPlayerPos.x, prevPlayerPos.y, "#64748b", 10, 2.0);
      spawnFloatText(prevPlayerPos.x, prevPlayerPos.y, "CRACK!", "#94a3b8");
    }

    // Chrono-Crystal pickup (+1 Undo)
    if (crystalSet.has(nKey)) {
      crystalSet.delete(nKey);
      undosLeft += 1;
      bonusUndosCollected += 1;
      sound.crystal();
      spawnParticles(nx, ny, "#c084fc", 16, 3.0);
      spawnFloatText(nx, ny, "+1 UNDO", "#e9d5ff");
      showToast("+1 Undo Charge restored!", "bonus");
    }

    // Gate open/close feedback
    const gatesOpenAfter = areGatesOpen();
    if (gatesOpenAfter !== prevGatesOpen) {
      sound.gate(gatesOpenAfter);
      prevGatesOpen = gatesOpenAfter;
      showToast(gatesOpenAfter ? "Energy Gate opened" : "Energy Gate closed");
    }

    updateHud();
    checkWin();
  }

  /**
   * Reverse the player's previous movement when triggered by the Undo button or Z key.
   */
  function undoMove() {
    if (won || isAnyModalOpen()) return;

    if (history.length === 0) {
      showToast("At sector start — nothing to undo");
      return;
    }

    // Block undo when no rewinds remain and alert the player
    if (undosLeft <= 0) {
      sound.blocked();
      undoHudBlock.classList.remove("shake");
      void undoHudBlock.offsetWidth;
      undoHudBlock.classList.add("shake");
      showToast("No Undo charges left! Press R to restart", "warn");
      return;
    }

    const prev = history.pop();
    const hadCrystalNow = !crystalSet.has(posKey(player.x, player.y)) && prev.crystals.has(posKey(player.x, player.y));

    player = prev.player;
    facing = prev.facing;
    crates = prev.crates;
    brokenSet = prev.broken;
    crystalSet = prev.crystals;
    moves = prev.moves;
    undosLeft -= 1;

    // If undoing a move that collected a crystal, retract the bonus undo too so it can't be farmed
    if (hadCrystalNow) {
      undosLeft = Math.max(0, undosLeft - 1);
      bonusUndosCollected = Math.max(0, bonusUndosCollected - 1);
    }

    prevGatesOpen = areGatesOpen();
    sound.undo();
    canvasFrame.classList.remove("rewind-flash");
    void canvasFrame.offsetWidth;
    canvasFrame.classList.add("rewind-flash");

    spawnParticles(player.x, player.y, "#38bdf8", 14, 2.6);
    spawnFloatText(player.x, player.y, "REWIND", "#7dd3fc");
    updateHud();
  }

  /**
   * Complete the puzzle when every destination tile (O) is covered by a crate.
   */
  function checkWin() {
    const allCovered = targets.every((t) => crates.some((c) => c.x === t.x && c.y === t.y));
    if (!allCovered) return;

    won = true;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    sound.win();
    targets.forEach((t) => spawnParticles(t.x, t.y, "#10b981", 16, 3.0));

    const lvl = LEVELS[currentLevelIdx];
    let stars = 1;
    if (undosLeft > 0 || lvl.maxUndos === 0) stars = 2;
    if (moves <= lvl.par && undosLeft >= lvl.maxUndos) stars = 3;

    const baseScore = 500;
    const timeBonus = timeLeft !== null ? timeLeft * 10 : 0;
    const undoBonus = undosLeft * 150;
    const totalScore = baseScore + timeBonus + undoBonus;

    const prevRecord = progress.completed[currentLevelIdx];
    progress.completed[currentLevelIdx] = {
      stars: prevRecord ? Math.max(prevRecord.stars, stars) : stars,
      bestMoves: prevRecord ? Math.min(prevRecord.bestMoves, moves) : moves,
      bestScore: prevRecord && prevRecord.bestScore ? Math.max(prevRecord.bestScore, totalScore) : totalScore
    };
    saveProgress(progress);

    setTimeout(() => {
      winStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
      const isFinal = currentLevelIdx === LEVELS.length - 1;
      winTitle.textContent = isFinal ? "ALL SECTORS CALIBRATED!" : "SECTOR CALIBRATED";
      winSubtitle.textContent = isFinal
        ? "You mastered every Limited Undo puzzle!"
        : `Sector ${String(currentLevelIdx + 1).padStart(2, "0")} — ${lvl.name}`;
      winMoves.textContent = String(moves);
      winPar.textContent = String(lvl.par);
      winUndosLeft.textContent = String(undosLeft);
      winScore.textContent = String(totalScore);
      btnWinNext.textContent = isFinal ? "Replay from Sector 01" : "Next Sector →";
      winModal.classList.remove("hidden");
    }, 320);
  }

  // --- HUD & Modals ---
  function updateHud() {
    const lvl = LEVELS[currentLevelIdx];
    hudLevelNum.textContent = `${String(currentLevelIdx + 1).padStart(2, "0")} / ${String(LEVELS.length).padStart(2, "0")}`;
    hudLevelName.textContent = lvl.name;
    hudHint.textContent = lvl.hint;

    // Update on-screen remaining undo counter, button badge, and visual pips
    hudUndoCount.textContent = String(undosLeft);
    btnUndoBadge.textContent = String(undosLeft);

    const isEmpty = undosLeft <= 0;
    undoHudBlock.classList.toggle("empty", isEmpty);
    btnUndo.classList.toggle("depleted", isEmpty);
    btnUndo.disabled = history.length === 0 && !isEmpty;

    const totalPips = Math.max(maxUndosForDisplay + bonusUndosCollected, undosLeft);
    undoPips.innerHTML = "";
    for (let i = 0; i < totalPips; i++) {
      const pip = document.createElement("span");
      pip.className = "undo-pip";
      if (i >= undosLeft) {
        pip.classList.add("spent");
      } else if (i >= maxUndosForDisplay) {
        pip.classList.add("bonus");
      }
      undoPips.appendChild(pip);
    }
    if (totalPips === 0) {
      const none = document.createElement("span");
      none.style.fontSize = "0.78rem";
      none.style.color = "#fda4af";
      none.textContent = "Zero charges";
      undoPips.appendChild(none);
    }

    const coveredCount = targets.filter((t) => crates.some((c) => c.x === t.x && c.y === t.y)).length;
    hudMoves.textContent = String(moves);
    hudPar.textContent = String(lvl.par);
    hudCores.textContent = `${coveredCount} / ${targets.length}`;

    if (timeLeft !== null) {
      hudTimerDivider.style.display = "block";
      hudTimerItem.style.display = "block";
      hudTimer.textContent = `${timeLeft}s`;
      hudTimer.style.color = timeLeft <= 10 ? "#f43f5e" : "";
    } else {
      hudTimerDivider.style.display = "none";
      hudTimerItem.style.display = "none";
    }

    const liveScore = 500 + (timeLeft !== null ? timeLeft * 10 : 0) + undosLeft * 150;
    hudScore.textContent = String(liveScore);

    btnPrevLevel.disabled = currentLevelIdx === 0;
    btnNextLevel.disabled = currentLevelIdx === LEVELS.length - 1;
    soundGlyph.textContent = sound.muted ? "🔇" : "🔊";
    btnSound.setAttribute("aria-pressed", String(sound.muted));
  }

  function renderLevelSelect() {
    levelGrid.innerHTML = "";
    LEVELS.forEach((lvl, idx) => {
      const rec = progress.completed[idx];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-tile" + (idx === currentLevelIdx ? " active" : "");

      const starsText = rec ? "★".repeat(rec.stars) + "☆".repeat(3 - rec.stars) : "☆☆☆";
      const bestText = rec ? `Best: ${rec.bestMoves} moves` : `Par: ${lvl.par} • ${lvl.maxUndos} Undos`;

      btn.innerHTML = `
        <div class="level-tile-top">
          <span>SECTOR ${String(idx + 1).padStart(2, "0")}</span>
          <span class="level-tile-stars">${starsText}</span>
        </div>
        <div class="level-tile-name">${lvl.name}</div>
        <div class="level-tile-meta">${bestText}</div>
      `;
      btn.addEventListener("click", () => {
        mainMenu.classList.add("hidden");
        loadLevel(idx);
      });
      levelGrid.appendChild(btn);
    });
  }

  function isAnyModalOpen() {
    return (
      !mainMenu.classList.contains("hidden") ||
      !winModal.classList.contains("hidden") ||
      !loseModal.classList.contains("hidden") ||
      !levelsModal.classList.contains("hidden") ||
      !helpModal.classList.contains("hidden")
    );
  }

  function closeAllModals() {
    winModal.classList.add("hidden");
    loseModal.classList.add("hidden");
    levelsModal.classList.add("hidden");
    helpModal.classList.add("hidden");
  }

  // --- Canvas Sizing & Rendering ---
  let tileSize = 52;
  let boardOffsetX = 0;
  let boardOffsetY = 0;

  function resizeCanvas() {
    const frameWidth = Math.max(300, canvasFrame.clientWidth - 24);
    const maxHeight = Math.max(260, Math.min(460, window.innerHeight * 0.52));

    const maxTileW = Math.floor(frameWidth / gridW);
    const maxTileH = Math.floor(maxHeight / gridH);
    tileSize = Math.max(28, Math.min(64, maxTileW, maxTileH));

    const cssW = Math.max(frameWidth, gridW * tileSize);
    const cssH = Math.max(gridH * tileSize + 12, Math.min(maxHeight, gridH * tileSize + 24));

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    boardOffsetX = Math.floor((cssW - gridW * tileSize) / 2);
    boardOffsetY = Math.floor((cssH - gridH * tileSize) / 2);
  }

  function drawRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function renderFrame(timeMs) {
    const t = timeMs * 0.001;
    const cssW = canvas.clientWidth || gridW * tileSize;
    const cssH = canvas.clientHeight || gridH * tileSize;

    // Smooth visual interpolation
    const lerpSpeed = 0.28;
    visPlayer.x += (player.x - visPlayer.x) * lerpSpeed;
    visPlayer.y += (player.y - visPlayer.y) * lerpSpeed;
    crates.forEach((c) => {
      const vc = visCrates.get(c.id);
      if (vc) {
        vc.x += (c.x - vc.x) * lerpSpeed;
        vc.y += (c.y - vc.y) * lerpSpeed;
      } else {
        visCrates.set(c.id, { x: c.x, y: c.y });
      }
    });

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.save();

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - 0.016);
      const sx = (Math.random() - 0.5) * 6;
      const sy = (Math.random() - 0.5) * 6;
      ctx.translate(sx, sy);
    }

    ctx.translate(boardOffsetX, boardOffsetY);

    const gatesOpen = areGatesOpen();

    // 1. Draw Tiles
    for (let y = 0; y < gridH; y++) {
      for (let x = 0; x < gridW; x++) {
        const tile = baseGrid[y][x];
        if (tile === " ") continue;
        const px = x * tileSize;
        const py = y * tileSize;
        const key = posKey(x, y);

        if (tile === "#") {
          // Wall block
          ctx.fillStyle = "#1e293b";
          drawRoundedRect(px + 1, py + 1, tileSize - 2, tileSize - 2, 6);
          ctx.fill();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
          ctx.fillRect(px + 4, py + 4, tileSize - 8, 4);
          continue;
        }

        // Base Floor
        ctx.fillStyle = (x + y) % 2 === 0 ? "#0f172a" : "#111c33";
        ctx.fillRect(px, py, tileSize, tileSize);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, tileSize - 1, tileSize - 1);

        // Broken Pit
        if (brokenSet.has(key)) {
          ctx.fillStyle = "#05070e";
          drawRoundedRect(px + 3, py + 3, tileSize - 6, tileSize - 6, 6);
          ctx.fill();
          ctx.strokeStyle = "rgba(244, 63, 94, 0.32)";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(px + 10, py + 10);
          ctx.lineTo(px + tileSize - 10, py + tileSize - 10);
          ctx.moveTo(px + tileSize - 10, py + 10);
          ctx.lineTo(px + 10, py + tileSize - 10);
          ctx.strokeStyle = "rgba(244, 63, 94, 0.28)";
          ctx.stroke();
          continue;
        }

        // Cracked Floor
        if (tile === "~") {
          ctx.fillStyle = "rgba(100, 116, 139, 0.24)";
          drawRoundedRect(px + 3, py + 3, tileSize - 6, tileSize - 6, 5);
          ctx.fill();
          ctx.strokeStyle = "rgba(226, 232, 240, 0.32)";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(px + tileSize * 0.2, py + tileSize * 0.25);
          ctx.lineTo(px + tileSize * 0.52, py + tileSize * 0.48);
          ctx.lineTo(px + tileSize * 0.78, py + tileSize * 0.35);
          ctx.moveTo(px + tileSize * 0.52, py + tileSize * 0.48);
          ctx.lineTo(px + tileSize * 0.4, py + tileSize * 0.8);
          ctx.stroke();
        }

        // Target Pad
        if (tile === "O") {
          const pulse = 0.65 + 0.35 * Math.sin(t * 3.4);
          ctx.fillStyle = `rgba(16, 185, 129, ${0.14 + 0.08 * pulse})`;
          drawRoundedRect(px + 6, py + 6, tileSize - 12, tileSize - 12, 8);
          ctx.fill();
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.55 + 0.3 * pulse})`;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(px + tileSize / 2, py + tileSize / 2, tileSize * 0.13, 0, Math.PI * 2);
          ctx.fillStyle = "#34d399";
          ctx.fill();
        }

        // Switch
        if (tile === "S") {
          const pressed = (player.x === x && player.y === y) || Boolean(getCrateAt(x, y));
          ctx.fillStyle = pressed ? "rgba(56, 189, 248, 0.3)" : "rgba(56, 189, 248, 0.12)";
          drawRoundedRect(px + 7, py + 7, tileSize - 14, tileSize - 14, 9);
          ctx.fill();
          ctx.strokeStyle = pressed ? "#7dd3fc" : "#0284c7";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(px + tileSize / 2, py + tileSize / 2, tileSize * 0.14, 0, Math.PI * 2);
          ctx.fillStyle = pressed ? "#bae6fd" : "#38bdf8";
          ctx.fill();
        }

        // Gate
        if (tile === "G") {
          if (gatesOpen) {
            ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(px + 5, py + 5, tileSize - 10, tileSize - 10);
          } else {
            ctx.fillStyle = "rgba(14, 165, 233, 0.22)";
            drawRoundedRect(px + 3, py + 3, tileSize - 6, tileSize - 6, 5);
            ctx.fill();
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 2;
            ctx.stroke();
            // Energy bars
            ctx.beginPath();
            for (let b = 0.28; b <= 0.75; b += 0.22) {
              ctx.moveTo(px + 7, py + tileSize * b);
              ctx.lineTo(px + tileSize - 7, py + tileSize * b);
            }
            ctx.stroke();
          }
        }

        // Chrono Crystal (+1 Undo)
        if (crystalSet.has(key)) {
          const bob = Math.sin(t * 4) * 2.5;
          const cx = px + tileSize / 2;
          const cy = py + tileSize / 2 + bob;
          const r = tileSize * 0.26;

          ctx.save();
          ctx.shadowColor = "#c084fc";
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx + r * 0.78, cy);
          ctx.lineTo(cx, cy + r);
          ctx.lineTo(cx - r * 0.78, cy);
          ctx.closePath();
          ctx.fillStyle = "#a855f7";
          ctx.fill();
          ctx.strokeStyle = "#f3e8ff";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 2. Draw Crates
    crates.forEach((c) => {
      const vc = visCrates.get(c.id) || c;
      const px = vc.x * tileSize;
      const py = vc.y * tileSize;
      const onTarget = isTargetAt(c.x, c.y);
      const pad = Math.max(4, tileSize * 0.11);
      const size = tileSize - pad * 2;

      ctx.save();
      ctx.shadowColor = onTarget ? "rgba(16, 185, 129, 0.55)" : "rgba(245, 158, 11, 0.35)";
      ctx.shadowBlur = onTarget ? 14 : 8;

      const grad = ctx.createLinearGradient(px + pad, py + pad, px + pad + size, py + pad + size);
      if (onTarget) {
        grad.addColorStop(0, "#34d399");
        grad.addColorStop(1, "#059669");
      } else {
        grad.addColorStop(0, "#fbbf24");
        grad.addColorStop(1, "#d97706");
      }
      ctx.fillStyle = grad;
      drawRoundedRect(px + pad, py + pad, size, size, 8);
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = onTarget ? "#a7f3d0" : "#fde68a";
      ctx.stroke();

      // Inner core glyph
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(px + pad + size * 0.25, py + pad + size * 0.25, size * 0.5, size * 0.5);
      ctx.restore();
    });

    // 3. Draw Player
    {
      const cx = (visPlayer.x + 0.5) * tileSize;
      const cy = (visPlayer.y + 0.5) * tileSize;
      const r = tileSize * 0.34;

      ctx.save();
      ctx.shadowColor = "rgba(56, 189, 248, 0.7)";
      ctx.shadowBlur = 14;

      const grad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
      grad.addColorStop(0, "#e0f2fe");
      grad.addColorStop(0.55, "#38bdf8");
      grad.addColorStop(1, "#0284c7");

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "#bae6fd";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Directional visor
      ctx.shadowBlur = 0;
      const vx = cx + facing.dx * r * 0.42;
      const vy = cy + facing.dy * r * 0.42;
      ctx.beginPath();
      ctx.arc(vx, vy, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.restore();
    }

    // 4. Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * 0.03;
      p.y += p.vy * 0.03;
      p.life -= p.decay;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * tileSize, p.y * tileSize, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 5. Floating Text
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y -= 0.015;
      ft.life -= 0.02;
      if (ft.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = `700 ${Math.max(11, Math.round(tileSize * 0.24))}px "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x * tileSize, ft.y * tileSize);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
    requestAnimationFrame(renderFrame);
  }

  // --- Input Handling ---
  const DIR_MAP = {
    ArrowUp: [0, -1],
    KeyW: [0, -1],
    ArrowDown: [0, 1],
    KeyS: [0, 1],
    ArrowLeft: [-1, 0],
    KeyA: [-1, 0],
    ArrowRight: [1, 0],
    KeyD: [1, 0]
  };

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      closeAllModals();
      return;
    }

    if (!winModal.classList.contains("hidden")) {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        btnWinNext.click();
      } else if (e.code === "KeyR") {
        loadLevel(currentLevelIdx);
      }
      return;
    }

    if (isAnyModalOpen()) return;

    if (DIR_MAP[e.code]) {
      e.preventDefault();
      const [dx, dy] = DIR_MAP[e.code];
      tryMove(dx, dy);
    } else if (e.code === "KeyZ" || e.code === "KeyU" || e.code === "Backspace") {
      e.preventDefault();
      undoMove();
    } else if (e.code === "KeyR") {
      e.preventDefault();
      loadLevel(currentLevelIdx);
      showToast("Sector restarted");
    } else if (e.code === "KeyM") {
      btnSound.click();
    } else if (e.code === "KeyL") {
      renderLevelSelect();
      levelsModal.classList.remove("hidden");
    } else if (e.key === "?") {
      helpModal.classList.remove("hidden");
    }
  });

  // D-Pad & Action Buttons
  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = btn.getAttribute("data-dir");
      if (dir === "up") tryMove(0, -1);
      if (dir === "down") tryMove(0, 1);
      if (dir === "left") tryMove(-1, 0);
      if (dir === "right") tryMove(1, 0);
    });
  });

  btnUndo.addEventListener("click", undoMove);
  // Restart button resets current level, player position, timer, and undo count
  btnRestart.addEventListener("click", () => {
    loadLevel(currentLevelIdx);
    showToast("Sector restarted");
  });

  btnPrevLevel.addEventListener("click", () => {
    if (currentLevelIdx > 0) loadLevel(currentLevelIdx - 1);
  });

  btnNextLevel.addEventListener("click", () => {
    if (currentLevelIdx < LEVELS.length - 1) loadLevel(currentLevelIdx + 1);
  });

  btnMenu.addEventListener("click", () => {
    closeAllModals();
    mainMenu.classList.remove("hidden");
  });

  btnMenuPlay.addEventListener("click", () => {
    mainMenu.classList.add("hidden");
    resizeCanvas();
  });

  btnMenuLevels.addEventListener("click", () => {
    renderLevelSelect();
    levelsModal.classList.remove("hidden");
  });

  btnMenuInstructions.addEventListener("click", () => {
    helpModal.classList.remove("hidden");
  });

  btnLevels.addEventListener("click", () => {
    renderLevelSelect();
    levelsModal.classList.remove("hidden");
  });

  btnCloseLevels.addEventListener("click", closeAllModals);

  btnHelp.addEventListener("click", () => {
    helpModal.classList.remove("hidden");
  });

  btnCloseHelp.addEventListener("click", closeAllModals);

  btnSound.addEventListener("click", () => {
    sound.muted = !sound.muted;
    progress.muted = sound.muted;
    saveProgress(progress);
    updateHud();
  });

  btnWinReplay.addEventListener("click", () => loadLevel(currentLevelIdx));
  btnWinNext.addEventListener("click", () => {
    const nextIdx = currentLevelIdx < LEVELS.length - 1 ? currentLevelIdx + 1 : 0;
    loadLevel(nextIdx);
  });

  btnLoseRetry.addEventListener("click", () => loadLevel(currentLevelIdx));
  btnLoseMenu.addEventListener("click", () => {
    closeAllModals();
    mainMenu.classList.remove("hidden");
  });

  [winModal, levelsModal, helpModal].forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  // Touch swipe on canvas
  let touchStart = null;
  canvas.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  }, { passive: true });

  canvas.addEventListener("touchend", (e) => {
    if (!touchStart || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      tryMove(dx > 0 ? 1 : -1, 0);
    } else {
      tryMove(0, dy > 0 ? 1 : -1);
    }
  }, { passive: true });

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", resizeCanvas);

  // Boot
  loadLevel(currentLevelIdx);
  requestAnimationFrame(renderFrame);
})();
