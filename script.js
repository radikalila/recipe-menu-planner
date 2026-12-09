const DAYS = ['Samstag', 'Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
const PLAN_SIZE = 8;
const MIN_SUMMER_COLD = 3;
const MIN_WINTER_WARM = 6;
const SAMPLE_CSV = `title,labels,type,difficulty,time,notes,ingredients,link
Tomato Soup,"warm, vegetarian, comfort",Lunch,Easy,20,Cozy and easy,,
Fruit Salad,"cold, fast, light",Breakfast,Easy,10,Refreshing,,
Chicken Stir Fry,"warm, fast, high-protein",Dinner,Medium,25,Quick dinner option,,
Pasta Primavera,"warm, family, vegetarian",Dinner,Easy,30,Simple family favorite,,
Salad Bowl,"cold, light, cheap",Lunch,Easy,15,Fresh and cheap,,
Oatmeal with Fruit,"warm, breakfast, cheap",Breakfast,Easy,10,Very simple,,
Baked Salmon,"warm, high-protein, dinner",Dinner,Medium,35,Healthy and filling,,
Rice and Beans,"warm, cheap, family",Dinner,Easy,25,Budget-friendly classic,,
Smoothie Bowl,"cold, fast, breakfast",Breakfast,Easy,12,Great for busy mornings,,
Veggie Wrap,"cold, lunch, vegetarian",Lunch,Easy,15,Portable and quick,,
Soup and Toast,"warm, cheap, comfort",Lunch,Easy,18,Easy lunch idea,,
Greek Yogurt Parfait,"cold, fast, breakfast",Breakfast,Easy,8,Simple and fresh,,
Coconut Curry,"warm, vegetarian, family",Dinner,Medium,30,Comfort meal,,
Tuna Salad,"cold, high-protein, lunch",Lunch,Easy,15,Protein-packed,,
Pancakes,"warm, breakfast, family",Breakfast,Medium,25,Weekend favorite,,`;

const sheetForm = document.getElementById('sheetForm');
const sheetUrlInput = document.getElementById('sheetUrl');
const statusBox = document.getElementById('statusBox');
const recipeSummary = document.getElementById('recipeSummary');
const weeklyPlan = document.getElementById('weeklyPlan');
const loadSheetBtn = document.getElementById('loadSheetBtn');
const generatePlanBtn = document.getElementById('generatePlanBtn');
const summerChoice = document.getElementById('summerChoice');
const winterChoice = document.getElementById('winterChoice');
const ingredientsChoice = document.getElementById('ingredientsChoice');
const recipeLinkChoice = document.getElementById('recipeLinkChoice');
let recipes = [];
let currentPlan = [];

function normalizeHeader(value) {
  return String(value || '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}
function canonical(value) {
  return String(value || '').trim().toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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
  const input = text.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(input);
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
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
    } else cell += char;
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
function splitList(value) {
  return String(value || '').split(/[;,|]/).map((part) => part.trim()).filter(Boolean);
}
function parseRecipes(csv) {
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error('Das Tabellenblatt enthält keine Rezepte. Füge eine Kopfzeile und mindestens ein Rezept hinzu.');
  const headers = rows[0].map(normalizeHeader);
  const parsed = rows.slice(1).map((cells) => {
    const record = {};
    headers.forEach((header, index) => { record[header] = cells[index] || ''; });
    const title = firstValue(record, ['title', 'recipe', 'name', 'menu', 'menue']);
    if (!title) return null;
    return {
      title,
      labels: splitList(firstValue(record, ['labels', 'label', 'tags', 'tag'])),
      type: firstValue(record, ['type', 'mealtype', 'category']),
      difficulty: firstValue(record, ['difficulty', 'effort', 'schwierigkeit']),
      time: firstValue(record, ['time', 'minutes', 'preptime', 'zeit']),
      notes: firstValue(record, ['notes', 'note', 'description']),
      ingredients: firstValue(record, ['ingredients', 'ingredient', 'zutaten', 'zutat']),
      link: firstValue(record, ['link', 'recipeurl', 'url', 'rezeptlink'])
    };
  }).filter(Boolean);
  if (!parsed.length) throw new Error('Ich konnte keine Rezeptnamen finden. Verwende eine Spalte mit dem Namen title, name, recipe oder menu.');
  return parsed;
}
function setStatus(message, kind = '') {
  statusBox.textContent = message;
  statusBox.className = `status${kind ? ` ${kind}` : ''}`;
}
function showRecipes(nextRecipes, sourceMessage) {
  recipes = nextRecipes;
  currentPlan = [];
  generatePlanBtn.disabled = recipes.length < PLAN_SIZE;
  recipeSummary.textContent = `${recipes.length} Rezepte bereit. ${recipes.length < PLAN_SIZE ? `Für sieben Tage plus Joker brauchst du mindestens ${PLAN_SIZE}.` : 'Wähle optional eine Jahreszeit und generiere deinen Plan.'}`;
  weeklyPlan.replaceChildren();
  setStatus(sourceMessage, 'success');
  if (recipes.length >= PLAN_SIZE) generateWeeklyPlan();
}
function recipeTokens(recipe) { return [...recipe.labels, ...splitList(recipe.type)].map(canonical); }
function hasToken(recipe, token) { return recipeTokens(recipe).includes(token); }
function isCold(recipe) { return hasToken(recipe, 'kalt') || hasToken(recipe, 'cold'); }
function isWarm(recipe) { return hasToken(recipe, 'warm'); }
function isWinter(recipe) { return hasToken(recipe, 'winter'); }
function isSeasonAllowed(recipe, season) { if (season === 'summer') return !isWinter(recipe) && (isCold(recipe) || isWarm(recipe)); return true; }
function qualifiesSeason(recipe, season) { return season === 'summer' ? isCold(recipe) : season === 'winter' ? (isWarm(recipe) || isWinter(recipe)) : false; }
function timeMatches(recipe, expected) { return canonical(recipe.time) === expected || recipe.labels.some((label) => canonical(label) === expected); }
function difficultyMatchesJoker(recipe) { const difficulty = canonical(recipe.difficulty); return ['tief', 'null'].includes(difficulty) || recipe.labels.some((label) => ['tief', 'null'].includes(canonical(label))); }
function categoryForBalance(recipe) { return recipeTokens(recipe).find((token) => ['kalt', 'cold', 'warm', 'winter'].includes(token)) || canonical(recipe.type) || 'ohne Kategorie'; }
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
function getCandidatesForSlot(index, season) {
  if (index === 0 || index === 1) return recipes.filter((recipe) => timeMatches(recipe, 'lang') && isSeasonAllowed(recipe, season));
  if (index === 2 || index === 4) return recipes.filter((recipe) => timeMatches(recipe, 'kurz') && isSeasonAllowed(recipe, season));
  if (index === 7) return recipes.filter((recipe) => difficultyMatchesJoker(recipe) && isSeasonAllowed(recipe, season));
  return recipes.filter((recipe) => isSeasonAllowed(recipe, season));
}
function buildWeek(season) {
  const minimum = season === 'summer' ? MIN_SUMMER_COLD : season === 'winter' ? MIN_WINTER_WARM : 0;
  const seasonalPool = recipes.filter((recipe) => isSeasonAllowed(recipe, season) && qualifiesSeason(recipe, season));
  if (season && seasonalPool.length < minimum) return { error: season === 'summer' ? `Für den Sommer brauchst du mindestens ${MIN_SUMMER_COLD} kalte Gerichte; gefunden: ${seasonalPool.length}.` : `Für den Winter brauchst du mindestens ${MIN_WINTER_WARM} warme oder Wintergerichte; gefunden: ${seasonalPool.length}.` };
  const selected = [];
  const counts = new Map();
  let nodes = 0;
  function search(index, seasonCount) {
    nodes += 1;
    if (nodes > 30000) return false;
    if (index === PLAN_SIZE) return seasonCount >= minimum;
    const leftAfter = PLAN_SIZE - index - 1;
    const options = shuffle(getCandidatesForSlot(index, season).filter((recipe) => !selected.includes(recipe)));
    options.sort((a, b) => (counts.get(categoryForBalance(a)) || 0) - (counts.get(categoryForBalance(b)) || 0));
    for (const recipe of options) {
      const nextSeasonCount = seasonCount + (qualifiesSeason(recipe, season) ? 1 : 0);
      if (nextSeasonCount + leftAfter < minimum) continue;
      selected.push(recipe);
      const category = categoryForBalance(recipe);
      counts.set(category, (counts.get(category) || 0) + 1);
      if (search(index + 1, nextSeasonCount)) return true;
      selected.pop();
      counts.set(category, counts.get(category) - 1);
    }
    return false;
  }
  if (!search(0, 0)) return { error: 'Es gibt keine passende Auswahl für alle Vorgaben. Prüfe, ob genug Rezepte mit Dauer „lang“ und „kurz“ sowie Aufwand „tief“ oder „null“ vorhanden sind.' };
  return { selected: [...selected] };
}
function addText(parent, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}
function tagClass(tag) {
  const key = canonical(tag);
  if (['warm', 'winter'].includes(key)) return 'tag tag-warm';
  if (['kalt', 'cold'].includes(key)) return 'tag tag-cold';
  if (['gutburgerlich', 'gutbürgerlich'].includes(key)) return 'tag tag-gutburgerlich';
  if (key === 'exotisch') return 'tag tag-exotisch';
  return 'tag';
}
function safeRecipeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}
function renderRecipeCard(recipe, heading) {
  const card = document.createElement('article');
  card.className = `day-card${heading === 'Joker' ? ' joker-card' : ''}`;
  addText(card, 'p', 'day-label', heading);
  addText(card, 'h3', 'recipe-title', recipe.title);
  const tags = document.createElement('div');
  tags.className = 'tag-list';
  [...recipe.labels, ...splitList(recipe.type)].forEach((tag) => addText(tags, 'span', tagClass(tag), tag));
  if (tags.childElementCount) card.append(tags);
  if (recipe.difficulty) addText(card, 'p', 'recipe-detail', `Aufwand: ${recipe.difficulty}`);
  if (recipe.time) addText(card, 'p', 'recipe-detail', `Dauer: ${recipe.time}`);
  if (ingredientsChoice.checked && recipe.ingredients) addText(card, 'p', 'recipe-ingredients', `Zutaten: ${recipe.ingredients}`);
  if (recipeLinkChoice.checked) {
    const href = safeRecipeUrl(recipe.link);
    if (href) {
      const link = addText(card, 'a', 'recipe-link', 'Rezept öffnen ↗');
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
  if (recipe.notes) addText(card, 'p', 'recipe-notes', recipe.notes);
  return card;
}
function renderPlan(plan) {
  weeklyPlan.replaceChildren();
  plan.forEach((recipe, index) => weeklyPlan.append(renderRecipeCard(recipe, index < DAYS.length ? DAYS[index] : 'Joker')));
}
function generateWeeklyPlan() {
  const season = summerChoice.checked ? 'summer' : winterChoice.checked ? 'winter' : '';
  const result = buildWeek(season);
  if (result.error) {
    currentPlan = [];
    weeklyPlan.replaceChildren();
    recipeSummary.textContent = result.error;
    setStatus(result.error, 'error');
    return;
  }
  currentPlan = result.selected;
  renderPlan(currentPlan);
  recipeSummary.textContent = 'Dein Vorschlag für die nächste Woche:';
}
function updatePlanDisplay() {
  if (currentPlan.length) renderPlan(currentPlan);
}
summerChoice.addEventListener('change', () => { if (summerChoice.checked) winterChoice.checked = false; });
winterChoice.addEventListener('change', () => { if (winterChoice.checked) summerChoice.checked = false; });
ingredientsChoice.addEventListener('change', updatePlanDisplay);
recipeLinkChoice.addEventListener('change', updatePlanDisplay);
async function loadSheet(event) {
  event?.preventDefault();
  const url = sheetUrlInput.value.trim();
  if (!url) { setStatus('Füge zuerst den veröffentlichten CSV-Link aus Google Sheets ein.', 'error'); sheetUrlInput.focus(); return; }
  let parsedUrl;
  try { parsedUrl = new URL(url); } catch { setStatus('Der Link scheint ungültig zu sein. Füge den veröffentlichten CSV-Link ein.', 'error'); return; }
  if (!['https:', 'http:'].includes(parsedUrl.protocol)) { setStatus('Bitte verwende einen Google-Sheets-Link mit http oder https.', 'error'); return; }
  loadSheetBtn.disabled = true;
  setStatus('Google Sheet wird geladen …');
  try {
    const response = await fetch(parsedUrl.href, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Google hat den Status ${response.status} zurückgegeben. Prüfe, ob das Sheet veröffentlicht wurde.`);
    const text = await response.text();
    if (/^\s*<!doctype html|^\s*<html/i.test(text)) throw new Error('Google hat eine Webseite statt CSV zurückgegeben. Veröffentliche den Rezept-Tab als CSV und kopiere den veröffentlichten Link.');
    const loaded = parseRecipes(text);
    try { localStorage.setItem('recipePlannerSheetUrl', parsedUrl.href); } catch { /* Storage is optional. */ }
    showRecipes(loaded, `${loaded.length} Rezepte aus deinem Google Sheet geladen.`);
  } catch (error) {
    setStatus(error instanceof TypeError ? 'Der CSV-Link ist nicht erreichbar. Prüfe, ob das Sheet öffentlich als CSV veröffentlicht ist und verwende den veröffentlichten Link, nicht den Bearbeitungslink.' : (error.message || 'Das Sheet konnte nicht geladen werden. Prüfe den veröffentlichten CSV-Link.'), 'error');
  } finally { loadSheetBtn.disabled = false; }
}
sheetForm.addEventListener('submit', loadSheet);
generatePlanBtn.addEventListener('click', generateWeeklyPlan);
try { const savedUrl = localStorage.getItem('recipePlannerSheetUrl'); if (savedUrl) sheetUrlInput.value = savedUrl; } catch { /* Storage is optional. */ }
showRecipes(parseRecipes(SAMPLE_CSV), 'Füge deinen Link ein und klicke auf „Laden“, um deine eigenen Rezepte zu randomisieren.');
