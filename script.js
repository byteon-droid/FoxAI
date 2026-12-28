
"use strict";

/* =========================================
   FOXAI – FRONTEND
   Byteon
========================================= */

const WORKER_URL =
  "https://foxai-backend.byteon-office.workers.dev";

const STORAGE_KEY = "foxai_chats_v1";
const PREFS_KEY = "foxai_preferences_v1";
const ADULT_TOKEN_KEY = "foxai_adult_token";
const ADULT_EXPIRES_KEY = "foxai_adult_expires";

const $ = id => document.getElementById(id);

const state = {
  chats: [],
  activeChat: null,
  controller: null,
  preferences: {
    name: "",
    font: 16,
    enter: true,
    research: false,
    instructions: ""
  },
  adultToken: null
};

/* =========================================
   STORAGE
========================================= */

function loadJSON(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function loadData() {
  state.chats = loadJSON(STORAGE_KEY, []);
  state.preferences = {
    ...state.preferences,
    ...loadJSON(PREFS_KEY, {})
  };

  if (!Array.isArray(state.chats)) state.chats = [];
}

function saveChats() {
  saveJSON(STORAGE_KEY, state.chats);
}

function savePreferences() {
  saveJSON(PREFS_KEY, state.preferences);
}

function getAdultToken() {
  const token = localStorage.getItem(ADULT_TOKEN_KEY);
  const expires = Number(localStorage.getItem(ADULT_EXPIRES_KEY));

  if (!token || !expires || expires <= Date.now()) {
    localStorage.removeItem(ADULT_TOKEN_KEY);
    localStorage.removeItem(ADULT_EXPIRES_KEY);
    state.adultToken = null;
    return null;
  }

  state.adultToken = token;
  return token;
}

function storeAdultToken(token, expiresIn) {
  const expires = Date.now() + (expiresIn * 1000);

  localStorage.setItem(ADULT_TOKEN_KEY, token);
  localStorage.setItem(ADULT_EXPIRES_KEY, String(expires));

  state.adultToken = token;
  updateAdultStatus();
}

function disableAdultMode() {
  localStorage.removeItem(ADULT_TOKEN_KEY);
  localStorage.removeItem(ADULT_EXPIRES_KEY);

  state.adultToken = null;
  updateAdultStatus();
}

/* =========================================
   UTILITIES
========================================= */

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timeout);

  showToast.timeout = setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

async function requestAPI(path, data) {
  const response = await fetch(WORKER_URL + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data)
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.error || `Serverfehler (${response.status})`
    );
  }

  return result;
}

function makeId() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 9);
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("de-AT", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

/* =========================================
   CHAT MANAGEMENT
========================================= */

function createChat() {
  const chat = {
    id: makeId(),
    title: "Neuer Chat",
    messages: [],
    created: Date.now(),
    updated: Date.now()
  };

  state.chats.unshift(chat);
  state.activeChat = chat.id;

  saveChats();
  renderHistory();
  renderMessages();

  closeSidebar();
  $("message")?.focus();
}

function getActiveChat() {
  return state.chats.find(chat => chat.id === state.activeChat);
}

function selectChat(id) {
  state.activeChat = id;

  renderHistory();
  renderMessages();
  closeSidebar();
}

function deleteChat(id) {
  state.chats = state.chats.filter(chat => chat.id !== id);

  if (state.activeChat === id) {
    state.activeChat = state.chats[0]?.id || null;
  }

  saveChats();

  if (!state.activeChat) {
    renderMessages();
  } else {
    renderMessages();
  }

  renderHistory();
}

function clearChats() {
  if (!confirm("Möchtest du wirklich alle Chats löschen?")) return;

  state.chats = [];
  state.activeChat = null;

  saveChats();
  renderHistory();
  renderMessages();

  showToast("Alle Chats gelöscht.");
}

/* =========================================
   HISTORY
========================================= */

function renderHistory(filter = "") {
  const container = $("history");
  if (!container) return;

  const query = filter.toLowerCase();

  const chats = state.chats.filter(chat =>
    chat.title.toLowerCase().includes(query)
  );

  container.innerHTML = "";

  chats.forEach(chat => {
    const item = document.createElement("div");

    item.className =
      "history-item" +
      (chat.id === state.activeChat ? " active" : "");

    item.innerHTML = `
      <button class="history-select" type="button">
        <span>${escapeHTML(chat.title)}</span>
      </button>
      <button class="history-delete" type="button"
        aria-label="Chat löschen">×</button>
    `;

    item.querySelector(".history-select").addEventListener(
      "click",
      () => selectChat(chat.id)
    );

    item.querySelector(".history-delete").addEventListener(
      "click",
      event => {
        event.stopPropagation();
        deleteChat(chat.id);
      }
    );

    container.appendChild(item);
  });
}

/* =========================================
   MESSAGE RENDERING
========================================= */

function renderMessages() {
  const container = $("messages");
  if (!container) return;

  const chat = getActiveChat();

  container.innerHTML = "";

  if (!chat || !chat.messages.length) {
    container.innerHTML = `
      <div class="welcome-screen">
        <h1>FoxAI</h1>
        <p>Womit kann ich dir helfen?</p>
      </div>
    `;
    return;
  }

  chat.messages.forEach(message => {
    const element = document.createElement("div");

    element.className = `message ${message.role}`;

    element.innerHTML = `
      <div class="message-avatar">
        ${message.role === "user" ? "Du" : "Fox"}
      </div>
      <div class="message-content">
        ${escapeHTML(message.content).replace(/\n/g, "<br>")}
      </div>
    `;

    container.appendChild(element);

    if (message.sources?.length) {
      const sources = document.createElement("div");
      sources.className = "message-sources";

      sources.innerHTML = "<strong>Quellen</strong>";

      message.sources.forEach(source => {
        if (!source.url) return;

        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || source.url;

        sources.appendChild(link);
      });

      container.appendChild(sources);
    }
  });

  container.scrollTop = container.scrollHeight;
}

/* =========================================
   MESSAGE PREPARATION
========================================= */

function buildMessages(chat) {
  const messages = chat.messages.map(message => ({
    role: message.role,
    content: message.content
  }));

  const instructions = state.preferences.instructions.trim();

  if (instructions) {
    messages.unshift({
      role: "user",
      content:
        "[Nutzerpräferenzen für diese Unterhaltung: " +
        instructions.slice(0, 3000) +
        "]"
    });
  }

  return messages;
}

/* =========================================
   CHAT REQUEST
========================================= */

async function sendMessage() {
  const input = $("message");
  if (!input || state.controller) return;

  const content = input.value.trim();

  if (!content) return;

  let chat = getActiveChat();

  if (!chat) {
    createChat();
    chat = getActiveChat();
  }

  if (!chat) return;

  input.value = "";

  chat.messages.push({
    role: "user",
    content,
    time: Date.now()
  });

  if (chat.messages.filter(m => m.role === "user").length === 1) {
    chat.title = content.slice(0, 45);
  }

  chat.updated = Date.now();

  saveChats();
  renderHistory();
  renderMessages();

  await generateResponse(chat);
}

async function generateResponse(chat) {
  const sendButton = $("send");
  const stopButton = $("stop");

  state.controller = new AbortController();

  if (sendButton) sendButton.disabled = true;
  if (stopButton) stopButton.hidden = false;

  const temporary = {
    role: "assistant",
    content: "FoxAI denkt nach …",
    time: Date.now()
  };

  chat.messages.push(temporary);
  renderMessages();

  try {
    const response = await fetch(WORKER_URL + "/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: state.controller.signal,
      body: JSON.stringify({
        messages: buildMessages(chat).slice(0, -1),
        search: Boolean(
          $("research-toggle")?.checked ||
          state.preferences.research
        ),
        adultToken: getAdultToken()
      })
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.error || `Serverfehler (${response.status})`
      );
    }

    const reply = result.reply ||
      result.response ||
      result.answer ||
      result.choices?.[0]?.message?.content;

    if (!reply) {
      throw new Error("FoxAI hat keine Antwort erhalten.");
    }

    temporary.content = reply;
    temporary.sources = result.sources || [];
    temporary.time = Date.now();

    if (result.adultMode) {
      updateAdultStatus();
    }

    chat.updated = Date.now();

    saveChats();
    renderMessages();
    renderHistory();

  } catch (error) {
    if (error.name === "AbortError") {
      temporary.content = "Antwort wurde gestoppt.";
    } else {
      temporary.content = "Fehler: " + error.message;
      showToast(error.message);
    }

    saveChats();
    renderMessages();

  } finally {
    state.controller = null;

    if (sendButton) sendButton.disabled = false;
    if (stopButton) stopButton.hidden = true;
  }
}

function stopGeneration() {
  if (state.controller) {
    state.controller.abort();
    state.controller = null;
  }
}

/* =========================================
   ADULT MODE
========================================= */

function updateAdultStatus() {
  const status = $("adult-status");
  const enabled = Boolean(getAdultToken());

  if (status) {
    status.textContent = enabled
      ? "Erwachsenenmodus ist aktiv."
      : "Erwachsenenmodus ist deaktiviert.";

    status.classList.toggle("active", enabled);
  }

  const disableButton = $("adult-disable");
  const enableButton = $("adult-enable");

  if (disableButton) disableButton.disabled = !enabled;
  if (enableButton) enableButton.disabled = enabled;
}

function getDateOfBirth() {
  return $("adult-dob")?.value || "";
}

async function unlockAdultMode() {
  const dateOfBirth = getDateOfBirth();

  if (!dateOfBirth) {
    showToast("Bitte gib dein Geburtsdatum ein.");
    return;
  }

  try {
    const result = await requestAPI("/adult/unlock", {
      dateOfBirth
    });

    storeAdultToken(result.token, result.expiresIn);
    showToast("Erwachsenenmodus aktiviert.");

  } catch (error) {
    showToast(error.message);
  }
}

async function unlockDeveloperMode() {
  const code = $("adult-dev-code")?.value.trim();
  const dateOfBirth = getDateOfBirth();

  if (!code) {
    showToast("Bitte gib deinen Entwickler-Code ein.");
    return;
  }

  if (!dateOfBirth) {
    showToast("Bitte gib dein Geburtsdatum ein.");
    return;
  }

  const button = $("adult-dev-unlock");
  if (button) button.disabled = true;

  try {
    const result = await requestAPI("/adult/dev-unlock", {
      code,
      dateOfBirth
    });

    storeAdultToken(result.token, result.expiresIn);

    if ($("adult-dev-code")) {
      $("adult-dev-code").value = "";
    }

    showToast("Entwickler-Freischaltung erfolgreich.");

  } catch (error) {
    showToast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

/* =========================================
   SETTINGS
========================================= */

function loadSettingsIntoUI() {
  if ($("pref-name")) {
    $("pref-name").value = state.preferences.name || "";
  }

  if ($("pref-font")) {
    $("pref-font").value = state.preferences.font || 16;
  }

  if ($("pref-enter")) {
    $("pref-enter").checked = state.preferences.enter !== false;
  }

  if ($("pref-research")) {
    $("pref-research").checked =
      Boolean(state.preferences.research);
  }

  if ($("pref-instructions")) {
    $("pref-instructions").value =
      state.preferences.instructions || "";
  }

  document.documentElement.style.setProperty(
    "--chat-font-size",
    `${state.preferences.font || 16}px`
  );
}

function saveSettings() {
  state.preferences.name = $("pref-name")?.value.trim() || "";

  state.preferences.font =
    Math.min(24, Math.max(12, Number($("pref-font")?.value) || 16));

  state.preferences.enter =
    $("pref-enter")?.checked !== false;

  state.preferences.research =
    Boolean($("pref-research")?.checked);

  state.preferences.instructions =
    $("pref-instructions")?.value.trim() || "";

  savePreferences();
  loadSettingsIntoUI();

  closeSettings();
  showToast("Einstellungen gespeichert.");
}

function openSettings() {
  $("settings")?.classList.add("open");
}

function closeSettings() {
  $("settings")?.classList.remove("open");
}

/* =========================================
   SIDEBAR
========================================= */

function openSidebar() {
  $("sidebar")?.classList.add("open");
  $("backdrop")?.classList.add("show");
}

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("backdrop")?.classList.remove("show");
}

/* =========================================
   EVENTS
========================================= */

function bind(id, event, callback) {
  $(id)?.addEventListener(event, callback);
}

function setupEvents() {
  bind("new-chat", "click", createChat);

  bind("send", "click", sendMessage);

  bind("stop", "click", stopGeneration);

  bind("chat-form", "submit", event => {
    event.preventDefault();
    sendMessage();
  });

  bind("message", "keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      state.preferences.enter !== false
    ) {
      event.preventDefault();
      sendMessage();
    }
  });

  bind("chat-search", "input", event => {
    renderHistory(event.target.value);
  });

  bind("clear-chats", "click", clearChats);

  bind("open-sidebar", "click", openSidebar);
  bind("close-sidebar", "click", closeSidebar);
  bind("backdrop", "click", closeSidebar);

  bind("open-settings-side", "click", openSettings);
  bind("close-settings", "click", closeSettings);

  bind("save-settings", "click", saveSettings);

  bind("adult-enable", "click", unlockAdultMode);
  bind("adult-disable", "click", () => {
    disableAdultMode();
    showToast("Erwachsenenmodus deaktiviert.");
  });

  bind("adult-dev-unlock", "click", unlockDeveloperMode);

  bind("message", "input", () => {
    const button = $("send");
    if (button) {
      button.disabled = !$("message").value.trim();
    }
  });
}

/* =========================================
   INITIALIZATION
========================================= */

function initializeFoxAI() {
  loadData();
  getAdultToken();

  setupEvents();
  loadSettingsIntoUI();

  if (state.chats.length) {
    state.activeChat = state.chats[0].id;
  }

  renderHistory();
  renderMessages();
  updateAdultStatus();

  if ($("send")) {
    $("send").disabled = true;
  }

  console.log("FoxAI Frontend initialized.");
}

document.addEventListener("DOMContentLoaded", initializeFoxAI);
