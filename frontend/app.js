const API = '';
let token = localStorage.getItem('token') || null;
let chips = [];
let applianceChips = [];
let allergyChips = [];
let currentRecipes = [];
let allSavedRecipes = [];
let currentModalRecipeId = null;

// ── Profile state ─────────────────────────────────────
let dislikedChips   = [];
let alwaysHaveChips = [];
let selectedCuisines = [];
let selectedGoal  = '';
let selectedDiet  = '';
let selectedLang  = 'uk';

// ── Init ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  initLanguage();          // ← must run after DOM ready
  if (token) { showApp(); loadInventory(); }
  else showAuth();
});

// ── Show/hide screens ─────────────────────────────────
function showAuth() {
  document.getElementById('auth-screen').style.display = '';
  document.getElementById('auth-screen').classList.add('active');
  document.getElementById('app-shell').style.display = 'none';
}
function showApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('auth-screen').classList.remove('active');
  document.getElementById('app-shell').style.display = '';
  loadSettings();
  initLanguage();
  showPage('main-screen', 'nav-main');
}

// ── Theme ─────────────────────────────────────────────
function applyTheme() {
  const saved = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  syncThemeToggles(saved === 'dark');
}
function syncThemeToggles(isDark) {
  // Only settings page toggle (theme-checkbox-2); sidebar toggle removed per request
  ['theme-checkbox-2'].forEach(id => {
    const cb = document.getElementById(id);
    if (cb) cb.checked = isDark;
  });
}
function toggleTheme(isDark) {
  const theme = isDark ? 'dark' : 'light';
  localStorage.setItem('theme', theme);
  document.documentElement.setAttribute('data-theme', theme);
  syncThemeToggles(isDark);
  // Update theme label if visible
  const lbl = document.getElementById('theme-label');
  if (lbl) lbl.textContent = isDark ? t('dark_theme') : t('light_theme');
}

// ── Navigation ────────────────────────────────────────
function showPage(pageId, navId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const page = document.getElementById(pageId);
  if (page) page.classList.add('active');
  if (navId) {
    const nav = document.getElementById(navId);
    if (nav) nav.classList.add('active');
  }
}
function navigate(pageId, navId) {
  if (pageId === 'saved-screen')   loadSaved();
  if (pageId === 'profile-screen') { loadProfile(); loadProfileStats(); }
  if (pageId === 'settings-screen') loadSettings();
  showPage(pageId, navId);
}

// ── API helper ────────────────────────────────────────
async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(API + path, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ── Auth ──────────────────────────────────────────────
function switchTab(tab, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('login-form').style.display    = tab === 'login'    ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  document.getElementById('auth-error').textContent = '';
}
async function login() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  try {
    const data = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    token = data.access_token;
    localStorage.setItem('token', token);
    showApp();
    loadInventory();
  } catch(e) { document.getElementById('auth-error').textContent = e.message; }
}
async function register() {
  const username = document.getElementById('reg-username').value.trim();
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  try {
    await apiFetch('/auth/register', { method: 'POST', body: JSON.stringify({ username, email, password }) });
    document.getElementById('login-email').value    = email;
    document.getElementById('login-password').value = password;
    await login();
  } catch(e) { document.getElementById('auth-error').textContent = e.message; }
}
function logout() {
  token = null; chips = [];
  localStorage.removeItem('token');
  showAuth();
}

// ── Ingredient input ──────────────────────────────────
function toggleIngDetails() {
  const d   = document.getElementById('ing-details');
  const btn = document.getElementById('details-btn');
  const open = d.style.display !== 'none';
  d.style.display = open ? 'none' : '';
  btn.classList.toggle('open', !open);
  btn.textContent = open ? t('main_details') : t('main_details_close');
}
function addChip() {
  const nameEl = document.getElementById('ingredient-input');
  const name   = nameEl.value.trim();
  if (!name) return;
  const qty    = parseFloat(document.getElementById('ing-qty').value)   || null;
  const unit   = document.getElementById('ing-unit').value              || null;
  const expiry = document.getElementById('ing-expiry').value            || null;
  chips.push({ name, qty, unit, expiry });
  renderChips(); checkExpiryBanner();
  nameEl.value = '';
  document.getElementById('ing-qty').value    = '';
  document.getElementById('ing-unit').value   = '';
  document.getElementById('ing-expiry').value = '';
  nameEl.focus();
}
function removeChip(i) { chips.splice(i, 1); renderChips(); checkExpiryBanner(); }
function renderChips() {
  const c     = document.getElementById('chips-container');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const soon  = new Date(today); soon.setDate(soon.getDate() + 2);
  c.innerHTML = chips.map((ch, i) => {
    const expiring = ch.expiry && new Date(ch.expiry) <= soon;
    let meta = '';
    if (ch.qty && ch.unit) meta = `${ch.qty} ${ch.unit}`;
    else if (ch.qty)       meta = `${ch.qty} шт`;
    if (ch.expiry) {
      const dd = new Date(ch.expiry).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
      meta += (meta ? ' · ' : '') + `до ${dd}`;
    }
    return `<span class="chip ${expiring ? 'expiring' : ''}">
      ${expiring ? '⚠️ ' : ''}${ch.name}
      ${meta ? `<span class="chip-meta">${meta}</span>` : ''}
      <button class="chip-remove" onclick="removeChip(${i})">×</button>
    </span>`;
  }).join('');
}
function checkExpiryBanner() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const soon  = new Date(today); soon.setDate(soon.getDate() + 2);
  const exp   = chips.filter(ch => ch.expiry && new Date(ch.expiry) <= soon);
  const b     = document.getElementById('expiry-banner');
  if (!b) return;
  if (exp.length) {
    const textEl = document.getElementById('expiry-text');
    if (textEl) textEl.textContent = exp.map(c => c.name).join(', ');
    b.style.display = 'flex';
  } else {
    b.style.display = 'none';
  }
}
async function loadInventory() {
  try {
    const items = await apiFetch('/inventory');
    chips = items.map(i => ({
      id: i.id, name: i.ingredient_name,
      qty: i.quantity, unit: i.unit, expiry: i.expiry_date
    }));
    renderChips(); checkExpiryBanner();
  } catch(_) {}
}

// ── Settings (localStorage) ───────────────────────────
function saveSetting(key, value) {
  const s = JSON.parse(localStorage.getItem('fridgy_settings') || '{}');
  s[key] = value;
  localStorage.setItem('fridgy_settings', JSON.stringify(s));
}
function getSetting(key, defaultVal) {
  const s = JSON.parse(localStorage.getItem('fridgy_settings') || '{}');
  return key in s ? s[key] : defaultVal;
}
function loadSettings() {
  const el = (id, val) => { const e = document.getElementById(id); if (e) e.value = val; };
  el('setting-recipe-count', getSetting('recipeCount',  '3'));
  el('setting-difficulty',   getSetting('difficulty',   ''));
  el('setting-portions',     getSetting('portions',     '2'));
  el('setting-img-style',    getSetting('imageStyle',   'photo'));
  el('setting-creativity',   getSetting('creativity',   'balanced'));
  const imgCb = document.getElementById('setting-images');
  if (imgCb) imgCb.checked = getSetting('generateImages', true) !== false && getSetting('generateImages', true) !== 'false';
  const isDark = localStorage.getItem('theme') === 'dark';
  syncThemeToggles(isDark);
  const lang = localStorage.getItem('fridgy_lang') || 'uk';
  document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.val === lang));
}
function resetSettings() {
  if (!confirm(t('confirm_reset'))) return;
  localStorage.removeItem('fridgy_settings');
  loadSettings();
}

// ── Generate recipes ──────────────────────────────────
async function generateRecipes() {
  const btn   = document.getElementById('gen-btn');
  const errEl = document.getElementById('gen-error');
  errEl.textContent = '';

  // Sync inventory to DB
  try {
    const existing = await apiFetch('/inventory');
    await Promise.all(existing.map(i => apiFetch(`/inventory/${i.id}`, { method: 'DELETE' })));
    await Promise.all(chips.map(ch => apiFetch('/inventory', {
      method: 'POST',
      body: JSON.stringify({
        ingredient_name: ch.name,
        quantity: ch.qty,
        unit: ch.unit,
        expiry_date: ch.expiry || null
      })
    })));
  } catch(_) {}

  btn.disabled = true;
  document.getElementById('gen-btn-text').textContent = t('main_generating');
  document.getElementById('gen-btn-icon').textContent = '⏳';

  const recipeCount = parseInt(getSetting('recipeCount', '3'));
  const creativity  = getSetting('creativity', 'balanced');

  try {
    // Step 1: generate recipes text (fast)
    const recipes = await apiFetch('/recipes/generate', {
      method: 'POST',
      body: JSON.stringify({ ingredients: [], recipe_count: recipeCount, creativity })
    });

    const prev = parseInt(localStorage.getItem('total_generated') || '0');
    localStorage.setItem('total_generated', prev + recipes.length);
    currentRecipes = recipes;

    document.getElementById('nav-results').style.display = '';

    // Show cards with skeleton images immediately
    renderRecipes(recipes.map(r => ({ ...r, image_url: null })), 'recipes-grid', true, false);
    navigate('results-screen', 'nav-results');

    // Step 2: generate images via backend (parallel)
    if (getSetting('generateImages', true) !== false && getSetting('generateImages', true) !== 'false') {
      recipes.forEach((r, i) => {
        generateImageForCard(r.name, i);
      });
    }

  } catch(e) {
    errEl.textContent = 'Помилка: ' + e.message;
  } finally {
    btn.disabled = false;
    document.getElementById('gen-btn-text').textContent = t('main_generate');
    document.getElementById('gen-btn-icon').textContent = '👨‍🍳';
  }
}

// ── Image generation via backend ──────────────────────
async function generateImageForCard(dishName, cardIndex) {
  try {
    const data = await apiFetch('/recipes/generate-image', {
      method: 'POST',
      body: JSON.stringify({ dish_name: dishName })
    });
    if (!data || !data.image_url) return;

    const imageUrl = data.image_url;
    currentRecipes[cardIndex].image_url = imageUrl;

    // Find the card's img-wrap and swap skeleton for real image
    const wraps = document.querySelectorAll('#recipes-grid .recipe-img-wrap');
    const wrap  = wraps[cardIndex];
    if (!wrap) return;

    const img = document.createElement('img');
    img.className = 'recipe-img';
    img.alt       = dishName;
    img.style.cssText = 'opacity:0; transition: opacity 0.5s ease;';
    img.onload = () => {
      wrap.innerHTML = '';
      wrap.appendChild(img);
      requestAnimationFrame(() => { img.style.opacity = '1'; });
    };
    img.onerror = () => { /* keep skeleton */ };
    img.src = imageUrl;

  } catch(_) { /* silently keep skeleton */ }
}

// ── Render recipe cards ───────────────────────────────
function renderRecipes(recipes, containerId, showSave = false, isSaved = false) {
  const grid = document.getElementById(containerId);
  if (!recipes.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">🍽️</div><p>${t('saved_nothing')}</p></div>`;
    return;
  }
  grid.innerHTML = recipes.map((r, i) => {
    const name  = r.name || r.recipe_name;
    const stars = r.rating ? '⭐'.repeat(r.rating) : '';
    const imgHtml = r.image_url
      ? `<img class="recipe-img" src="${r.image_url}" alt="${name}" loading="lazy"
           onerror="this.parentElement.innerHTML='<div class=\\'recipe-img-skeleton\\'>🍽️</div>'">`
      : `<div class="recipe-img-skeleton">🍽️</div>`;
    const recipeJson = JSON.stringify(r).replace(/'/g, "&#39;");
    return `<div class="recipe-card">
      <div class="recipe-img-wrap">${imgHtml}</div>
      <div class="recipe-body">
        <div class="recipe-name">${name}</div>
        <div class="recipe-meta-row">
          <span class="recipe-time">⏱ ${r.cooking_time} ${t('modal_min')}</span>
          ${stars ? `<span>${stars}</span>` : ''}
        </div>
        ${kbjuHtml(r.kbju)}
        <div class="card-actions">
          <button class="btn-cook" onclick='openModal(${recipeJson}, ${isSaved ? r.id : 'null'})'>${t('btn_cook')}</button>
          ${showSave ? `<button class="btn-heart" id="heart-${i}" onclick="saveRecipe(${i},this)">♡</button>` : ''}
          ${isSaved  ? `<button class="btn-trash" onclick="deleteSaved(${r.id})">🗑️</button>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

function kbjuHtml(k) {
  if (!k) return '';
  return `<div class="kbju-strip">
    ${[['ккал','k'],['білки','b'],['жири','j'],['вугл','v']].map(([lbl, key]) =>
      `<div class="kbju-cell">
        <span class="kbju-val">${Math.round(k[key] || 0)}</span>
        <span class="kbju-lbl">${lbl}</span>
      </div>`
    ).join('')}
  </div>`;
}

// ── Modal ─────────────────────────────────────────────
function openModal(recipe, savedId = null) {
  const name = recipe.name || recipe.recipe_name;
  currentModalRecipeId = savedId;

  document.getElementById('modal-title').textContent = name;
  document.getElementById('modal-time').textContent  = `⏱ ${recipe.cooking_time} ${t('modal_min')}`;

  const img = document.getElementById('modal-img');
  if (recipe.image_url) {
    img.src = recipe.image_url;
    img.style.display = 'block';
    img.onerror = () => { img.style.display = 'none'; };
  } else {
    img.style.display = 'none';
  }

  // КБЖУ big
  const k = recipe.kbju || {};
  document.getElementById('modal-kbju').innerHTML = `
    ${[['ккал','k','КАЛОРІЇ'],['б','b','БІЛКИ'],['ж','j','ЖИРИ'],['в','v','ВУГЛЕВОДИ']].map(([sym, key, lbl]) =>
      `<div class="modal-kbju-cell">
        <span class="modal-kbju-big">${Math.round(k[key] || 0)}</span>
        <span class="modal-kbju-label">${lbl}</span>
      </div>`
    ).join('')}`;

  // Steps
  document.getElementById('modal-steps').innerHTML =
    (recipe.steps || []).map((s, i) =>
      `<li><span class="step-num">${i + 1}</span><span>${s}</span></li>`
    ).join('');

  // Rating (only for saved)
  const ratingEl = document.getElementById('modal-rating');
  ratingEl.innerHTML = savedId
    ? [1,2,3,4,5].map(n =>
        `<span class="star ${recipe.rating >= n ? 'active' : ''}"
          onclick="setRating(${savedId}, ${n}, this.parentElement)">★</span>`
      ).join('')
    : '';

  // Notes
  const notesBlock = document.getElementById('modal-notes-block');
  if (savedId) {
    notesBlock.style.display = '';
    document.getElementById('modal-notes').value = recipe.notes || '';
  } else {
    notesBlock.style.display = 'none';
  }

  document.getElementById('modal-overlay').style.display = 'flex';
  document.body.style.overflow = 'hidden';
}
function closeModal(e) { if (e.target.id === 'modal-overlay') closeModalBtn(); }
function closeModalBtn() {
  document.getElementById('modal-overlay').style.display = 'none';
  document.body.style.overflow = '';
}

// ── Rating & Notes ────────────────────────────────────
async function setRating(id, rating, container) {
  try {
    await apiFetch(`/recipes/saved/${id}`, { method: 'PATCH', body: JSON.stringify({ rating }) });
    container.querySelectorAll('.star').forEach((s, i) => s.classList.toggle('active', i < rating));
    loadSaved();
  } catch(e) { alert('Помилка: ' + e.message); }
}
async function saveNotes() {
  if (!currentModalRecipeId) return;
  try {
    await apiFetch(`/recipes/saved/${currentModalRecipeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ notes: document.getElementById('modal-notes').value })
    });
    const btn = document.querySelector('.btn-save-notes');
    if (btn) { btn.textContent = t('modal_notes_saved'); setTimeout(() => btn.textContent = t('modal_notes_save'), 2000); }
  } catch(e) { alert('Помилка: ' + e.message); }
}

// ── Save / Delete recipe ──────────────────────────────
async function saveRecipe(index, btn) {
  const r = currentRecipes[index];
  try {
    await apiFetch('/recipes/save', {
      method: 'POST',
      body: JSON.stringify({
        recipe_name: r.name,
        kbju: r.kbju,
        steps: r.steps,
        cooking_time: r.cooking_time,
        image_url: r.image_url || null
      })
    });
    btn.textContent = '❤️';
    btn.classList.add('saved');
    btn.disabled = true;
  } catch(e) { alert('Помилка: ' + e.message); }
}
async function deleteSaved(id) {
  if (!confirm(t('confirm_delete'))) return;
  try {
    await apiFetch(`/recipes/saved/${id}`, { method: 'DELETE' });
    loadSaved();
  } catch(e) { alert('Помилка: ' + e.message); }
}

// ── Saved screen ──────────────────────────────────────
async function loadSaved() {
  try {
    allSavedRecipes = await apiFetch('/recipes/saved');
    renderSaved(allSavedRecipes);
  } catch(_) {
    const g = document.getElementById('saved-grid');
    if (g) g.innerHTML = `<p class="error-msg">${t('err_load')}</p>`;
  }
}
function filterSaved() {
  const q = (document.getElementById('saved-search')?.value || '').toLowerCase();
  renderSaved(allSavedRecipes.filter(r => r.recipe_name.toLowerCase().includes(q)));
}
function renderSaved(recipes) {
  if (!recipes.length) {
    const g = document.getElementById('saved-grid');
    if (g) g.innerHTML = `<div class="empty-state"><div class="empty-icon">❤️</div><p>${t('saved_empty')}</p></div>`;
    return;
  }
  renderRecipes(recipes, 'saved-grid', false, true);
}

// ── Profile ───────────────────────────────────────────
async function loadProfile() {
  try {
    const user = await apiFetch('/profile');

    // Basic info
    const el = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    el('profile-username-display', user.username);
    el('profile-email-display',    user.email);

    const letter = user.username.charAt(0).toUpperCase();
    ['big-avatar', 'user-avatar'].forEach(id => {
      const e = document.getElementById(id); if (e) e.textContent = letter;
    });
    el('user-name', user.username);
    const emailSmall = document.getElementById('user-email-small');
    if (emailSmall) emailSmall.textContent = user.email;

    // Calorie goal
    const calEl = document.getElementById('p-calorie-goal');
    if (calEl && user.calorie_goal) calEl.value = user.calorie_goal;

    // Goal chips
    selectedGoal = user.cooking_goal || '';
    document.querySelectorAll('[onclick^="selectGoal"]').forEach(b =>
      b.classList.toggle('selected', b.dataset.val === selectedGoal)
    );

    // Diet chips
    selectedDiet = user.diet_type || '';
    document.querySelectorAll('[onclick^="selectDiet"]').forEach(b =>
      b.classList.toggle('selected', b.dataset.val === selectedDiet)
    );

    // Cuisines
    selectedCuisines = user.favorite_cuisine || [];
    document.querySelectorAll('[onclick^="toggleCuisine"]').forEach(b =>
      b.classList.toggle('selected', selectedCuisines.includes(b.dataset.val))
    );

    // Language
    selectedLang = user.recipe_language || 'uk';
    document.querySelectorAll('.lang-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.val === selectedLang)
    );

    // Chips
    applianceChips  = user.appliances   || [];
    allergyChips    = user.allergies    || [];
    dislikedChips   = user.disliked_ingr || [];
    alwaysHaveChips = user.always_have  || [];

    renderApplianceChips();
    renderAllergyChips();
    renderDislikedChips();
    renderAlwaysHaveChips();

    updateCalorieBar();
  } catch(_) {}
}

async function loadProfileStats() {
  try {
    const [saved, inventory] = await Promise.all([
      apiFetch('/recipes/saved'),
      apiFetch('/inventory')
    ]);
    const el = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    el('stat-saved',       saved.length);
    el('stat-generated',   parseInt(localStorage.getItem('total_generated') || '0'));
    el('stat-ingredients', inventory.length);
  } catch(_) {}
}

async function saveProfile() {
  const msgEl   = document.getElementById('profile-msg');
  const calVal  = parseInt(document.getElementById('p-calorie-goal')?.value || '0') || null;

  try {
    await apiFetch('/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        appliances:       applianceChips,
        allergies:        allergyChips,
        disliked_ingr:    dislikedChips,
        always_have:      alwaysHaveChips,
        favorite_cuisine: selectedCuisines,
        cooking_goal:     selectedGoal || null,
        diet_type:        selectedDiet || null,
        calorie_goal:     calVal,
        recipe_language:  selectedLang,
      })
    });
    if (msgEl) { msgEl.style.color = 'var(--sage)'; msgEl.textContent = t('profile_saved'); }
    setTimeout(() => { if (msgEl) msgEl.textContent = ''; }, 2500);
    updateCalorieBar();
  } catch(e) {
    if (msgEl) { msgEl.style.color = 'var(--danger)'; msgEl.textContent = 'Помилка: ' + e.message; }
  }
}

// ── Calorie bar ───────────────────────────────────────
async function updateCalorieBar() {
  const goal  = parseInt(document.getElementById('p-calorie-goal')?.value || '0');
  const wrap  = document.getElementById('calorie-bar-wrap');
  if (!wrap) return;
  if (!goal) { wrap.style.display = 'none'; return; }
  wrap.style.display = '';
  try {
    const saved = await apiFetch('/recipes/saved');
    const total = saved.reduce((s, r) => s + (r.kbju?.k || 0), 0);
    const pct   = Math.min((total / goal) * 100, 100);
    const consumed = document.getElementById('calorie-consumed');
    if (consumed) consumed.innerHTML = `${Math.round(total)} / ${goal} ккал`;
    const fill = document.getElementById('calorie-bar-fill');
    if (fill) {
      fill.style.width      = pct + '%';
      fill.style.background = pct > 90 ? '#e74c3c' : pct > 70 ? '#f39c12'
                                       : 'linear-gradient(90deg, var(--sage), var(--accent))';
    }
  } catch(_) {}
}

// ── Goal / diet / cuisine selectors ──────────────────
function selectGoal(btn) {
  document.querySelectorAll('[onclick^="selectGoal"]').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedGoal = btn.dataset.val;
}
function selectDiet(btn) {
  document.querySelectorAll('[onclick^="selectDiet"]').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedDiet = btn.dataset.val;
}
function toggleCuisine(btn) {
  btn.classList.toggle('selected');
  const val = btn.dataset.val;
  if (selectedCuisines.includes(val)) {
    selectedCuisines = selectedCuisines.filter(c => c !== val);
  } else {
    selectedCuisines.push(val);
  }
}
function selectLang(btn) {
  document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  selectedLang = btn.dataset.val;
  saveSetting('recipeLanguage', selectedLang);
  setLanguage(selectedLang);
  apiFetch('/profile', { method: 'PATCH', body: JSON.stringify({ recipe_language: selectedLang }) }).catch(() => {});
}

// ── Profile chip arrays ───────────────────────────────
function addDislikedChip() {
  const v = document.getElementById('disliked-input')?.value.trim();
  if (!v) return;
  dislikedChips.push(v);
  document.getElementById('disliked-input').value = '';
  renderDislikedChips();
}
function removeDisliked(i) { dislikedChips.splice(i, 1); renderDislikedChips(); }
function renderDislikedChips() {
  const el = document.getElementById('disliked-chips');
  if (!el) return;
  el.innerHTML = dislikedChips.map((c, i) =>
    `<span class="chip chip-stop">🚫 ${c}<button class="chip-remove" onclick="removeDisliked(${i})">×</button></span>`
  ).join('');
}

function addAlwaysHaveChip() {
  const v = document.getElementById('always-have-input')?.value.trim();
  if (!v) return;
  alwaysHaveChips.push(v);
  document.getElementById('always-have-input').value = '';
  renderAlwaysHaveChips();
}
function removeAlwaysHave(i) { alwaysHaveChips.splice(i, 1); renderAlwaysHaveChips(); }
function renderAlwaysHaveChips() {
  const el = document.getElementById('always-have-chips');
  if (!el) return;
  el.innerHTML = alwaysHaveChips.map((c, i) =>
    `<span class="chip chip-stock">🫙 ${c}<button class="chip-remove" onclick="removeAlwaysHave(${i})">×</button></span>`
  ).join('');
}

function addApplianceChip() {
  const v = document.getElementById('appliance-input')?.value.trim();
  if (!v) return;
  applianceChips.push(v);
  document.getElementById('appliance-input').value = '';
  renderApplianceChips();
}
function removeAppliance(i) { applianceChips.splice(i, 1); renderApplianceChips(); }
function renderApplianceChips() {
  const el = document.getElementById('appliance-chips');
  if (!el) return;
  el.innerHTML = applianceChips.map((c, i) =>
    `<span class="chip">${c}<button class="chip-remove" onclick="removeAppliance(${i})">×</button></span>`
  ).join('');
}

function addAllergyChip() {
  const v = document.getElementById('allergy-input')?.value.trim();
  if (!v) return;
  allergyChips.push(v);
  document.getElementById('allergy-input').value = '';
  renderAllergyChips();
}
function removeAllergy(i) { allergyChips.splice(i, 1); renderAllergyChips(); }
function renderAllergyChips() {
  const el = document.getElementById('allergy-chips');
  if (!el) return;
  el.innerHTML = allergyChips.map((c, i) =>
    `<span class="chip chip-stop">⚠️ ${c}<button class="chip-remove" onclick="removeAllergy(${i})">×</button></span>`
  ).join('');
}

// ── Clear inventory ───────────────────────────────────
async function clearInventory() {
  if (!confirm(t('confirm_clear'))) return;
  try {
    const items = await apiFetch('/inventory');
    await Promise.all(items.map(i => apiFetch(`/inventory/${i.id}`, { method: 'DELETE' })));
    chips = []; renderChips(); checkExpiryBanner();
  } catch(e) { alert(t('err_load')); }
}