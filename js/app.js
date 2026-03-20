
// ============================================================
//  Tamil Kids Quiz - app.js
// ============================================================

const CORRECT_MSGS = ["வாழ்த்துகள்! 🎉", "சிறப்பு! ✨", "நன்று! 👏"];
const WRONG_MSG = "தவறு ❌";

let questionsData = null;
let state = {
  player: { name: '', dob: '' },
  currentStage: null,
  currentQuestion: 0,
  score: 0,
  starsThisStage: 0,
  consecutiveCorrect: 0,
  stageResults: {},   // { stageId: { score, total, stars, completed } }
  soundEnabled: true
};

// ---- Audio (Web Audio API) ----
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function getAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
  return audioCtx;
}

function playTone(freq, dur, type='sine', vol=0.3) {
  if (!state.soundEnabled) return;
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur);
  } catch(e){}
}

function playCorrect() {
  playTone(523, 0.1); 
  setTimeout(()=>playTone(659, 0.1), 100);
  setTimeout(()=>playTone(784, 0.2), 200);
}

function playWrong() {
  playTone(200, 0.3, 'sawtooth', 0.2);
  setTimeout(()=>playTone(150, 0.3, 'sawtooth', 0.15), 200);
}

function playClick() { playTone(880, 0.07, 'sine', 0.2); }

function playStageComplete() {
  const notes = [523,659,784,1047];
  notes.forEach((n,i) => setTimeout(()=>playTone(n, 0.15, 'triangle', 0.4), i*120));
}

function playFinalComplete() {
  const melody = [523,659,784,659,784,1047,1175,1047];
  melody.forEach((n,i) => setTimeout(()=>playTone(n, 0.18, 'triangle', 0.45), i*140));
}

// ---- Background Animations ----
function createBackground() {
  const bg = document.querySelector('.bubble-container');
  const colors = ['#FF6B6B','#4ECDC4','#FFE66D','#A29BFE','#FD79A8','#55EFC4'];
  for (let i = 0; i < 18; i++) {
    const b = document.createElement('div');
    b.className = 'bubble';
    const size = 30 + Math.random() * 80;
    b.style.cssText = `width:${size}px;height:${size}px;left:${Math.random()*100}%;
      background:${colors[Math.floor(Math.random()*colors.length)]};
      animation-duration:${8+Math.random()*15}s;animation-delay:${-Math.random()*20}s;`;
    bg.appendChild(b);
  }
}

function createStars() {
  const sb = document.querySelector('.star-bg');
  for (let i = 0; i < 60; i++) {
    const s = document.createElement('div');
    s.className = 'star-dot';
    const size = 1 + Math.random() * 3;
    s.style.cssText = `width:${size}px;height:${size}px;top:${Math.random()*100}%;left:${Math.random()*100}%;
      animation-duration:${1.5+Math.random()*3}s;animation-delay:${Math.random()*3}s;`;
    sb.appendChild(s);
  }
}

// ---- Screens ----
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  
  const btnBack = document.getElementById('btnBack');
  if (btnBack) {
    btnBack.style.display = (id === 'welcomeScreen') ? 'none' : 'block';
  }
}

function handleBack() {
  playClick();
  const screenId = document.querySelector('.screen.active').id;
  if (screenId === 'stageSelectScreen') {
    showScreen('welcomeScreen');
  } else if (screenId === 'quizScreen') {
    // If they exit quiz midway, we should maybe ask them or just go back. 
    // Going back simply shows the stage select.
    showStageSelect();
  } else if (screenId === 'stageCompleteScreen') {
    showStageSelect();
  } else if (screenId === 'finalScreen') {
    showStageSelect();
  }
}

// ---- Tamil Text-to-Speech ----
let currentSpeech = null;

function speakTamil(text, btn) {
  if (!window.speechSynthesis) return;

  // Stop any ongoing speech
  window.speechSynthesis.cancel();
  if (currentSpeech) {
    currentSpeech = null;
    document.querySelectorAll('.speaker-btn').forEach(b => b.classList.remove('speaking'));
  }

  const utterance = new SpeechSynthesisUtterance(text);

  // Try to find a Tamil voice
  const voices = window.speechSynthesis.getVoices();
  const tamilVoice = voices.find(v => v.lang && (v.lang.startsWith('ta') || v.lang.includes('Tamil')));
  if (tamilVoice) utterance.voice = tamilVoice;

  utterance.lang = 'ta-IN';
  utterance.rate = 0.85;
  utterance.pitch = 1;
  utterance.volume = 1;

  currentSpeech = utterance;
  if (btn) btn.classList.add('speaking');

  utterance.onend = () => {
    if (btn) btn.classList.remove('speaking');
    currentSpeech = null;
  };
  utterance.onerror = () => {
    if (btn) btn.classList.remove('speaking');
    currentSpeech = null;
  };

  window.speechSynthesis.speak(utterance);
}

// Pre-load voices
if (window.speechSynthesis) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    window.speechSynthesis.getVoices();
  });
}

// ---- Player Profile Storage (per-user key) ----
function getPlayerKey(name, dob) {
  return 'tamilPlayer_' + btoa(encodeURIComponent(name + '|' + dob));
}

function savePlayerProfile() {
  const key = getPlayerKey(state.player.name, state.player.dob);
  const profile = {
    name: state.player.name,
    dob: state.player.dob,
    stageResults: state.stageResults,
    lastPlayed: new Date().toISOString()
  };
  localStorage.setItem(key, JSON.stringify(profile));
}

function loadPlayerProfile(name, dob) {
  try {
    const key = getPlayerKey(name, dob);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch(e) { return null; }
}

// ---- Download Player Data ----
function downloadPlayerData() {
  const totalStars = Object.values(state.stageResults).reduce((a,s) => a+(s.stars||0), 0);
  const totalScore = Object.values(state.stageResults).reduce((a,s) => a+(s.score||0), 0);
  const totalQ = Object.values(state.stageResults).reduce((a,s) => a+(s.total||0), 0);
  const pct = totalQ > 0 ? Math.round((totalScore/totalQ)*100) : 0;

  const stageLines = questionsData ? questionsData.stages.map(stage => {
    const r = state.stageResults[stage.id];
    if (r) return `  ${stage.name} (${stage.title}): ${r.score}/${r.total} — ${r.pct}% — ⭐ ${r.stars}`;
    return `  ${stage.name} (${stage.title}): முடிக்கவில்லை`;
  }).join('\n') : '';

  const text = `தமிழ் கேள்வி விளையாட்டு — வீரர் தரவு
==========================================
பெயர்       : ${state.player.name}
பிறந்த தேதி : ${state.player.dob}
பதிவிறக்கம் : ${new Date().toLocaleString('ta-IN')}

மொத்த நட்சத்திரங்கள் : ${totalStars}
மொத்த சரியான விடைகள் : ${totalScore}/${totalQ}
சதவிகிதம்           : ${pct}%

நிலை வாரியான முடிவுகள்:
${stageLines}
`;

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.player.name}_quiz_data.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---- Local Storage ----
function saveProgress() {
  const save = {
    player: state.player,
    stageResults: state.stageResults,
    timestamp: Date.now()
  };
  localStorage.setItem('tamilQuizProgress', JSON.stringify(save));
  // Also save to per-player profile
  savePlayerProfile();
}

function loadProgress() {
  try {
    const raw = localStorage.getItem('tamilQuizProgress');
    if (raw) {
      const save = JSON.parse(raw);
      state.player = save.player || { name:'', dob:'' };
      state.stageResults = save.stageResults || {};
    }
  } catch(e) {}
}

function getAllPlayers() {
  try {
    const raw = localStorage.getItem('tamilQuizAllPlayers');
    return raw ? JSON.parse(raw) : [];
  } catch(e) { return []; }
}

function savePlayerToLeaderboard() {
  const players = getAllPlayers();
  const totalStars = Object.values(state.stageResults).reduce((a,s) => a + (s.stars||0), 0);
  const totalScore = Object.values(state.stageResults).reduce((a,s) => a + (s.score||0), 0);
  const entry = { name: state.player.name, dob: state.player.dob, stars: totalStars, score: totalScore, date: new Date().toLocaleDateString('ta-IN') };
  
  // update or add
  const idx = players.findIndex(p => p.name === state.player.name && p.dob === state.player.dob);
  if (idx >= 0) players[idx] = entry;
  else players.push(entry);
  
  players.sort((a,b) => b.stars - a.stars || b.score - a.score);
  localStorage.setItem('tamilQuizAllPlayers', JSON.stringify(players.slice(0,20)));
}

// ---- Welcome Screen ----
function initWelcome() {
  loadProgress();
  const nameInp = document.getElementById('playerName');
  const dobInp = document.getElementById('playerDob');

  if (state.player.name) {
    nameInp.value = state.player.name;
    dobInp.value = state.player.dob;
  }

  // Check for returning player on input change
  function checkReturningPlayer() {
    const name = nameInp.value.trim();
    const dob = dobInp.value;
    const returnBanner = document.getElementById('returningPlayerBanner');
    if (name && dob) {
      const profile = loadPlayerProfile(name, dob);
      if (profile) {
        const totalStars = Object.values(profile.stageResults || {}).reduce((a,s) => a+(s.stars||0), 0);
        const completed = Object.values(profile.stageResults || {}).filter(r=>r.completed).length;
        returnBanner.innerHTML = `
          <div class="return-info">
            <span class="return-icon">👋</span>
            <div>
              <div class="return-title">மீண்டும் வரவேற்கிறோம், ${name}!</div>
              <div class="return-stats">⭐ ${totalStars} நட்சத்திரங்கள் · ✅ ${completed} நிலைகள் முடிந்தன</div>
            </div>
          </div>
          <button class="btn-download-data" id="btnDownloadData">📥 தரவு பதிவிறக்கம்</button>
        `;
        returnBanner.style.display = 'flex';
        document.getElementById('btnDownloadData').onclick = (e) => {
          e.stopPropagation();
          // Temporarily load this player's data for download
          const prevResults = state.stageResults;
          const prevPlayer = state.player;
          state.stageResults = profile.stageResults || {};
          state.player = { name: profile.name, dob: profile.dob };
          downloadPlayerData();
          state.stageResults = prevResults;
          state.player = prevPlayer;
        };
      } else {
        returnBanner.style.display = 'none';
      }
    } else {
      returnBanner.style.display = 'none';
    }
  }

  nameInp.addEventListener('input', checkReturningPlayer);
  dobInp.addEventListener('change', checkReturningPlayer);

  // Run check immediately in case fields are pre-filled
  if (nameInp.value && dobInp.value) checkReturningPlayer();

  document.getElementById('btnStart').onclick = () => {
    const name = nameInp.value.trim();
    const dob = dobInp.value;
    if (!name) { nameInp.style.borderColor='#FF6B6B'; nameInp.focus(); return; }
    if (!dob) { dobInp.style.borderColor='#FF6B6B'; dobInp.focus(); return; }
    playClick();

    // Load saved profile if exists
    const profile = loadPlayerProfile(name, dob);
    state.player = { name, dob };
    if (profile && profile.stageResults) {
      state.stageResults = profile.stageResults;
    } else {
      state.stageResults = {};
    }
    saveProgress();
    showStageSelect();
  };
}

// ---- Stage Select ----
function showStageSelect() {
  showScreen('stageSelectScreen');
  
  document.getElementById('playerGreeting').textContent = `வணக்கம், ${state.player.name}! 👋`;
  
  const grid = document.getElementById('stagesGrid');
  grid.innerHTML = '';
  
  questionsData.stages.forEach((stage, i) => {
    const result = state.stageResults[stage.id] || {};
    const isLocked = i > 0 && !state.stageResults[questionsData.stages[i-1].id]?.completed;
    const isCompleted = result.completed;
    
    const card = document.createElement('div');
    card.className = 'stage-card' + (isLocked?' locked':'') + (isCompleted?' completed':'');
    card.style.setProperty('--stage-color', stage.color);
    
    const stars = result.stars || 0;
    let starsHtml = '';
    for (let s=0; s < (stage.questions?.length || 20); s++) {
      starsHtml += `<span class="stage-star">${s < stars ? '⭐' : '☆'}</span>`;
    }
    
    card.innerHTML = `
      <span class="stage-emoji">${stage.emoji}</span>
      <div class="stage-name">${stage.name}</div>
      <div class="stage-title-small">${stage.title}</div>
      ${isLocked ? '<span class="lock-icon">🔒</span>' : `<div class="stage-stars" style="max-height:40px;overflow:hidden">${isCompleted ? '✅ முடிந்தது' : (stars > 0 ? `⭐ ${stars}` : '▶ தொடங்கு')}</div>`}
    `;
    
    if (!isLocked) {
      card.onclick = () => { playClick(); startStage(stage.id); };
    }
    
    grid.appendChild(card);
  });
  
  // Progress
  const completed = Object.values(state.stageResults).filter(r=>r.completed).length;
  const total = questionsData.stages.length;
  const pct = Math.round((completed/total)*100);
  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('progressPercent').textContent = `${pct}% முடிந்தது (${completed}/${total} நிலைகள்)`;
}

// ---- Quiz ----
function startStage(stageId) {
  const stage = questionsData.stages.find(s => s.id === stageId);
  if (!stage) return;
  
  state.currentStage = stage;
  state.currentQuestion = 0;
  state.score = 0;
  state.starsThisStage = 0;
  state.consecutiveCorrect = 0;
  
  showScreen('quizScreen');
  
  // Set stage color
  document.getElementById('quizScreen').style.setProperty('--stage-color', stage.color);
  document.getElementById('quizStageBadge').textContent = stage.name + ' ' + stage.emoji;
  document.getElementById('quizStageBadge').style.background = stage.color;
  
  renderQuestion();
}

function renderQuestion() {
  const stage = state.currentStage;
  const q = stage.questions[state.currentQuestion];
  const total = stage.questions.length;
  const qNum = state.currentQuestion + 1;
  
  document.getElementById('questionCount').textContent = `கேள்வி ${qNum} / ${total}`;
  document.getElementById('questionProgress').style.width = `${(qNum/total)*100}%`;
  
  document.getElementById('questionNumber').textContent = `கேள்வி ${qNum}`;

  // Question text with speaker button
  const questionTextEl = document.getElementById('questionText');
  questionTextEl.innerHTML = '';

  const speakerBtn = document.createElement('button');
  speakerBtn.className = 'speaker-btn';
  speakerBtn.setAttribute('title', 'கேள்வியை படி');
  speakerBtn.innerHTML = '🔊';
  speakerBtn.onclick = (e) => {
    e.stopPropagation();
    speakTamil(q.question, speakerBtn);
  };

  const qTextSpan = document.createElement('span');
  qTextSpan.className = 'question-text-content';
  qTextSpan.textContent = q.question;

  questionTextEl.appendChild(speakerBtn);
  questionTextEl.appendChild(qTextSpan);
  
  // Stars row
  const starsRow = document.getElementById('starsRow');
  starsRow.innerHTML = '';
  for (let i=0; i < state.starsThisStage; i++) {
    const star = document.createElement('span');
    star.className = 'star-earned';
    star.textContent = '⭐';
    star.style.animationDelay = '0s';
    starsRow.appendChild(star);
  }
  
  // Options
  const grid = document.getElementById('optionsGrid');
  grid.innerHTML = '';
  const labels = ['அ)', 'ஆ)', 'இ)', 'ஈ)'];
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.innerHTML = `<span>${labels[i]} ${opt}</span>`;
    btn.onclick = () => answerQuestion(i, btn, q.answer);
    grid.appendChild(btn);
  });
  
  // Animate card in
  document.getElementById('questionCard').style.animation = 'none';
  requestAnimationFrame(() => { document.getElementById('questionCard').style.animation = ''; });
}

function answerQuestion(chosen, btn, correct) {
  const allBtns = document.querySelectorAll('.option-btn');
  allBtns.forEach(b => b.disabled = true);
  
  const isCorrect = chosen === correct;
  
  if (isCorrect) {
    btn.classList.add('correct');
    state.score++;
    state.starsThisStage++;
    state.consecutiveCorrect++;
    playCorrect();
    showFeedback(CORRECT_MSGS[Math.floor(Math.random()*CORRECT_MSGS.length)], true);
    spawnFlyingStar(btn);
    if (state.consecutiveCorrect >= 3) spawnConfetti();
    spawnFloatEmoji(btn, ['🌟','✨','🎉','💫'][Math.floor(Math.random()*4)]);
  } else {
    btn.classList.add('wrong');
    allBtns[correct].classList.add('correct');
    state.consecutiveCorrect = 0;
    playWrong();
    showFeedback(WRONG_MSG, false);
  }
  
  setTimeout(() => {
    hideFeedback();
    state.currentQuestion++;
    if (state.currentQuestion < state.currentStage.questions.length) {
      renderQuestion();
    } else {
      endStage();
    }
  }, 1400);
}

// ---- Feedback ----
function showFeedback(msg, correct) {
  const el = document.getElementById('feedbackMsg');
  el.textContent = msg;
  el.className = 'feedback-msg show ' + (correct ? 'correct-msg' : 'wrong-msg');
}
function hideFeedback() {
  document.getElementById('feedbackMsg').className = 'feedback-msg';
}

// ---- Animations ----
function spawnFlyingStar(fromEl) {
  const rect = fromEl.getBoundingClientRect();
  const star = document.createElement('div');
  star.className = 'flying-star';
  star.textContent = '⭐';
  star.style.cssText = `left:${rect.left+rect.width/2}px;top:${rect.top}px;`;
  document.body.appendChild(star);
  setTimeout(() => star.remove(), 900);
}

function spawnConfetti() {
  const colors = ['#FF6B6B','#FFE66D','#4ECDC4','#A29BFE','#FD79A8','#55EFC4'];
  for (let i=0; i<30; i++) {
    const c = document.createElement('div');
    c.className = 'confetti-piece';
    c.style.cssText = `
      left:${10+Math.random()*80}%;top:-10px;
      background:${colors[Math.floor(Math.random()*colors.length)]};
      width:${6+Math.random()*8}px;height:${6+Math.random()*8}px;
      border-radius:${Math.random()>0.5?'50%':'2px'};
      animation-duration:${1.5+Math.random()*2}s;
      animation-delay:${Math.random()*0.5}s;
    `;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3000);
  }
}

function spawnFloatEmoji(fromEl, emoji) {
  const rect = fromEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float-emoji';
  el.textContent = emoji;
  el.style.cssText = `left:${rect.left + rect.width/2 - 20}px;top:${rect.top - 10}px;`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

// ---- End Stage ----
function endStage() {
  const stage = state.currentStage;
  const total = stage.questions.length;
  const score = state.score;
  const stars = state.starsThisStage;
  const pct = Math.round((score/total)*100);
  
  // Save result
  const existing = state.stageResults[stage.id] || {};
  const bestStars = Math.max(existing.stars||0, stars);
  
  state.stageResults[stage.id] = {
    score, total, stars: bestStars, completed: true, pct
  };
  saveProgress();
  
  const isLastStage = stage.id === questionsData.stages.length;
  
  if (isLastStage) {
    savePlayerToLeaderboard();
    showFinalResult();
    return;
  }
  
  showScreen('stageCompleteScreen');
  playStageComplete();
  spawnConfetti();
  
  const emoji = pct >= 80 ? '🏆' : pct >= 60 ? '🌟' : '👍';
  const title = pct >= 80 ? 'அருமை!' : pct >= 60 ? 'நல்லது!' : 'தொடர்ந்து முயற்சி!';
  
  document.getElementById('completeEmoji').textContent = emoji;
  document.getElementById('completeTitle').textContent = title;
  document.getElementById('completeSubtitle').textContent = `${stage.name} முடிந்தது!`;
  document.getElementById('scoreDisplay').innerHTML = `
    <div class="score-big">${score}/${total}</div>
    <div class="score-label">சரியான விடைகள் — ${pct}%</div>
  `;
  
  // Stars display
  const starsEl = document.getElementById('earnedStars');
  starsEl.innerHTML = '';
  for (let i=0; i<stars; i++) {
    const s = document.createElement('span');
    s.className = 'earned-star';
    s.textContent = '⭐';
    s.style.animationDelay = `${i*0.1}s`;
    starsEl.appendChild(s);
  }
  
  // Buttons
  const nextStage = questionsData.stages.find(s => s.id === stage.id + 1);
  document.getElementById('btnNextStage').onclick = () => { playClick(); nextStage ? startStage(nextStage.id) : showFinalResult(); };
  document.getElementById('btnRetryStage').onclick = () => { playClick(); startStage(stage.id); };
  document.getElementById('btnHomeStage').onclick = () => { playClick(); showStageSelect(); };
}

// ---- Final Result ----
function showFinalResult() {
  showScreen('finalScreen');
  playFinalComplete();
  spawnConfetti();
  spawnConfetti();
  
  const totalStars = Object.values(state.stageResults).reduce((a,s) => a+(s.stars||0), 0);
  const totalScore = Object.values(state.stageResults).reduce((a,s) => a+(s.score||0), 0);
  const totalQ = Object.values(state.stageResults).reduce((a,s) => a+(s.total||0), 0);
  const pct = totalQ > 0 ? Math.round((totalScore/totalQ)*100) : 0;
  
  document.getElementById('finalPlayerName').textContent = `🎓 ${state.player.name}`;
  document.getElementById('finalTotalStars').textContent = totalStars;
  document.getElementById('finalTotalScore').textContent = `${totalScore}/${totalQ}`;
  document.getElementById('finalPercent').textContent = `${pct}%`;
  
  const summaryEl = document.getElementById('stageSummaryRows');
  summaryEl.innerHTML = '';
  questionsData.stages.forEach(stage => {
    const r = state.stageResults[stage.id];
    if (r) {
      const row = document.createElement('div');
      row.className = 'summary-row';
      row.innerHTML = `
        <span class="summary-stage-name">${stage.emoji} ${stage.name}</span>
        <span>${r.score}/${r.total} — ${r.pct}%</span>
        <span class="lb-stars-count">⭐ ${r.stars}</span>
      `;
      summaryEl.appendChild(row);
    }
  });
  
  document.getElementById('btnPlayAgain').onclick = () => {
    playClick();
    state.stageResults = {};
    saveProgress();
    showStageSelect();
  };
  document.getElementById('btnFinalHome').onclick = () => { playClick(); showStageSelect(); };
}

// ---- Leaderboard ----
function showLeaderboard() {
  playClick();
  const modal = document.getElementById('leaderboardModal');
  modal.classList.add('open');
  
  const players = getAllPlayers();
  const list = document.getElementById('lbList');
  list.innerHTML = '';
  
  if (players.length === 0) {
    list.innerHTML = '<p style="text-align:center;color:rgba(255,255,255,0.5);padding:20px">இன்னும் யாரும் விளையாடவில்லை!</p>';
    return;
  }
  
  const medals = ['🥇','🥈','🥉'];
  players.forEach((p,i) => {
    const el = document.createElement('div');
    el.className = 'lb-entry';
    el.innerHTML = `
      <div class="lb-rank">${i<3?medals[i]:i+1}</div>
      <div class="lb-info">
        <div class="lb-player-name">${p.name}</div>
        <div class="lb-player-score">மதிப்பெண்: ${p.score} | தேதி: ${p.date}</div>
      </div>
      <div class="lb-stars-count">⭐ ${p.stars}</div>
    `;
    list.appendChild(el);
  });
}

function hideLeaderboard() {
  document.getElementById('leaderboardModal').classList.remove('open');
}

// ---- Sound Toggle ----
function toggleSound() {
  state.soundEnabled = !state.soundEnabled;
  const btn = document.getElementById('btnSound');
  btn.textContent = state.soundEnabled ? '🔊 ஒலி' : '🔇 அமைதி';
}

// ---- Init ----
async function init() {
  createBackground();
  createStars();
  
  // Load questions
  const res = await fetch('data/questions.json');
  questionsData = await res.json();
  
  // Nav buttons
  document.getElementById('btnBack').onclick = handleBack;
  document.getElementById('btnLeaderboard').onclick = showLeaderboard;
  document.getElementById('btnCloseLeaderboard').onclick = hideLeaderboard;
  document.getElementById('btnSound').onclick = toggleSound;
  
  // Close modal on outside click
  document.getElementById('leaderboardModal').onclick = (e) => {
    if (e.target === document.getElementById('leaderboardModal')) hideLeaderboard();
  };
  
  loadProgress();
  
  // If returning player, go to stages
  if (state.player.name) {
    initWelcome();
    showScreen('welcomeScreen');
  } else {
    initWelcome();
    showScreen('welcomeScreen');
  }
}

document.addEventListener('DOMContentLoaded', init);
