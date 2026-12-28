"use strict";

/* FoxAI v0.7 — frontend */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const CHAT_KEY = "foxai_chats_v07";
const PREF_KEY = "foxai_preferences_v07";
const ADULT_TOKEN_KEY = "foxai_adult_token";
const ADULT_EXP_KEY = "foxai_adult_expires";

const DEFAULT_PREFS = {
  username: "Simon",
  fontSize: "medium",
  enterMode: "send",
  research: false,
  saveChats: true,
  instructions: ""
};

const $ = id => document.getElementById(id);
const ui = {
  sidebar: $("sidebar"),
  backdrop: $("backdrop"),
  history: $("history"),
  messages: $("messages"),
  input: $("message"),
  form: $("chat-form"),
  send: $("send"),
  stop: $("stop"),
  toast: $("toast"),
  search: $("chat-search"),
  settings: $("settings")
};

let prefs = readJSON(PREF_KEY, DEFAULT_PREFS);
let chats = readJSON(CHAT_KEY, []);
if (!Array.isArray(chats)) chats = [];

let activeId = chats[0]?.id || null;
let busy = false;
let controller = null;
let toastTimer = null;

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function persistPrefs() {
  localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
}

function persistChats() {
  if (!prefs.saveChats) return;

  try {
    localStorage.setItem(CHAT_KEY, JSON.stringify(chats));
  } catch {
    toast("Der lokale Speicher ist voll.");
  }
}

function id() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function currentChat() {
  return chats.find(chat => chat.id === activeId) || null;
}

function toast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    ui.toast.classList.remove("show");
  }, 3000);
}

/* Chat navigation */

function newChat() {
  if (busy) {
    return toast("Bitte warte, bis die aktuelle Antwort fertig ist.");
  }

  const chat = {
    id: id(),
    title: "Neuer Chat",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  chats.unshift(chat);
  activeId = chat.id;

  persistChats();
  renderHistory();
  renderMessages();

  ui.input.focus();
  closeSidebar();
}

function selectChat(chatId) {
  if (busy) {
    return toast("Bitte warte, bis die aktuelle Antwort fertig ist.");
  }

  if (!chats.some(chat => chat.id === chatId)) return;

  activeId = chatId;

  renderHistory();
  renderMessages();
  closeSidebar();
}

function removeChat(chatId) {
  const chat = chats.find(item => item.id === chatId);

  if (!chat || !confirm(`Chat „${chat.title}“ löschen?`)) {
    return;
  }

  chats = chats.filter(item => item.id !== chatId);

  if (activeId === chatId) {
    activeId = chats[0]?.id || null;
  }

  persistChats();
  renderHistory();
  renderMessages();
}

function renameChat(chatId) {
  const chat = chats.find(item => item.id === chatId);
  if (!chat) return;

  const next = prompt("Neuer Chatname:", chat.title);

  if (next === null || !next.trim()) return;

  chat.title = next.trim().slice(0, 70);
  chat.updatedAt = Date.now();

  persistChats();
  renderHistory();
}

function renderHistory() {
  const query = ui.search.value.trim().toLocaleLowerCase("de");

  ui.history.replaceChildren();

  const filtered = chats
    .filter(chat => chat.title.toLocaleLowerCase("de").includes(query))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = query
      ? "Keine passenden Chats."
      : "Noch keine Chats vorhanden.";

    ui.history.append(empty);
    return;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const groups = new Map([
    ["Heute", []],
    ["Gestern", []],
    ["Letzte 7 Tage", []],
    ["Älter", []]
  ]);

  for (const chat of filtered) {
    const date = new Date(chat.updatedAt);

    const label = date >= today
      ? "Heute"
      : date >= yesterday
        ? "Gestern"
        : Date.now() - chat.updatedAt < 7 * 86400000
          ? "Letzte 7 Tage"
          : "Älter";

    groups.get(label).push(chat);
  }

  for (const [label, items] of groups) {
    if (!items.length) continue;

    const group = document.createElement("div");
    group.className = "history-group";

    const heading = document.createElement("div");
    heading.className = "history-label";
    heading.textContent = label;

    group.append(heading);

    for (const chat of items) {
      const row = document.createElement("div");

      row.className =
        `history-item${chat.id === activeId ? " active" : ""}`;

      const title = document.createElement("span");
      title.className = "history-title";
      title.textContent = chat.title;

      const del = document.createElement("button");
      del.className = "history-delete";
      del.type = "button";
      del.textContent = "×";
      del.title = "Chat löschen";

      del.addEventListener("click", event => {
        event.stopPropagation();
        removeChat(chat.id);
      });

      row.addEventListener("click", () => selectChat(chat.id));

      row.addEventListener("contextmenu", event => {
        event.preventDefault();
        renameChat(chat.id);
      });

      row.append(title, del);
      group.append(row);
    }

    ui.history.append(group);
  }
}

/* Rendering */

function welcomeView() {
  const root = document.createElement("div");
  root.className = "welcome";

  const mark = document.createElement("div");
  mark.className = "welcome-mark";
  mark.textContent = "F";

  const heading = document.createElement("h1");
  heading.textContent = "Was möchtest du wissen?";

  const paragraph = document.createElement("p");
  paragraph.textContent = "Dein persönlicher KI-Assistent.";

  const cards = document.createElement("div");
  cards.className = "suggestions";

  const suggestions = [
    [
      "⌘",
      "Technik entdecken",
      "Neue Technologien verstehen",
      "Erkläre mir ein interessantes technisches Thema."
    ],
    [
      "✦",
      "Ideen entwickeln",
      "Gemeinsam kreativ werden",
      "Hilf mir, eine Idee weiterzuentwickeln."
    ],
    [
      "⌕",
      "Informationen finden",
      "Wissen und Recherche",
      "Fasse ein aktuelles Thema zusammen."
    ]
  ];

  for (const [symbol, title, sub, prompt] of suggestions) {
    const button = document.createElement("button");
    button.className = "suggestion";
    button.type = "button";

    const icon = document.createElement("b");
    icon.textContent = symbol;

    const span = document.createElement("span");

    const strong = document.createElement("strong");
    strong.textContent = title;

    const small = document.createElement("small");
    small.textContent = sub;

    span.append(strong, small);
    button.append(icon, span);

    button.addEventListener("click", () => {
      ui.input.value = prompt;
      resizeInput();
      sendMessage();
    });

    cards.append(button);
  }

  root.append(mark, heading, paragraph, cards);
  return root;
}

function safeMarkdown(text) {
  if (!window.marked || !window.DOMPurify) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  return DOMPurify.sanitize(
    marked.parse(text, {
      breaks: true,
      gfm: true
    }),
    {
      USE_PROFILES: {
        html: true
      }
    }
  );
}

function appendMessage(role, content, sources = []) {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "F";
    row.append(avatar);
  }

  const body = document.createElement("div");
  body.className = "message-content";

  if (role === "user") {
    body.textContent = content;
  } else {
    body.innerHTML = safeMarkdown(content);
  }

  if (
    role === "assistant" &&
    Array.isArray(sources) &&
    sources.length
  ) {
    const box = document.createElement("div");
    box.className = "sources";

    const label = document.createElement("strong");
    label.textContent = "Quellen";

    box.append(label);

    for (const source of sources.slice(0, 8)) {
      if (!source || typeof source.url !== "string") continue;

      try {
        const url = new URL(source.url);

        if (!["http:", "https:"].includes(url.protocol)) {
          continue;
        }

        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || url.hostname;

        box.append(link);
      } catch {
        // Ungültige URL überspringen
      }
    }

    if (box.children.length > 1) {
      body.append(box);
    }
  }

  row.append(body);
  ui.messages.append(row);

  return row;
}

function renderMessages() {
  ui.messages.replaceChildren();

  const chat = currentChat();

  if (!chat || !chat.messages.length) {
    ui.messages.append(welcomeView());
  } else {
    for (const message of chat.messages) {
      appendMessage(
        message.role,
        message.content,
        message.sources || []
      );
    }
  }

  scrollBottom();
}

function showTyping() {
  const row = document.createElement("div");

  row.className = "message-row assistant";
  row.id = "typing-row";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "F";

  const dots = document.createElement("div");
  dots.className = "typing";

  for (let i = 0; i < 3; i++) {
    dots.append(document.createElement("i"));
  }

  row.append(avatar, dots);
  ui.messages.append(row);

  scrollBottom();
}

function scrollBottom() {
  requestAnimationFrame(() => {
    ui.messages.scrollTop = ui.messages.scrollHeight;
  });
}

function resizeInput() {
  ui.input.style.height = "auto";

  ui.input.style.height =
    `${Math.min(ui.input.scrollHeight, 180)}px`;
}

/* Worker API */

async function sendMessage() {
  if (busy) return;

  const text = ui.input.value.trim();
  if (!text) return;

  let chat = currentChat();

  if (!chat) {
    chat = {
      id: id(),
      title: "Neuer Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    chats.unshift(chat);
    activeId = chat.id;
  }

  chat.messages.push({
    role: "user",
    content: text
  });

  if (chat.messages.length === 1) {
    chat.title = text.length > 48
      ? `${text.slice(0, 48).trim()}…`
      : text;
  }

  chat.updatedAt = Date.now();

  ui.input.value = "";
  resizeInput();

  renderHistory();
  appendMessage("user", text);
  showTyping();

  busy = true;
  controller = new AbortController();

  updateComposer();

  const timeout = setTimeout(() => {
    controller?.abort();
  }, 65000);

  try {
    const adultToken = getValidAdultToken();

    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: chat.messages
          .slice(-40)
          .map(message => ({
            role: message.role,
            content: message.content
          })),

        search:
          $("research-toggle").classList.contains("active") ||
          prefs.research,

        adultToken
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || `Serverfehler (${response.status})`
      );
    }

    const reply =
      data.reply ||
      data.response ||
      data.answer ||
      data.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("Der Worker hat keine Antwort geliefert.");
    }

    chat.messages.push({
      role: "assistant",
      content: reply,
      sources: Array.isArray(data.sources) ? data.sources : []
    });

    chat.updatedAt = Date.now();

    $("typing-row")?.remove();

    appendMessage(
      "assistant",
      reply,
      data.sources || []
    );

    if (data.searchError) {
      toast(`Recherche-Hinweis: ${data.searchError}`);
    }

    persistChats();
    renderHistory();
    scrollBottom();

  } catch (error) {
    $("typing-row")?.remove();

    if (error.name === "AbortError") {
      toast("Anfrage gestoppt oder Zeitlimit erreicht.");
    } else {
      console.error("FoxAI request:", error);

      appendMessage(
        "assistant",
        `**Fehler:** ${error.message || "Verbindung fehlgeschlagen."}`
      );

      toast("FoxAI konnte nicht antworten.");
    }

  } finally {
    clearTimeout(timeout);

    busy = false;
    controller = null;

    updateComposer();
    persistChats();
    scrollBottom();
  }
}

function updateComposer() {
  ui.send.hidden = busy;
  ui.stop.hidden = !busy;
  ui.input.disabled = busy;
}

function stopReply() {
  controller?.abort();
}

/* Preferences */

function applyPrefs() {
  $("profile-name").textContent = prefs.username;

  $("profile-avatar").textContent =
    (prefs.username || "U").trim().charAt(0).toUpperCase();

  document.documentElement.dataset.fontSize = prefs.fontSize;

  $("research-toggle").classList.toggle(
    "active",
    !!prefs.research
  );

  updateAdultUI();
}

function openSettings() {
  $("pref-name").value = prefs.username;
  $("pref-font").value = prefs.fontSize;
  $("pref-enter").value = prefs.enterMode;
  $("pref-research").checked = prefs.research;
  $("pref-save").checked = prefs.saveChats;
  $("pref-instructions").value = prefs.instructions;

  updateAdultUI();
  ui.settings.showModal();
}

function saveSettings() {
  const wasSaving = prefs.saveChats;

  prefs = {
    username: $("pref-name").value.trim() || "Benutzer",
    fontSize: $("pref-font").value,
    enterMode: $("pref-enter").value,
    research: $("pref-research").checked,
    saveChats: $("pref-save").checked,
    instructions: $("pref-instructions").value.trim()
  };

  persistPrefs();

  if (wasSaving && !prefs.saveChats) {
    localStorage.removeItem(CHAT_KEY);
  } else {
    persistChats();
  }

  applyPrefs();
  ui.settings.close();

  toast("Einstellungen gespeichert.");
}

function clearChats() {
  if (!confirm("Wirklich alle gespeicherten Chats löschen?")) {
    return;
  }

  chats = [];
  activeId = null;

  persistChats();
  renderHistory();
  renderMessages();

  ui.settings.close();
  toast("Alle Chats gelöscht.");
}

/* Adult mode */

function getValidAdultToken() {
  const token = localStorage.getItem(ADULT_TOKEN_KEY);
  const expires = Number(
    localStorage.getItem(ADULT_EXP_KEY) || 0
  );

  if (!token || !expires || expires <= Date.now()) {
    localStorage.removeItem(ADULT_TOKEN_KEY);
    localStorage.removeItem(ADULT_EXP_KEY);
    return null;
  }

  return token;
}

function updateAdultUI() {
  const active = Boolean(getValidAdultToken());

  $("adult-status").textContent =
    active ? "Aktiv" : "Deaktiviert";

  $("adult-status").classList.toggle("enabled", active);

  $("adult-enable").disabled = active;
  $("adult-disable").disabled = !active;

  $("mode-indicator").textContent =
    active ? "18+ Modus aktiv" : "Normaler Modus";
}

async function enableAdultMode() {
  const dob = $("adult-dob").value;

  if (!dob) {
    return toast("Bitte gib dein Geburtsdatum ein.");
  }

  const date = new Date(`${dob}T00:00:00Z`);

  if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now()) {
    return toast("Ungültiges Geburtsdatum.");
  }

  $("adult-enable").disabled = true;
  $("adult-enable").textContent = "Prüfe …";

  try {
    const response = await fetch(
      `${WORKER_URL}/adult/unlock`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          dateOfBirth: dob
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || "Freischaltung fehlgeschlagen."
      );
    }

    if (!data.token || !data.expiresAt) {
      throw new Error(
        "Der Server hat kein gültiges Freischalttoken geliefert."
      );
    }

    localStorage.setItem(ADULT_TOKEN_KEY, data.token);

    localStorage.setItem(
      ADULT_EXP_KEY,
      String(new Date(data.expiresAt).getTime())
    );

    $("adult-dob").value = "";

    updateAdultUI();
    toast("18+-Modus wurde aktiviert.");

  } catch (error) {
    toast(error.message || "Freischaltung fehlgeschlagen.");

  } finally {
    $("adult-enable").textContent = "Freischalten";
    updateAdultUI();
  }
}

function disableAdultMode() {
  localStorage.removeItem(ADULT_TOKEN_KEY);
  localStorage.removeItem(ADULT_EXP_KEY);

  updateAdultUI();
  toast("18+-Modus deaktiviert.");
}

/* Sidebar */

function openSidebar() {
  $("sidebar").classList.add("open");
  $("backdrop").classList.add("show");
}

function closeSidebar() {
  $("sidebar").classList.remove("open");
  $("backdrop").classList.remove("show");
}

/* Events */

$("new-chat").addEventListener("click", newChat);

$("chat-search").addEventListener("input", renderHistory);

$("open-sidebar").addEventListener("click", openSidebar);
$("close-sidebar").addEventListener("click", closeSidebar);
$("backdrop").addEventListener("click", closeSidebar);

$("open-settings").addEventListener("click", openSettings);
$("open-settings-side").addEventListener("click", openSettings);

$("close-settings").addEventListener("click", () => {
  ui.settings.close();
});

$("save-settings").addEventListener("click", saveSettings);
$("clear-chats").addEventListener("click", clearChats);

$("adult-enable").addEventListener("click", enableAdultMode);
$("adult-disable").addEventListener("click", disableAdultMode);

$("research-toggle").addEventListener("click", () => {
  $("research-toggle").classList.toggle("active");

  toast(
    $("research-toggle").classList.contains("active")
      ? "Recherche für diese Anfrage aktiviert."
      : "Recherche für diese Anfrage deaktiviert."
  );
});

$("stop").addEventListener("click", stopReply);

ui.form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage();
});

ui.input.addEventListener("input", resizeInput);

ui.input.addEventListener("keydown", event => {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    prefs.enterMode === "newline"
  ) {
    return;
  }

  event.preventDefault();
  sendMessage();
});

document.querySelectorAll(".suggestion[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    ui.input.value = button.dataset.prompt;
    resizeInput();
    sendMessage();
  });
});

/* Start */

function init() {
  applyPrefs();
  renderHistory();
  renderMessages();

  console.log("FoxAI v0.7 bereit.");
}

init();
