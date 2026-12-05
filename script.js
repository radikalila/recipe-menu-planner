const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SAMPLE_CSV = `title,labels,type,difficulty,time,notes
Tomato Soup,"warm, vegetarian, comfort",Lunch,Easy,20,Cozy and easy
Fruit Salad,"cold, fast, light",Breakfast,Easy,10,Refreshing
Chicken Stir Fry,"warm, fast, high-protein",Dinner,Medium,25,Quick dinner option
Pasta Primavera,"warm, family, vegetarian",Dinner,Easy,30,Simple family favorite
Salad Bowl,"cold, light, cheap",Lunch,Easy,15,Fresh and cheap
Oatmeal with Fruit,"warm, breakfast, cheap",Breakfast,Easy,10,Very simple
Baked Salmon,"warm, high-protein, dinner",Dinner,Medium,35,Healthy and filling
Rice and Beans,"warm, cheap, family",Dinner,Easy,25,Budget-friendly classic
Smoothie Bowl,"cold, fast, breakfast",Breakfast,Easy,12,Great for busy mornings
Veggie Wrap,"cold, lunch, vegetarian",Lunch,Easy,15,Portable and quick
Soup and Toast,"warm, cheap, comfort",Lunch,Easy,18,Easy lunch idea
Greek Yogurt Parfait,"cold, fast, breakfast",Breakfast,Easy,8,Simple and fresh
Coconut Curry,"warm, vegetarian, family",Dinner,Medium,30,Comfort meal
Tuna Salad,"cold, high-protein, lunch",Lunch,Easy,15,Protein-packed
Pancakes,"warm, breakfast, family",Breakfast,Medium,25,Weekend favorite`;

const sheetForm = document.getElementById('sheetForm');
const sheetUrlInput = document.getElementById('sheetUrl');
const statusBox = document.getElementById('statusBox');
const recipeSummary = document.getElementById('recipeSummary');
const weeklyPlan = document.getElementById('weeklyPlan');
const balanceSummary = document.getElementById('balanceSummary');
const loadSheetBtn = document.getElementById('loadSheetBtn');
const generatePlanBtn = document.getElementById('generatePlanBtn');
let recipes = [];

function normalizeHeader(value) {
  return String(value || '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

function detectDelimiter(text) {
  const firstLine = String(text).split(/\r?\n/, 1)[0] || '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    if (firstLine[i] === '"' && firstLine[i + 1] === '"' && quoted) { i += 1; continue; }
    if (firstLine[i] === '"') quoted = !quoted;
    else if (!quoted && Object.hasOwn(counts, firstLine[i])) counts[firstLine[i]] += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function parseCsv(text) {
  const delimiter = detectDelimiter(text.replace(/^\uFEFF/, ''));
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(cell); cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = []; cell = '';
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }
  return rows;
}

function firstValue(record, names) {
  for (const name of names) if (record[name] !== undefined && String(record[name]).trim()) return String(record[name]).trim();
  return '';
}

function parseRecipes(csv) {
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error('The sheet has no recipe rows. Add a header row and at least one recipe.');
  const headers = rows[0].map(normalizeHeader);
  const recipesFromRows = rows.slice(1).map((cells) => {
    const record = {};
    headers.forEach((header, index) => { record[header] = cells[index] || ''; });
    const title = firstValue(record, ['title', 'recipe', 'name', 'menu', 'menue']);
    if (!title) return null;
    const rawLabels = firstValue(record, ['labels', 'label', 'tags', 'tag']);
    const labels = [...new Set(rawLabels.split(/[;,|]/).map((label) => label.trim()).filter(Boolean))];
    const timeRaw = firstValue(record, ['time', 'minutes', 'preptime', 'zeit']);
    const timeNumber = Number.parseInt(timeRaw, 10);
    return {
      title,
      labels,
      type: firstValue(record, ['type', 'mealtype', 'category']),
      difficulty: firstValue(record, ['difficulty', 'effort', 'schwierigkeit']),
      time: Number.isFinite(timeNumber) && timeNumber > 0 ? timeNumber : null,
      notes: firstValue(record, ['notes', 'note', 'description'])
    };
  }).filter(Boolean);
  if (!recipesFromRows.length) throw new Error('I couldn’t find recipe names. Add a title, name, recipe, or menu column.');
  return recipesFromRows;
}

function setStatus(message, kind = '') {
  statusBox.textContent = message;
  statusBox.className = `status${kind ? ` ${kind}` : ''}`;
}

function clearPlan() {
  weeklyPlan.replaceChildren();
  balanceSummary.replaceChildren();
  balanceSummary.hidden = true;
}

function showRecipes(nextRecipes, sourceMessage) {
  recipes = nextRecipes;
  generatePlanBtn.disabled = recipes.length < 7;
  recipeSummary.textContent = `${recipes.length} recipe${recipes.length === 1 ? '' : 's'} ready. ${recipes.length < 7 ? 'Add at least 7 to make a full week.' : 'Make a week for a varied label mix.'}`;
  clearPlan();
  setStatus(sourceMessage, 'success');
  if (recipes.length >= 7) generateWeeklyPlan();
}

function canonicalLabel(label) {
  return label.toLocaleLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function makeBalancedWeek(source) {
  const remaining = source.map((recipe, index) => ({ recipe, index, tie: Math.random() }));
  const counts = new Map();
  const selected = [];
  while (selected.length < 7 && remaining.length) {
    const scored = remaining.map((candidate) => {
      const keys = candidate.recipe.labels.map(canonicalLabel).filter(Boolean);
      // Prefer labels seen less often so the selected week spreads its tags around.
      const score = keys.length ? keys.reduce((sum, key) => sum + (counts.get(key) || 0), 0) / keys.length : 100;
      return { ...candidate, score };
    });
    const bestScore = Math.min(...scored.map((item) => item.score));
    const best = scored.filter((item) => Math.abs(item.score - bestScore) < 0.000001);
    const chosen = best[Math.floor(Math.random() * best.length)];
    selected.push(chosen.recipe);
    chosen.recipe.labels.forEach((label) => {
      const key = canonicalLabel(label);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    remaining.splice(remaining.findIndex((item) => item.index === chosen.index), 1);
  }
  return { selected, counts };
}

function addText(parent, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderPlan(plan) {
  weeklyPlan.replaceChildren();
  plan.forEach((recipe, index) => {
    const card = document.createElement('article');
    card.className = 'day-card';
    addText(card, 'p', 'day-label', `0${index + 1} / ${DAYS[index]}`);
    addText(card, 'h3', 'recipe-title', recipe.title);
    const details = [recipe.type, recipe.time ? `${recipe.time} min` : '', recipe.difficulty].filter(Boolean).join(' · ');
    if (details) addText(card, 'p', 'recipe-meta', details);
    if (recipe.notes) addText(card, 'p', 'recipe-notes', recipe.notes);
    if (recipe.labels.length) {
      const tags = document.createElement('div');
      tags.className = 'tag-list';
      recipe.labels.forEach((label) => addText(tags, 'span', 'tag', label));
      card.append(tags);
    }
    weeklyPlan.append(card);
  });
}

function renderBalance(counts) {
  balanceSummary.replaceChildren();
  const heading = document.createElement('h3');
  heading.textContent = 'Label mix this week';
  balanceSummary.append(heading);
  const list = document.createElement('div');
  list.className = 'balance-tags';
  [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([key, count]) => {
    const item = document.createElement('span');
    item.className = 'balance-tag';
    item.textContent = `${key} · ${count}`;
    list.append(item);
  });
  balanceSummary.append(list);
  balanceSummary.hidden = counts.size === 0;
}

function generateWeeklyPlan() {
  if (recipes.length < 7) {
    setStatus('Load at least seven recipes to make a full week.', 'error');
    return;
  }
  const { selected, counts } = makeBalancedWeek(recipes);
  renderPlan(selected);
  renderBalance(counts);
  recipeSummary.textContent = `Seven different recipes selected from your ${recipes.length} recipes. Generate again for another mix.`;
}

async function loadSheet(event) {
  event?.preventDefault();
  const url = sheetUrlInput.value.trim();
  if (!url) {
    setStatus('Paste the published CSV link from Google Sheets first.', 'error');
    sheetUrlInput.focus();
    return;
  }
  let parsedUrl;
  try { parsedUrl = new URL(url); } catch {
    setStatus('That doesn’t look like a valid URL. Copy the published CSV link from Google Sheets.', 'error');
    return;
  }
  if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
    setStatus('Please use an http or https Google Sheets CSV link.', 'error');
    return;
  }
  loadSheetBtn.disabled = true;
  setStatus('Connecting to your Google Sheet…');
  try {
    const response = await fetch(parsedUrl.href, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Google returned ${response.status}. Check that the sheet is published to the web.`);
    const text = await response.text();
    if (/^\s*<!doctype html|^\s*<html/i.test(text)) {
      throw new Error('Google returned a web page instead of CSV. In Publish to web, choose the recipe tab and CSV, then copy that published link.');
    }
    const loaded = parseRecipes(text);
    try { localStorage.setItem('recipePlannerSheetUrl', parsedUrl.href); } catch { /* Storage is optional. */ }
    showRecipes(loaded, `Loaded ${loaded.length} recipes from your Google Sheet.`);
  } catch (error) {
    const isNetworkError = error instanceof TypeError;
    setStatus(isNetworkError
      ? 'Could not reach that CSV from the browser. Confirm it is published publicly as CSV, then try the published link (not the edit/share link).'
      : (error.message || 'Could not load the sheet. Please check the published CSV link.'), 'error');
  } finally {
    loadSheetBtn.disabled = false;
  }
}

sheetForm.addEventListener('submit', loadSheet);
generatePlanBtn.addEventListener('click', generateWeeklyPlan);
document.getElementById('sampleBtn').addEventListener('click', () => {
  sheetUrlInput.value = '';
  showRecipes(parseRecipes(SAMPLE_CSV), 'Sample recipes loaded. Add your own published CSV link whenever you’re ready.');
});

try {
  const savedUrl = localStorage.getItem('recipePlannerSheetUrl');
  if (savedUrl) sheetUrlInput.value = savedUrl;
} catch { /* Storage is optional. */ }
showRecipes(parseRecipes(SAMPLE_CSV), 'Sample recipes loaded. Paste a published CSV link to use your own sheet.');
