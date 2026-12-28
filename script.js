"use strict";

/* =========================================
   FOXAI v0.7
   RED & BLACK DESIGN
   Developed by Byteon
========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";

const STORAGE_KEY = "foxai_chats";
const PREFS_KEY = "foxai_preferences";

const DEFAULT_PREFERENCES = {
  username: "Simon",
  fontSize: "medium",
  enterMode: "send",
  research: false,
  saveChats: true,
  instructions: ""
};

const $ = (id) => document.getElementById(id);

const elements = {
  sidebar: $("sidebar"),
  backdrop: $("mobile-backdrop"),
  history: $("chat-history"),
  messages: $("messages"),
  welcome: $("welcome"),
  input: $("message"),
  form: $("chat-form"),
  send: $("send"),
  stop: $("stop"),
  toast: $("toast"),
  search: $("chat-search"),
  settingsDialog: $("settings-dialog")
};

let chats = [];
let currentChatId = null;
let isLoading = false;
let activeController = null;
let toastTimer = null;

let preferences = loadPreferences();

/* =========================================
   STORAGE
========================================= */

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
    return { ...DEFAULT_PREFERENCES, ...(saved || {}) };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function savePreferences() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
}

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveChats() {
  if (!preferences.saveChats) return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
  } catch {
    showToast("Speicher voll. Einige Chats konnten nicht gespeichert werden.");
  }
}

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* =========================================
   CHAT MANAGEMENT
========================================= */

function createChat() {
  const chat = {
    id: createId(),
    title: "Neuer Chat",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  chats.unshift(chat);
  currentChatId = chat.id;

  saveChats();
  renderHistory();
  renderMessages();

  elements.input.focus();
  closeSidebar();
}

function getCurrentChat() {
  return chats.find(chat => chat.id === currentChatId);
}

function selectChat(id) {
  if (isLoading) {
    showToast("Bitte warte, bis die aktuelle Antwort fertig ist.");
    return;
  }

  if (!chats.some(chat => chat.id === id)) return;

  currentChatId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}

function renameChat(id) {
  const chat = chats.find(item => item.id === id);
  if (!chat) return;

  const title = prompt("Neuer Chatname:", chat.title);

  if (title === null) return;

  const cleanTitle = title.trim().slice(0, 70);
  if (!cleanTitle) return;

  chat.title = cleanTitle;
  chat.updatedAt = Date.now();

  saveChats();
  renderHistory();
}

function deleteChat(id) {
  const chat = chats.find(item => item.id === id);
  if (!chat) return;

  if (!confirm(`Chat "${chat.title}" wirklich löschen?`)) return;

  chats = chats.filter(item => item.id !== id);

  if (currentChatId === id) {
    currentChatId = chats[0]?.id || null;
  }

  saveChats();
  renderHistory();
  renderMessages();

  showToast("Chat gelöscht.");
}

function deleteAllChats() {
  if (!confirm("Möchtest du wirklich alle Chats löschen?")) return;

  chats = [];
  currentChatId = null;

  saveChats();
  renderHistory();
  renderMessages();

  elements.settingsDialog.close();
  showToast("Alle Chats wurden gelöscht.");
}

/* =========================================
   HISTORY
========================================= */

function renderHistory() {
  const query = elements.search.value.trim().toLowerCase();

  elements.history.replaceChildren();

  const filtered = chats.filter(chat => {
    return chat.title.toLowerCase().includes(query);
  });

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = query ? "Keine passenden Chats." : "Noch keine Chats vorhanden.";
    elements.history.appendChild(empty);
    return;
  }

  const groups = {
    "Heute": [],
    "Gestern": [],
    "Letzte 7 Tage": [],
    "Älter": []
  };

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  filtered.sort((a, b) => b.updatedAt - a.updatedAt);

  filtered.forEach(chat => {
    const date = new Date(chat.updatedAt);

    if (date >= today) {
      groups["Heute"].push(chat);
    } else if (date >= yesterday) {
      groups["Gestern"].push(chat);
    } else if (Date.now() - chat.updatedAt < 7 * 86400000) {
      groups["Letzte 7 Tage"].push(chat);
    } else {
      groups["Älter"].push(chat);
    }
  });

  Object.entries(groups).forEach(([name, items]) => {
    if (!items.length) return;

    const group = document.createElement("div");
    group.className = "history-group";

    const heading = document.createElement("div");
    heading.className = "history-group-title";
    heading.textContent = name;

    group.appendChild(heading);

    items.forEach(chat => {
      const item = document.createElement("div");
      item.className = "history-item" +
        (chat.id === currentChatId ? " active" : "");

      const title = document.createElement("span");
      title.className = "history-item-title";
      title.textContent = chat.title;
      title.title = chat.title;

      title.addEventListener("click", () => selectChat(chat.id));

      const deleteButton = document.createElement("button");
      deleteButton.className = "history-delete";
      deleteButton.type = "button";
      deleteButton.textContent = "×";
      deleteButton.title = "Chat löschen";

      deleteButton.addEventListener("click", event => {
        event.stopPropagation();
        deleteChat(chat.id);
      });

      item.addEventListener("click", () => selectChat(chat.id));
      item.addEventListener("contextmenu", event => {
        event.preventDefault();
        renameChat(chat.id);
      });

      item.append(title, deleteButton);
      group.appendChild(item);
    });

    elements.history.appendChild(group);
  });
}

/* =========================================
   MESSAGE RENDERING
========================================= */

function renderMessages() {
  elements.messages.replaceChildren();

  const chat = getCurrentChat();

  if (!chat || !chat.messages.length) {
    elements.messages.appendChild(createWelcome());
    return;
  }

  chat.messages.forEach(message => {
    addMessageToDOM(message.role, message.content);
  });

  scrollToBottom();
}

function createWelcome() {
  const welcome = document.createElement("div");
  welcome.className = "welcome";
  welcome.id = "welcome";

  const logo = document.createElement("div");
  logo.className = "welcome-logo";
  logo.textContent = "F";

  const heading = document.createElement("h1");
  heading.textContent = "Was möchtest du wissen?";

  const description = document.createElement("p");
  description.textContent = "Dein persönlicher KI-Assistent.";

  const suggestions = document.createElement("div");
  suggestions.className = "suggestions";

  const options = [
    ["⌘", "Technik entdecken", "Neue Technologien verstehen",
      "Erkläre mir ein interessantes technisches Thema."],
    ["✦", "Ideen entwickeln", "Gemeinsam kreativ werden",
      "Hilf mir, eine Idee weiterzuentwickeln."],
    ["⌕", "Informationen finden", "Wissen und Recherche",
      "Fasse die wichtigsten Nachrichten zusammen."]
  ];

  options.forEach(([icon, title, subtitle, prompt]) => {
    const button = document.createElement("button");
    button.className = "suggestion";
    button.type = "button";

    const symbol = document.createElement("span");
    symbol.textContent = icon;

    const content = document.createElement("div");

    const strong = document.createElement("strong");
    strong.textContent = title;

    const small = document.createElement("small");
    small.textContent = subtitle;

    content.append(strong, small);
    button.append(symbol, content);

    button.addEventListener("click", () => {
      elements.input.value = prompt;
      autoResizeInput();
      sendMessage();
    });

    suggestions.appendChild(button);
  });

  welcome.append(logo, heading, description, suggestions);

  return welcome;
}

function addMessageToDOM(role, content) {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "F";
    row.appendChild(avatar);
  }

  const body = document.createElement("div");
  body.className = "message-content";

  if (role === "user") {
    body.textContent = content;
  } else {
    body.innerHTML = renderMarkdown(content);
  }

  row.appendChild(body);
  elements.messages.appendChild(row);

  return row;
}

function renderMarkdown(content) {
  if (!window.marked || !window.DOMPurify) {
    const safe = document.createElement("div");
    safe.textContent = content;
    return safe.innerHTML;
  }

  const html = marked.parse(content, {
    breaks: true,
    gfm: true
  });

  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true }
  });
}

function showTypingIndicator() {
  const row = document.createElement("div");
  row.className = "message-row assistant";
  row.id = "typing-indicator";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "F";

  const indicator = document.createElement("div");
  indicator.className = "typing-indicator";

  for (let i = 0; i < 3; i++) {
    indicator.appendChild(document.createElement("span"));
  }

  row.append(avatar, indicator);
  elements.messages.appendChild(row);

  scrollToBottom();
}

function removeTypingIndicator() {
  $("typing-indicator")?.remove();
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    elements.messages.scrollTop = elements.messages.scrollHeight;
  });
}

/* =========================================
   SEND MESSAGE
========================================= */

async function sendMessage() {
  if (isLoading) return;

  const text = elements.input.value.trim();
  if (!text) return;

  let chat = getCurrentChat();

  if (!chat) {
    createChat();
    chat = getCurrentChat();
  }

  if (!chat) return;

  const userMessage = {
    role: "user",
    content: text
  };

  chat.messages.push(userMessage);

  if (chat.messages.length === 1) {
    chat.title = text.length > 42
      ? text.slice(0, 42).trim() + "…"
      : text;
  }

  chat.updatedAt = Date.now();

  elements.input.value = "";
  autoResizeInput();

  renderHistory();
  addMessageToDOM("user", text);
  showTypingIndicator();

  isLoading = true;
  activeController = new AbortController();

  updateSendState();

  const timeout = setTimeout(() => {
    activeController?.abort();
  }, 60000);

  try {
    const messages = chat.messages.map(message => ({
      role: message.role,
      content: message.content
    }));

    if (preferences.instructions.trim()) {
      messages.unshift({
        role: "system",
        content: preferences.instructions.trim()
      });
    }

    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages,
        search: $("research-toggle").classList.contains("active") ||
          preferences.research
      }),
      signal: activeController.signal
    });

    if (!response.ok) {
      let errorMessage = `Serverfehler (${response.status})`;

      try {
        const errorData = await response.json();
        errorMessage = errorData.error || errorData.message || errorMessage;
      } catch {
        // Standardfehler verwenden.
      }

      throw new Error(errorMessage);
    }

    const data = await response.json();

    const answer =
      data.response ||
      data.answer ||
      data.content ||
      data.message ||
      data.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("FoxAI hat keine gültige Antwort zurückgegeben.");
    }

    chat.messages.push({
      role: "assistant",
      content: answer
    });

    chat.updatedAt = Date.now();

    saveChats();
    removeTypingIndicator();
    addMessageToDOM("assistant", answer);
    renderHistory();
    scrollToBottom();

  } catch (error) {
    removeTypingIndicator();

    if (error.name === "AbortError") {
      showToast("Anfrage wurde gestoppt oder hat das Zeitlimit erreicht.");
    } else {
      console.error("FoxAI:", error);

      addMessageToDOM(
        "assistant",
        `**Fehler:** ${error.message || "Verbindung fehlgeschlagen."}\n\nBitte überprüfe deine Verbindung und versuche es erneut.`
      );

      showToast("FoxAI konnte nicht antworten.");
    }
  } finally {
    clearTimeout(timeout);
    isLoading = false;
    activeController = null;
    updateSendState();
    saveChats();
    scrollToBottom();
  }
}

function updateSendState() {
  elements.send.hidden = isLoading;
  elements.stop.hidden = !isLoading;
  elements.input.disabled = isLoading;
}

function stopGeneration() {
  if (activeController) {
    activeController.abort();
  }
}

/* =========================================
   INPUT
========================================= */

function autoResizeInput() {
  elements.input.style.height = "auto";
  elements.input.style.height =
    Math.min(elements.input.scrollHeight, 180) + "px";
}

elements.input.addEventListener("input", autoResizeInput);

elements.input.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey) return;

  if (preferences.enterMode === "newline") return;

  event.preventDefault();
  sendMessage();
});

elements.form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage();
});

elements.stop.addEventListener("click", stopGeneration);

/* =========================================
   SETTINGS
========================================= */

function openSettings() {
  $("username-setting").value = preferences.username;
  $("font-size-setting").value = preferences.fontSize;
  $("enter-setting").value = preferences.enterMode;
  $("research-setting").checked = preferences.research;
  $("save-chats-setting").checked = preferences.saveChats;
  $("instructions-setting").value = preferences.instructions;

  elements.settingsDialog.showModal();
}

function saveSettings() {
  const wasSaving = preferences.saveChats;

  preferences = {
    username: $("username-setting").value.trim() || "Benutzer",
    fontSize: $("font-size-setting").value,
    enterMode: $("enter-setting").value,
    research: $("research-setting").checked,
    saveChats: $("save-chats-setting").checked,
    instructions: $("instructions-setting").value.trim()
  };

  savePreferences();

  if (wasSaving && !preferences.saveChats) {
    localStorage.removeItem(STORAGE_KEY);
    showToast("Lokales Speichern wurde deaktiviert.");
  } else {
    saveChats();
    showToast("Einstellungen gespeichert.");
  }

  applyPreferences();
  elements.settingsDialog.close();
}

function applyPreferences() {
  $("account-name").textContent = preferences.username;
  $("account-avatar").textContent =
    preferences.username.charAt(0).toUpperCase();

  document.documentElement.dataset.fontSize = preferences.fontSize;

  $("research-toggle").classList.toggle(
    "active",
    preferences.research
  );
}

/* =========================================
   SIDEBAR
========================================= */

function openSidebar() {
  elements.sidebar.classList.add("open");
  elements.backdrop.classList.add("show");
}

function closeSidebar() {
  elements.sidebar.classList.remove("open");
  elements.backdrop.classList.remove("show");
}

$("open-sidebar").addEventListener("click", openSidebar);
$("sidebar-toggle").addEventListener("click", closeSidebar);
elements.backdrop.addEventListener("click", closeSidebar);

$("new-chat").addEventListener("click", createChat);

$("brand-home").addEventListener?.("click", () => {
  if (!isLoading) createChat();
});

elements.search.addEventListener("input", renderHistory);

/* =========================================
   BUTTONS
========================================= */

$("settings").addEventListener("click", openSettings);
$("top-settings").addEventListener("click", openSettings);

$("close-settings").addEventListener("click", () => {
  elements.settingsDialog.close();
});

$("save-settings").addEventListener("click", saveSettings);
$("clear-chats").addEventListener("click", deleteAllChats);

$("research-toggle").addEventListener("click", () => {
  $("research-toggle").classList.toggle("active");

  const enabled = $("research-toggle").classList.contains("active");
  showToast(enabled ? "Recherche für diese Anfrage aktiviert." :
    "Recherche für diese Anfrage deaktiviert.");
});

/* =========================================
   TOAST
========================================= */

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 2800);
}

/* =========================================
   EXPORT
========================================= */

function exportChat() {
  const chat = getCurrentChat();

  if (!chat) {
    showToast("Kein Chat zum Exportieren vorhanden.");
    return;
  }

  const content = chat.messages.map(message => {
    const name = message.role === "user" ? "Du" : "FoxAI";
    return `${name}:\n${message.content}`;
  }).join("\n\n--------------------\n\n");

  const blob = new Blob([content], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${chat.title.replace(/[^\wäöüÄÖÜ-]/g, "_")}.txt`;

  link.click();
  URL.revokeObjectURL(url);
}

/* =========================================
   STARTUP
========================================= */

function initialize() {
  chats = loadChats();

  if (chats.length) {
    currentChatId = chats[0].id;
  }

  applyPreferences();
  renderHistory();
  renderMessages();

  $("research-toggle").classList.toggle(
    "active",
    preferences.research
  );

  console.log("FoxAI v0.7 gestartet.");
}

initialize();
