// DOM Elements
const body = document.body;
const arena = document.getElementById('arena');
const arenaContainer = document.getElementById('arena-container');
const customCursor = document.getElementById('custom-cursor');
const scoreVal = document.getElementById('score-val');
const timeVal = document.getElementById('time-val');
const accuracyVal = document.getElementById('accuracy-val');
const highScoreVal = document.getElementById('high-score-val');
const actionBtn = document.getElementById('action-btn');
const actionBtnText = actionBtn.querySelector('span');
const actionBtnIcon = actionBtn.querySelector('svg');
const comboBanner = document.getElementById('combo-banner');
const comboCount = document.getElementById('combo-count');

// Overlays & Modals
const splashOverlay = document.getElementById('splash-overlay');
const splashPlayBtn = document.getElementById('splash-play-btn');
const pauseOverlay = document.getElementById('pause-overlay');
const resumeBtn = document.getElementById('resume-btn');
const modalOverlay = document.getElementById('modal-overlay');
const modalScore = document.getElementById('modal-score');
const modalAccuracy = document.getElementById('modal-accuracy');
const modalHits = document.getElementById('modal-hits');
const modalReaction = document.getElementById('modal-reaction');
const gradeVal = document.getElementById('grade-val');
const modeSummaryLabel = document.getElementById('mode-summary-label');
const retryBtn = document.getElementById('retry-btn');
const closeModalBtn = document.getElementById('close-modal-btn');
const homeBtn = document.getElementById('home-btn');
const resetBtn = document.getElementById('reset-btn');
const pauseHomeBtn = document.getElementById('pause-home-btn');
const pauseResetBtn = document.getElementById('pause-reset-btn');

// Mode & Theme selectors
const modeBtns = document.querySelectorAll('.mode-btn');
const themeBtns = document.querySelectorAll('.theme-btn');

// Audio Context (initialized on first click/interaction)
let audioCtx = null;

// Game State variables
let score = 0;
let hits = 0;
let misses = 0;
let totalClicks = 0;
let combo = 1;
let reactionTimes = [];
let timeLeft = 30.0;
let activeMode = 'classic';
let isPlaying = false;
let isPaused = false;
let activeTargets = [];

// Game loops / timers
let gameTimerId = null;
let spawnTimerId = null;

// Mode Configurations
const modeConfig = {
  classic: {
    spawnDelay: 900,      // ms between spawns
    lifetime: 1800,        // ms a block stays alive
    size: 44,             // px size
    points: 100
  },
  precision: {
    spawnDelay: 1100,
    lifetime: 2400,
    size: 20,
    points: 250
  },
  speed: {
    spawnDelay: 500,
    lifetime: 1000,
    size: 36,
    points: 150
  }
};

// High score store
let highScores = {
  classic: 0,
  precision: 0,
  speed: 0
};

// --- AUDIO SYNTHESIS ENGINE ---
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}

function playSound(type) {
  initAudio();
  if (!audioCtx) return;

  // Resume context if suspended (browser security)
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  const now = audioCtx.currentTime;

  if (type === 'hit') {
    // Sharp high-pitch pop sound
    osc.type = 'sine';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.05);
    
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
    
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (type === 'miss') {
    // Low hollow thud
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.linearRampToValueAtTime(90, now + 0.12);
    
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
    
    osc.start(now);
    osc.stop(now + 0.15);
  } else if (type === 'combo') {
    // High double chime
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, now); // E5
    osc.frequency.setValueAtTime(880.00, now + 0.06); // A5
    
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.setValueAtTime(0.12, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
    
    osc.start(now);
    osc.stop(now + 0.2);
  } else if (type === 'gameover') {
    // Elegant minor scale chime
    const freqs = [329.63, 293.66, 261.63, 196.00]; // E4, D4, C4, G3
    freqs.forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g);
      g.connect(audioCtx.destination);
      o.frequency.setValueAtTime(f, now + idx * 0.12);
      g.gain.setValueAtTime(0.1, now + idx * 0.12);
      g.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.12 + 0.25);
      o.start(now + idx * 0.12);
      o.stop(now + idx * 0.12 + 0.25);
    });
  } else if (type === 'highscore') {
    // Upbeat major scale arpeggio
    const freqs = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
    freqs.forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g);
      g.connect(audioCtx.destination);
      o.frequency.setValueAtTime(f, now + idx * 0.08);
      g.gain.setValueAtTime(0.12, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.08 + 0.3);
      o.start(now + idx * 0.08);
      o.stop(now + idx * 0.08 + 0.3);
    });
  }
}

// --- LOCAL STORAGE HANDLING ---
function loadHighScores() {
  const stored = localStorage.getItem('aimpulse_highscores');
  if (stored) {
    try {
      highScores = JSON.parse(stored);
    } catch (e) {
      console.error("Error parsing high scores, resetting.", e);
    }
  }
  updateHighScoreDisplay();
}

function saveHighScore() {
  if (score > highScores[activeMode]) {
    highScores[activeMode] = score;
    localStorage.setItem('aimpulse_highscores', JSON.stringify(highScores));
    updateHighScoreDisplay();
    return true; // Return true to indicate a new high score was set
  }
  return false;
}

function updateHighScoreDisplay() {
  highScoreVal.textContent = highScores[activeMode].toLocaleString();
}

// --- CUSTOM CURSOR TRACKER ---
function initCursor() {
  arenaContainer.addEventListener('mousemove', (e) => {
    const rect = arenaContainer.getBoundingClientRect();
    customCursor.style.left = `${e.clientX - rect.left}px`;
    customCursor.style.top = `${e.clientY - rect.top}px`;
  });

  arenaContainer.addEventListener('mouseenter', () => {
    customCursor.style.display = 'block';
  });

  arenaContainer.addEventListener('mouseleave', () => {
    customCursor.style.display = 'none';
  });

  arenaContainer.addEventListener('mousedown', () => {
    customCursor.classList.add('clicking');
  });

  arenaContainer.addEventListener('mouseup', () => {
    customCursor.classList.remove('clicking');
  });
}

// --- STATS UPDATE ---
function updateStatsUI() {
  scoreVal.textContent = score.toString().padStart(3, '0');
  timeVal.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
  
  const accuracy = totalClicks > 0 ? Math.round((hits / totalClicks) * 100) : 100;
  accuracyVal.textContent = `${accuracy}%`;

  // Dynamic colors for time critical moments
  if (timeLeft < 6) {
    timeVal.style.color = 'var(--accent)';
    timeVal.style.textShadow = '0 0 10px var(--accent-glow)';
  } else {
    timeVal.style.color = 'var(--text-main)';
    timeVal.style.textShadow = 'none';
  }

  // Update combo indicator
  if (combo > 1) {
    comboCount.textContent = `${combo}x`;
    comboBanner.classList.add('active');
  } else {
    comboBanner.classList.remove('active');
  }
}

// --- EXPLOSIONS & PARTICLES ---
function spawnParticles(x, y) {
  const particleCount = 12;
  const colors = [
    getComputedStyle(body).getPropertyValue('--primary').trim(),
    getComputedStyle(body).getPropertyValue('--secondary').trim(),
    getComputedStyle(body).getPropertyValue('--accent').trim()
  ];

  for (let i = 0; i < particleCount; i++) {
    const p = document.createElement('div');
    p.classList.add('particle');
    
    // Position at target center
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    
    // Random sizes
    const size = Math.random() * 4 + 4;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;

    arena.appendChild(p);

    // Random velocity trajectory
    const angle = Math.random() * Math.PI * 2;
    const velocity = Math.random() * 80 + 40;
    const dx = Math.cos(angle) * velocity;
    const dy = Math.sin(angle) * velocity;

    p.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(0)`, opacity: 0 }
    ], {
      duration: Math.random() * 400 + 300,
      easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)',
      fill: 'forwards'
    });

    setTimeout(() => p.remove(), 700);
  }
}

// Spawns rising floating indicators like +100
function spawnFloatingText(x, y, text) {
  const el = document.createElement('span');
  el.classList.add('floating-score');
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  
  arena.appendChild(el);
  setTimeout(() => el.remove(), 600);
}

// Spawns ripple rings for arena misses
function spawnRipple(x, y) {
  const r = document.createElement('div');
  r.classList.add('ripple');
  r.style.left = `${x}px`;
  r.style.top = `${y}px`;
  r.style.width = '60px';
  r.style.height = '60px';

  arena.appendChild(r);
  setTimeout(() => r.remove(), 400);
}

// --- TARGET GENERATION AND MANAGEMENT ---
function spawnTarget() {
  if (!isPlaying || isPaused) return;

  const config = modeConfig[activeMode];
  const target = document.createElement('div');
  target.classList.add('target-block');
  
  // Set sizes via variable
  target.style.setProperty('--target-size', `${config.size}px`);

  // Restrict bounds so targets don't spawn outside arena
  const arenaWidth = arena.clientWidth;
  const arenaHeight = arena.clientHeight;
  const margin = 20;

  const left = Math.max(margin, Math.min(arenaWidth - config.size - margin, Math.random() * arenaWidth));
  const top = Math.max(margin, Math.min(arenaHeight - config.size - margin, Math.random() * arenaHeight));

  target.style.left = `${left}px`;
  target.style.top = `${top}px`;
  target.dataset.spawnTime = performance.now();

  // Create decay visualization (a shrinking inner/outer ring)
  const decayRing = document.createElement('div');
  decayRing.classList.add('decay-ring');
  decayRing.style.animation = `target-pulse ${config.lifetime}ms linear forwards`;
  target.appendChild(decayRing);

  // Target Click Action
  target.addEventListener('mousedown', (e) => {
    e.stopPropagation(); // Avoid triggering arena (miss) click
    if (!isPlaying || isPaused) return;

    const hitTime = performance.now();
    const spawnTime = parseFloat(target.dataset.spawnTime);
    const reaction = Math.round(hitTime - spawnTime);
    reactionTimes.push(reaction);

    // Calculate score
    const basePoints = config.points;
    const pointsAwarded = basePoints * combo;
    score += pointsAwarded;
    hits++;
    totalClicks++;

    // Combo escalation chime
    if (combo % 5 === 0) {
      playSound('combo');
    } else {
      playSound('hit');
    }

    // Effects
    const centerX = left + config.size / 2;
    const centerY = top + config.size / 2;
    spawnParticles(centerX, centerY);
    spawnFloatingText(centerX, centerY, `+${pointsAwarded}`);
    
    // Escalating Combo
    combo++;

    // Cleanup target
    removeTarget(target);
    updateStatsUI();

    // Spawn replacement immediately to keep trainer intensive
    spawnTarget();
  });

  // Target Expiration timeout
  const timeoutId = setTimeout(() => {
    if (activeTargets.includes(target)) {
      // Missing target by expiration
      if (combo > 5) {
        playSound('miss');
      }
      combo = 1;
      misses++;
      // Note: We don't count expiration as a click to keep click accuracy fair, 
      // but we do count it as a miss for score-multiplier break.
      removeTarget(target);
      updateStatsUI();
    }
  }, config.lifetime);

  target.dataset.timeoutId = timeoutId;
  arena.appendChild(target);
  activeTargets.push(target);
}

function removeTarget(target) {
  // Clear the timeout
  const timeoutId = parseInt(target.dataset.timeoutId);
  clearTimeout(timeoutId);

  // Remove element from DOM
  target.remove();

  // Remove from active array
  activeTargets = activeTargets.filter(t => t !== target);
}

function clearAllTargets() {
  activeTargets.forEach(t => {
    clearTimeout(parseInt(t.dataset.timeoutId));
    t.remove();
  });
  activeTargets = [];
}

// --- ARENA (MISS) CLICK HANDLER ---
function handleArenaClick(e) {
  if (!isPlaying || isPaused) return;
  
  // Create ripple at click location
  const rect = arena.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  spawnRipple(x, y);
  playSound('miss');

  misses++;
  totalClicks++;
  combo = 1;

  updateStatsUI();
}

// --- GAME STATE CONTROLS ---
function startGame() {
  if (isPlaying) return;

  initAudio();
  clearAllTargets();

  // Hide splash overlay if it's visible
  if (splashOverlay.style.display !== 'none') {
    splashOverlay.style.opacity = '0';
    setTimeout(() => {
      splashOverlay.style.display = 'none';
    }, 400);
  }

  // Reset variables
  score = 0;
  hits = 0;
  misses = 0;
  totalClicks = 0;
  combo = 1;
  reactionTimes = [];
  timeLeft = 30.0;

  isPlaying = true;
  isPaused = false;

  // Toggle button state
  actionBtnText.textContent = "Pause Trainer";
  actionBtnIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
  
  // Disable configuration menus during gameplay
  modeBtns.forEach(btn => btn.setAttribute('disabled', 'true'));

  // Start timers
  const config = modeConfig[activeMode];
  
  // Clock timer (updates every 100ms)
  gameTimerId = setInterval(() => {
    timeLeft -= 0.1;
    if (timeLeft <= 0) {
      endGame();
    }
    updateStatsUI();
  }, 100);

  // Initial spawner
  spawnTarget();
  spawnTarget();

  // Continuous Spawner
  spawnTimerId = setInterval(() => {
    if (activeTargets.length < 3) {
      spawnTarget();
    }
  }, config.spawnDelay);

  updateStatsUI();
}

function pauseGame() {
  if (!isPlaying || isPaused) return;

  isPaused = true;
  pauseOverlay.classList.add('active');

  actionBtnText.textContent = "Resume Trainer";
  actionBtnIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"></polygon>';

  // Pause spawning timers
  clearInterval(spawnTimerId);
  clearInterval(gameTimerId);

  // Freeze target decay animations in CSS
  activeTargets.forEach(target => {
    const ring = target.querySelector('.decay-ring');
    if (ring) ring.style.animationPlayState = 'paused';
  });
}

function resumeGame() {
  if (!isPlaying || !isPaused) return;

  isPaused = false;
  pauseOverlay.classList.remove('active');

  actionBtnText.textContent = "Pause Trainer";
  actionBtnIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';

  // Re-enable target decay animations in CSS
  activeTargets.forEach(target => {
    const ring = target.querySelector('.decay-ring');
    if (ring) ring.style.animationPlayState = 'running';
  });

  const config = modeConfig[activeMode];

  // Re-start game timers
  gameTimerId = setInterval(() => {
    timeLeft -= 0.1;
    if (timeLeft <= 0) {
      endGame();
    }
    updateStatsUI();
  }, 100);

  spawnTimerId = setInterval(() => {
    if (activeTargets.length < 3) {
      spawnTarget();
    }
  }, config.spawnDelay);
}

function togglePlayState() {
  if (!isPlaying) {
    startGame();
  } else if (isPaused) {
    resumeGame();
  } else {
    pauseGame();
  }
}

function endGame() {
  isPlaying = false;
  isPaused = false;

  clearInterval(spawnTimerId);
  clearInterval(gameTimerId);
  clearAllTargets();

  // Reset Control Button
  actionBtnText.textContent = "Start Game";
  actionBtnIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"></polygon>';
  modeBtns.forEach(btn => btn.removeAttribute('disabled'));

  // Calculate final metrics
  const accuracy = totalClicks > 0 ? Math.round((hits / totalClicks) * 100) : 0;
  const avgReaction = reactionTimes.length > 0 
    ? Math.round(reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length) 
    : 0;

  // Grade Evaluation
  let grade = 'F';
  if (hits > 0) {
    if (accuracy >= 95 && hits >= 30) grade = 'S';
    else if (accuracy >= 90 && hits >= 20) grade = 'A';
    else if (accuracy >= 80 && hits >= 15) grade = 'B';
    else if (accuracy >= 70) grade = 'C';
    else grade = 'D';
  }

  // Populate scorecard
  modalScore.textContent = score.toLocaleString();
  modalAccuracy.textContent = `${accuracy}%`;
  modalHits.textContent = hits;
  modalReaction.textContent = `${avgReaction}ms`;
  gradeVal.textContent = grade;
  modeSummaryLabel.textContent = `${activeMode.charAt(0).toUpperCase() + activeMode.slice(1)} Mode`;

  // Sound feedback
  const isNewHighScore = saveHighScore();
  if (isNewHighScore) {
    playSound('highscore');
    // Visual celebration: add a class to the grade or modal
    modalScore.innerHTML = `${score.toLocaleString()} <span style="font-size: 0.65rem; color: var(--accent); display: block; margin-top: 4px; letter-spacing: 0.5px; animation: target-pulse 1s infinite;">NEW RECORD</span>`;
  } else {
    playSound('gameover');
  }

  // Open Game Over panel
  modalOverlay.classList.add('active');
}

// --- EVENT LISTENERS ---
window.addEventListener('load', () => {
  loadHighScores();
  initCursor();
});

// Splash Play Trigger (enters arena/dashboard without starting the game)
splashPlayBtn.addEventListener('click', () => {
  splashOverlay.style.opacity = '0';
  setTimeout(() => {
    splashOverlay.style.display = 'none';
  }, 400);
  initAudio();
});

// Home Button Click Handler
homeBtn.addEventListener('click', () => {
  isPlaying = false;
  isPaused = false;
  clearInterval(spawnTimerId);
  clearInterval(gameTimerId);
  clearAllTargets();
  
  // Hide overlays
  pauseOverlay.classList.remove('active');
  modalOverlay.classList.remove('active');
  
  // Show splash welcome screen
  splashOverlay.style.display = 'flex';
  setTimeout(() => {
    splashOverlay.style.opacity = '1';
  }, 10);
  
  // Reset Action button status
  actionBtnText.textContent = "Start Game";
  actionBtnIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"></polygon>';
  modeBtns.forEach(btn => btn.removeAttribute('disabled'));
  
  // Reset Stats
  score = 0;
  hits = 0;
  misses = 0;
  totalClicks = 0;
  combo = 1;
  reactionTimes = [];
  timeLeft = 30.0;
  updateStatsUI();
  
  if (audioCtx) playSound('miss');
});

// Reset Button Click Handler
resetBtn.addEventListener('click', () => {
  initAudio();
  const wasPlaying = isPlaying || isPaused;
  
  // Clean active session
  isPlaying = false;
  isPaused = false;
  clearInterval(spawnTimerId);
  clearInterval(gameTimerId);
  clearAllTargets();
  
  pauseOverlay.classList.remove('active');
  modalOverlay.classList.remove('active');
  
  // Reset variables
  score = 0;
  hits = 0;
  misses = 0;
  totalClicks = 0;
  combo = 1;
  reactionTimes = [];
  timeLeft = 30.0;
  updateStatsUI();
  
  if (wasPlaying) {
    // Instantly restart game
    startGame();
  } else {
    // Play a reset sound
    playSound('hit');
  }
});

// Resume overlays
resumeBtn.addEventListener('click', resumeGame);

if (pauseHomeBtn) {
  pauseHomeBtn.addEventListener('click', () => {
    homeBtn.click();
  });
}

if (pauseResetBtn) {
  pauseResetBtn.addEventListener('click', () => {
    resetBtn.click();
  });
}

// Arena clicks
arena.addEventListener('mousedown', handleArenaClick);

// Control Sidebar triggers
actionBtn.addEventListener('click', togglePlayState);

// Mode button triggers
modeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    if (isPlaying) return;

    modeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeMode = btn.dataset.mode;
    
    updateHighScoreDisplay();
    
    // Update labels and hints based on configuration sizes/speeds
    const config = modeConfig[activeMode];
    let desc = "";
    if (activeMode === 'classic') desc = "Click targets as fast and accurately as possible before the timer runs out. Build a combo to multiply your score!";
    else if (activeMode === 'precision') desc = "Smol blocks! Hit tiny targets with precise cursor clicks. Higher reward but harder hits.";
    else if (activeMode === 'speed') desc = "Rapid spawns! Click targets at lightning speeds before they decay. High intensity focus.";
    
    document.querySelector('.splash-desc').textContent = desc;
  });
});

// Theme switcher triggers
themeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    themeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    // Remove all theme classes
    body.className = '';
    
    const theme = btn.dataset.theme;
    if (theme !== 'cyber') {
      body.classList.add(`theme-${theme}`);
    }
  });
});

// Escape key Pause binding
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (isPlaying) {
      if (isPaused) {
        resumeGame();
      } else {
        pauseGame();
      }
    }
  }
});

// Scorecard CTA buttons
retryBtn.addEventListener('click', () => {
  modalOverlay.classList.remove('active');
  startGame();
});

closeModalBtn.addEventListener('click', () => {
  modalOverlay.classList.remove('active');
  updateStatsUI();
});
