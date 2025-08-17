cat > script.js << "EOF"
// ====== Data ======
const DEFAULT_QUOTES = [
  { text: "The best way to get started is to quit talking and begin doing.", category: "Motivation" },
  { text: "Life is what happens when you’re busy making other plans.", category: "Life" },
  { text: "We become what we think about.", category: "Mindset" },
  { text: "Simplicity is the soul of efficiency.", category: "Productivity" }
];

let quotes = [];

// ====== Storage helpers ======
function loadQuotes() {
  const raw = localStorage.getItem("quotes");
  quotes = raw ? JSON.parse(raw) : [...DEFAULT_QUOTES];
}

function saveQuotes() {
  localStorage.setItem("quotes", JSON.stringify(quotes));
}

function setSelectedCategory(cat) {
  localStorage.setItem("selectedCategory", cat);
}

function getSelectedCategory() {
  return localStorage.getItem("selectedCategory") || "all";
}

// ====== DOM elements ======
const els = {};
function cacheElements() {
  els.categoryFilter = document.getElementById("categoryFilter");
  els.quoteText = document.getElementById("quoteText");
  els.quoteMeta = document.getElementById("quoteMeta");
  els.newQuoteBtn = document.getElementById("newQuote");
  els.newQuoteText = document.getElementById("newQuoteText");
  els.newQuoteCategory = document.getElementById("newQuoteCategory");
  els.status = document.getElementById("status");
}

// ====== UI ======
function setStatus(msg) {
  const time = new Date().toLocaleTimeString();
  els.status.textContent = `[${time}] ${msg}`;
}

function populateCategories() {
  const current = getSelectedCategory();
  const cats = new Set(quotes.map(q => (q.category || "Uncategorized").trim()));
  const items = ["all", ...Array.from(cats).sort((a, b) => a.localeCompare(b))];

  // Clear existing (except first "All" which we rebuild)
  els.categoryFilter.innerHTML = "";
  for (const cat of items) {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat === "all" ? "All Categories" : cat;
    if (cat === current) opt.selected = true;
    els.categoryFilter.appendChild(opt);
  }
}

function getFilteredQuotes() {
  const cat = els.categoryFilter.value;
  if (cat === "all") return quotes;
  return quotes.filter(q => (q.category || "Uncategorized").trim().toLowerCase() === cat.toLowerCase());
}

function renderQuote(q) {
  if (!q) {
    els.quoteText.textContent = "No quotes match this filter yet. Add one below!";
    els.quoteMeta.textContent = "";
    return;
  }
  els.quoteText.textContent = `“${q.text}”`;
  els.quoteMeta.textContent = q.category ? `— ${q.category}` : "";
  // Remember last viewed
  sessionStorage.setItem("lastQuote", JSON.stringify(q));
}

function showRandomQuote() {
  const list = getFilteredQuotes();
  if (list.length === 0) return renderQuote(null);
  const i = Math.floor(Math.random() * list.length);
  renderQuote(list[i]);
}

function addQuote() {
  const text = (els.newQuoteText.value || "").trim();
  const category = (els.newQuoteCategory.value || "Uncategorized").trim();
  if (!text) {
    alert("Please enter a quote.");
    return;
  }

  // Prevent identical duplicates by text (case-insensitive)
  const exists = quotes.some(q => q.text.toLowerCase() === text.toLowerCase());
  if (exists) {
    alert("That exact quote already exists.");
    return;
  }

  quotes.push({ text, category });
  saveQuotes();
  populateCategories(); // in case new category introduced
  els.newQuoteText.value = "";
  els.newQuoteCategory.value = "";
  setStatus("Quote added and saved to local storage.");
  showRandomQuote();
}

function filterQuotes() {
  const cat = els.categoryFilter.value;
  setSelectedCategory(cat);
  showRandomQuote();
}

// ====== Import / Export ======
function exportToJson() {
  const blob = new Blob([JSON.stringify(quotes, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "quotes.json";
  a.click();
  URL.revokeObjectURL(url);
  setStatus("Exported quotes.json");
}

function importFromJsonFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data)) throw new Error("JSON must be an array of { text, category } objects.");
      // Keep only valid items
      const cleaned = data
        .filter(it => it && typeof it.text === "string")
        .map(it => ({ text: it.text.trim(), category: (it.category || "Uncategorized").trim() }))
        .filter(it => it.text.length > 0);

      // Merge with de-duplication by text (server wins not relevant here)
      const byText = new Map(quotes.map(q => [q.text.toLowerCase(), q]));
      for (const q of cleaned) byText.set(q.text.toLowerCase(), q);
      quotes = Array.from(byText.values());

      saveQuotes();
      populateCategories();
      showRandomQuote();
      alert("Quotes imported successfully!");
      setStatus("Import complete.");
      event.target.value = ""; // allow re-import same file if needed
    } catch (err) {
      alert("Invalid JSON file.\n" + err.message);
    }
  };
  reader.readAsText(file);
}

// ====== Simulated Server Sync (JSONPlaceholder) ======
async function syncWithServer() {
  setStatus("Syncing with server...");
  try {
    // Simulate fetching new quotes (map post titles to quotes)
    const r = await fetch("https://jsonplaceholder.typicode.com/posts?_limit=8");
    const posts = await r.json();

    const serverQuotes = posts.map(p => ({
      text: String(p.title).trim(),
      category: "Server"
    }));

    // Conflict rule: "server wins" = replace local quote with server version if same text
    const map = new Map(quotes.map(q => [q.text.toLowerCase(), q]));
    let conflicts = 0;
    for (const sq of serverQuotes) {
      const key = sq.text.toLowerCase();
      if (map.has(key)) conflicts++;
      map.set(key, sq);
    }
    quotes = Array.from(map.values());
    saveQuotes();
    populateCategories();
    showRandomQuote();
    setStatus(`Sync complete. Conflicts resolved: ${conflicts}.`);
  } catch (e) {
    setStatus("Sync failed (network error).");
  }
}

// ====== Init ======
document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  loadQuotes();
  populateCategories();

  // Restore last selected category
  const lastCat = getSelectedCategory();
  const opt = Array.from(els.categoryFilter.options).find(o => o.value === lastCat);
  if (opt) els.categoryFilter.value = lastCat;

  // Hook button
  els.newQuoteBtn.addEventListener("click", showRandomQuote);

  // Restore last viewed quote (session)
  const last = sessionStorage.getItem("lastQuote");
  if (last) {
    try { renderQuote(JSON.parse(last)); } catch {}
  } else {
    showRandomQuote();
  }

  setStatus("Ready.");
});
EOF
