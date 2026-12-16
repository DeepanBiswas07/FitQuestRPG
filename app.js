// ===== CALIPATH BOOTSTRAPPER & GENERAL EVENTS =====

// Sync environment filters and triggers tree re-render
function toggleEnvFilter(envType) {
  playSound("click");
  state.envFilter[envType] = document.getElementById(`env-${envType}`).checked;
  saveState();
  renderTree();
}

// Toast indicator helper
function showToast(message) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.innerText = message;
  toast.classList.add("show");
  
  setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

// Float floating XP text popups
function triggerXpPopup(xp) {
  const xpPopup = document.getElementById("xp-popup");
  if (!xpPopup) return;
  xpPopup.innerText = `+${xp} XP`;
  xpPopup.classList.add("show");
  
  setTimeout(() => {
    xpPopup.classList.remove("show");
  }, 1000);
}

// Sunlit dust motes in the hero + drifting leaves across the page
function createParticles() {
  const rand = (min, max) => Math.random() * (max - min) + min;

  const container = document.getElementById("hero-particles");
  if (container) {
    container.innerHTML = "";
    const count = window.innerWidth < 700 ? 22 : 46;
    for (let i = 0; i < count; i++) {
      const p = document.createElement("div");
      p.classList.add("particle");
      const size = rand(1.5, 4.5);
      p.style.width = `${size}px`;
      p.style.height = `${size}px`;
      p.style.left = `${rand(20, 90)}%`;
      p.style.top = `${rand(5, 95)}%`;
      p.style.setProperty("--dur", `${rand(14, 30)}s`);
      p.style.setProperty("--delay", `${rand(-30, 0)}s`);
      p.style.setProperty("--dx", `${rand(-60, 60)}px`);
      p.style.setProperty("--dy", `${rand(-140, -40)}px`);
      p.style.setProperty("--o", rand(0.45, 1).toFixed(2));
      container.appendChild(p);
    }
  }

  const field = document.getElementById("leaves");
  if (field) {
    field.innerHTML = "";
    const count = window.innerWidth < 700 ? 7 : 14;
    const tints = ["#9bb86a", "#c9b45a", "#b7c98a", "#d8c27a", "#8aa85e"];
    for (let i = 0; i < count; i++) {
      const leaf = document.createElement("div");
      leaf.className = "leaf-fall";
      const s = rand(10, 20);
      leaf.style.left = `${rand(0, 100)}%`;
      leaf.style.width = `${s}px`;
      leaf.style.height = `${s * 0.55}px`;
      leaf.style.background = tints[Math.floor(Math.random() * tints.length)];
      leaf.style.setProperty("--dur", `${rand(16, 32)}s`);
      leaf.style.setProperty("--delay", `${rand(-32, 0)}s`);
      leaf.style.setProperty("--sway", `${rand(40, 140)}px`);
      leaf.style.setProperty("--spin", `${rand(2.5, 6)}s`);
      field.appendChild(leaf);
    }
  }
}

// Cinematic hero: layered parallax + header state on scroll
function setupCinematicScene() {
  const hero = document.getElementById("hero-banner");
  const header = document.getElementById("site-header");
  const layers = hero ? hero.querySelectorAll("[data-depth]") : [];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let mx = 0, my = 0, sy = 0, ticking = false;

  const apply = () => {
    ticking = false;
    layers.forEach(layer => {
      const d = parseFloat(layer.dataset.depth);
      const tx = reduce ? 0 : -mx * d * 30;
      const ty = (reduce ? 0 : -my * d * 18) + sy * d * 0.35;
      layer.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${1.06 + d * 0.04})`;
    });
    if (header) header.classList.toggle("scrolled", window.scrollY > 40);
  };
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(apply); } };

  if (hero) {
    hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - 0.5;
      my = (e.clientY - r.top) / r.height - 0.5;
      queue();
    });
    hero.addEventListener("pointerleave", () => { mx = 0; my = 0; queue(); });
  }
  window.addEventListener("scroll", () => {
    sy = Math.min(window.scrollY, window.innerHeight);
    queue();
  }, { passive: true });

  const reveal = () => document.body.classList.add("scene-ready");
  const back = hero && hero.querySelector(".scene-back");
  if (back && back.complete) requestAnimationFrame(reveal);
  else if (back) { back.addEventListener("load", reveal); setTimeout(reveal, 2500); }
  else reveal();
  apply();
}

// Real-time search entry point
function onSearchInput() {
  const searchInput = document.getElementById("skill-search");
  if (searchInput) {
    searchQuery = searchInput.value.toLowerCase().trim();
    renderTree();
  }
}

// ===== FORGE PROGRESS BANNER =====
function updateForgeBanner() {
  const envOk = s => state.envFilter[s.env] !== false;
  const masteredCount = calisthenicsSkills.filter(s => state.mastered.includes(s.id) && envOk(s)).length;
  const availableCount = calisthenicsSkills.filter(s => canUnlock(s) && !state.mastered.includes(s.id) && envOk(s)).length;
  const inProgressCount = calisthenicsSkills.filter(s => state.inprogress.includes(s.id) && !state.mastered.includes(s.id) && envOk(s)).length;
  const almostReadyCount = calisthenicsSkills.filter(s => {
    if (state.mastered.includes(s.id) || canUnlock(s) || !envOk(s)) return false;
    const prereqsMet = s.prereqs.filter(pid => state.mastered.includes(pid)).length;
    return prereqsMet > 0 && prereqsMet < s.prereqs.length;
  }).length;
  
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
  setEl("forge-mastered-count", masteredCount);
  setEl("forge-available-count", availableCount);
  setEl("forge-inprogress-count", inProgressCount);
  setEl("forge-next-tier-count", almostReadyCount);
}

// ===== QUEST LOG RENDERER =====
function updateQuestLog() {
  const masteredList = document.getElementById("mastered-list");
  const inprogressList = document.getElementById("inprogress-list");
  const achievementsGrid = document.getElementById("achievements-grid");
  
  if (masteredList) {
    if (state.mastered.length === 0) {
      masteredList.innerHTML = `<div class="empty-state">No skills mastered yet.<br/>Start your journey!</div>`;
    } else {
      masteredList.innerHTML = "";
      state.mastered.forEach(id => {
        const skill = calisthenicsSkills.find(s => s.id === id);
        if (!skill) return;
        const item = document.createElement("div");
        item.className = "quest-item mastered-item";
        item.innerHTML = `<span class="quest-item-icon">${getSkillGlyph(skill)}</span>
          <div style="flex:1;"><div class="quest-item-name">${skill.name}</div>
          <div class="quest-item-sub">${skill.category.toUpperCase()} · Tier ${skill.tier}</div></div>
          <span class="quest-item-xp">+${skill.xp} XP</span>`;
        item.addEventListener("click", () => openModal(skill.id));
        masteredList.appendChild(item);
      });
    }
  }
  
  if (inprogressList) {
    const activeSkills = state.inprogress.filter(id => !state.mastered.includes(id));
    if (activeSkills.length === 0) {
      inprogressList.innerHTML = `<div class="empty-state">Mark skills as in-progress<br/>to track here.</div>`;
    } else {
      inprogressList.innerHTML = "";
      activeSkills.forEach(id => {
        const skill = calisthenicsSkills.find(s => s.id === id);
        if (!skill) return;
        const item = document.createElement("div");
        item.className = "quest-item inprogress-item";
        item.innerHTML = `<span class="quest-item-icon">${getSkillGlyph(skill)}</span>
          <div style="flex:1;"><div class="quest-item-name">${skill.name}</div>
          <div class="quest-item-sub">${skill.category.toUpperCase()} · Tier ${skill.tier}</div></div>
          <span class="quest-item-status">Active</span>`;
        item.addEventListener("click", () => openModal(skill.id));
        inprogressList.appendChild(item);
      });
    }
  }
  
  if (achievementsGrid) {
    const has = id => state.mastered.includes(id);
    const achievements = [
      { id: "first_blood", label: "First Blood", desc: "Master your first skill", icon: glyph("leaf"), earned: state.mastered.length >= 1 },
      { id: "ten_mastered", label: "Gladiator", desc: "Master 10 skills", icon: glyph("sword"), earned: state.mastered.length >= 10 },
      { id: "twenty_mastered", label: "Champion", desc: "Master 20 skills", icon: glyph("star"), earned: state.mastered.length >= 20 },
      { id: "fifty_mastered", label: "Legend", desc: "Master 50 skills", icon: glyph("crown"), earned: state.mastered.length >= 50 },
      { id: "level_5", label: "Apprentice", desc: "Reach Level 5", icon: glyph("moon"), earned: state.level >= 5 },
      { id: "level_10", label: "Warrior", desc: "Reach Level 10", icon: glyph("core"), earned: state.level >= 10 },
      { id: "streak_7", label: "Iron Will", desc: "7-day workout streak", icon: glyph("flame"), earned: state.streak >= 7 },
      { id: "streak_30", label: "Unstoppable", desc: "30-day streak", icon: glyph("tree"), earned: state.streak >= 30 },
      { id: "levers", label: "Wings of the Wood", desc: "Master the full front and back levers", icon: glyph("pull"), earned: has("core_13") && has("pull_26") },
      { id: "flag", label: "Banner of the Grove", desc: "Master the full human flag", icon: glyph("core"), earned: has("core_26") },
      { id: "splits", label: "Willow Form", desc: "Master the front and middle splits", icon: glyph("mobility"), earned: has("mobility_16") && has("mobility_25") },
      { id: "hundred", label: "Sylvan Sovereign", desc: "Master 100 skills", icon: glyph("crown"), earned: state.mastered.length >= 100 },
    ];
    achievementsGrid.innerHTML = "";
    achievements.forEach(a => {
      const card = document.createElement("div");
      card.className = "achievement-card " + (a.earned ? " earned" : " locked-ach");
      card.innerHTML = `<div class="achievement-card-icon">${a.icon}</div>
        <div class="achievement-card-label">${a.label}</div>
        <div class="achievement-card-desc">${a.desc}</div>`;
      achievementsGrid.appendChild(card);
    });
  }
}

// ===== PROGRESS BACKUP & RESTORE =====
function exportProgress() {
  playSound("click");
  const code = btoa(JSON.stringify(state));
  const textarea = document.getElementById("backup-code-area");
  if (textarea) {
    textarea.value = code;
    textarea.select();
    try { document.execCommand("copy"); showToast("Progress code copied to clipboard!"); }
    catch(e) { showToast("Code generated — copy it manually!"); }
  }
}

function importProgress() {
  const textarea = document.getElementById("backup-code-area");
  if (!textarea || !textarea.value.trim()) {
    showToast("Paste your backup code in the text area first.");
    return;
  }
  try {
    const decoded = JSON.parse(atob(textarea.value.trim()));
    if (!decoded.mastered || !decoded.xp) throw new Error("Invalid");
    Object.assign(state, decoded);
    saveState();
    playSound("levelup");
    renderTree();
    updateDashboard();
    updateProfile();
    renderCalendarLogs();
    showToast("Progress restored successfully!");
  } catch(e) {
    showToast("Invalid backup code. Check and try again.");
  }
}

// ===== RESET PROGRESS =====
function confirmReset() {
  if (confirm("⚠️ Are you sure you want to RESET ALL progress? This cannot be undone!")) {
    localStorage.removeItem("fitquest_state");
    localStorage.removeItem("calpath_state");
    location.reload();
  }
}

// ===== MAIN INITIALIZATION =====
document.addEventListener("DOMContentLoaded", () => {
  // 1. Load progress
  loadState();
  
  // 2. Setup systems
  initNav();
  initFilters();
  createParticles();
  setupCinematicScene();
  renderTree();
  updateDashboard();
  setupResizeHandler();
  setupZoomAndPan();
  checkClassSelected();
  
  // 2b. Browsers only allow audio after a gesture: begin the forest theme on the first one.
  // (Muted or disabled music still sets the piece, so un-muting later just fades it in.)
  const startMusicOnInteract = () => {
    if (typeof initAudio === "function") initAudio();
    if (typeof updateMusicStyle === "function") updateMusicStyle("grove");
    ["pointerdown", "keydown"].forEach(ev => document.removeEventListener(ev, startMusicOnInteract));
  };
  ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, startMusicOnInteract));
  
  // 3. Sync environment checkboxes with loaded state
  if (state.envFilter) {
    ['floor', 'wall', 'furniture', 'bar', 'dip_bar', 'rings'].forEach(env => {
      const cb = document.getElementById(`env-${env}`);
      if (cb) {
        cb.checked = state.envFilter[env] !== false;
      }
    });
  }
  
  // 4. Setup minimap and tier focus interactions
  setupMinimapClicks();
  initTierLabelScroll();
  
  // 5. Sync volume slider & speaker icon
  const volumeSlider = document.getElementById("volume-slider");
  if (volumeSlider) {
    volumeSlider.value = Math.round((state.volume !== undefined ? state.volume : 1.0) * 100);
  }
  
  const muteBtn = document.getElementById("sound-toggle");
  if (muteBtn) {
    muteBtn.innerHTML = `<svg class="glyph" aria-hidden="true"><use href="#g-${state.muted ? "mute" : "sound"}"></use></svg>`;
  }
  
  // 6. Draw lines & logs
  updateMinimap();
  renderCalendarLogs();
  
  // 7. Scroll hint action
  const scrollHint = document.querySelector(".hero-scroll-hint");
  if (scrollHint) {
    scrollHint.addEventListener("click", () => {
      playSound("click");
      document.querySelector(".main-content")?.scrollIntoView({ behavior: "smooth" });
    });
  }
  
  // 8. Small delayed sync to ensure layouts stabilize
  setTimeout(() => {
    checkClassSelected();
    renderCalendarLogs();
    drawLines();
    applyTransform();
  }, 500);
});
