
"use strict";

/* =========================================
   FOXAI – SCRIPT.JS
   VERSION 1.0
   BYTEON
========================================= */

const WORKER_URL =
  "https://foxai-backend.byteon-office.workers.dev";

const STORAGE_KEY = "foxai_chats_v1";
const PREFS_KEY = "foxai_preferences_v1";
const ADULT_TOKEN_KEY = "foxai_adult_token";
const ADULT_EXPIRES_KEY = "foxai_adult_expires";

/* =========================================
   ELEMENTS
========================================= */

const $ = id => document.getElementById(id);

let chats = loadJSON(STORAGE_KEY, []);
let preferences = {
  name: "User",
  font: "normal",
  enter: true,
  research: false,
  instructions: "",
  ...loadJSON(PREFS_KEY, {})
};

let currentChatId = null;
let controller = null;
let isGenerating = false;

/* =========================================
   STORAGE
========================================= */

function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function savePreferences() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
}

/* =========================================
   CHAT MANAGEMENT
========================================= */

function createChat() {
  const chat = {
    id: crypto.randomUUID(),
    title: "Neuer Chat",
    messages: [],
    created: Date.now()
  };

  chats.unshift(chat);
  currentChatId = chat.id;

  saveChats();
  renderHistory();
  renderMessages();
  closeSidebar();
}

function getCurrentChat() {
  return chats.find(chat => chat.id === currentChatId);
}

function selectChat(id) {
  currentChatId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}

function deleteChat(id) {
  chats = chats.filter(chat => chat.id !== id);

  if (currentChatId === id) {
    currentChatId = chats[0]?.id || null;
  }

  if (!currentChatId) {
    createChat();
  }

  saveChats();
  renderHistory();
  renderMessages();
}

function clearChats() {
  if (!confirm("Möchtest du wirklich alle Chats löschen?")) {
    return;
  }

  chats = [];
  currentChatId = null;

  saveChats();
  createChat();
}

/* =========================================
   CHAT HISTORY
========================================= */

function renderHistory() {
  const history = $("history");
  if (!history) return;

  history.replaceChildren();

  chats.forEach(chat => {
    const item = document.createElement("div");

    item.className =
      "history-item" +
      (chat.id === currentChatId ? " active" : "");

    const title = document.createElement("span");
    title.textContent = chat.title;

    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.title = "Chat löschen";

    remove.addEventListener("click", event => {
      event.stopPropagation();
      deleteChat(chat.id);
    });

    item.append(title, remove);

    item.addEventListener("click", () => {
      selectChat(chat.id);
    });

    history.appendChild(item);
  });
}

/* =========================================
   MESSAGE DISPLAY
========================================= */

function renderMessages() {
  const container = $("messages");
  if (!container) return;

  container.replaceChildren();

  const chat = getCurrentChat();

  if (!chat) {
    const welcome = document.createElement("div");
    welcome.className = "welcome-screen";
    welcome.textContent = "Wie kann ich dir helfen?";
    container.appendChild(welcome);
    return;
  }

  if (!chat.messages.length) {
    const welcome = document.createElement("div");
    welcome.className = "welcome-screen";
    welcome.textContent = "Wie kann ich dir helfen?";
    container.appendChild(welcome);
    return;
  }

  chat.messages.forEach(message => {
    addMessageElement(message.role, message.content);
  });

  container.scrollTop = container.scrollHeight;
}

function addMessageElement(role, content) {
  const container = $("messages");
  if (!container) return null;

  const message = document.createElement("div");
  message.className = `message ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "message-content";
  bubble.textContent = content;

  message.appendChild(bubble);
  container.appendChild(message);

  container.scrollTop = container.scrollHeight;

  return message;
}

function updateChatTitle(chat, text) {
  if (!chat || chat.messages.length > 1) return;

  chat.title = text.length > 35
    ? text.substring(0, 35) + "..."
    : text;

  saveChats();
  renderHistory();
}

/* =========================================
   MESSAGE CONTEXT
========================================= */

function buildMessages(chat) {
  const messages = [];

  if (preferences.instructions.trim()) {
    messages.push({
      role: "user",
      content:
        "[FoxAI Benutzeranweisungen: " +
        preferences.instructions.slice(0, 3000) +
        "]"
    });
  }

  messages.push(
    ...chat.messages.slice(-40)
  );

  return messages;
}

/* =========================================
   SEND MESSAGE
========================================= */

async function sendMessage() {
  const input = $("message");

  if (!input || isGenerating) return;

  const text = input.value.trim();

  if (!text) return;

  if (!currentChatId) {
    createChat();
  }

  const chat = getCurrentChat();
  if (!chat) return;

  chat.messages.push({
    role: "user",
    content: text
  });

  updateChatTitle(chat, text);
  saveChats();

  addMessageElement("user", text);

  input.value = "";

  await requestFoxAI(chat);
}

async function requestFoxAI(chat) {
  isGenerating = true;
  setGeneratingState(true);

  const assistantMessage = addMessageElement(
    "assistant",
    "FoxAI denkt nach..."
  );

  const bubble = assistantMessage?.querySelector(
    ".message-content"
  );

  try {
    controller = new AbortController();

    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: controller.signal,

      body: JSON.stringify({
        messages: buildMessages(chat),
        search: preferences.research,
        adultToken: getAdultToken()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || `Serverfehler ${response.status}`
      );
    }

    const reply = data.reply || "Keine Antwort erhalten.";

    if (bubble) {
      bubble.textContent = reply;
    }

    chat.messages.push({
      role: "assistant",
      content: reply
    });

    saveChats();

    if (Array.isArray(data.sources) && data.sources.length) {
      addSources(data.sources);
    }

    if (data.searchError) {
      showToast("Recherche: " + data.searchError);
    }

    updateModeIndicator(data);

  } catch (error) {
    if (error.name === "AbortError") {
      if (bubble) {
        bubble.textContent = "Antwort abgebrochen.";
      }
    } else {
      if (bubble) {
        bubble.textContent = "Fehler: " + error.message;
      }

      showToast(error.message);
    }

  } finally {
    controller = null;
    isGenerating = false;
    setGeneratingState(false);
  }
}

/* =========================================
   SOURCES
========================================= */

function addSources(sources) {
  const container = $("messages");
  if (!container) return;

  const section = document.createElement("div");
  section.className = "sources";

  const heading = document.createElement("strong");
  heading.textContent = "Quellen";
  section.appendChild(heading);

  sources.forEach(source => {
    if (!source.url) return;

    let url;

    try {
      url = new URL(source.url);

      if (!["http:", "https:"].includes(url.protocol)) {
        return;
      }
    } catch {
      return;
    }

    const link = document.createElement("a");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title || url.hostname;

    section.appendChild(link);
  });

  container.appendChild(section);
  container.scrollTop = container.scrollHeight;
}

/* =========================================
   MODE INDICATOR
========================================= */

function updateModeIndicator(data = {}) {
  const indicator = $("mode-indicator");
  if (!indicator) return;

  const modes = [];

  if (data.adultMode) {
    modes.push("18+");
  }

  if (data.searched) {
    modes.push("Recherche");
  }

  indicator.textContent = modes.length
    ? modes.join(" · ")
    : "Normal";
}

/* =========================================
   GENERATION CONTROLS
========================================= */

function setGeneratingState(active) {
  const send = $("send");
  const stop = $("stop");

  if (send) send.disabled = active;
  if (stop) stop.hidden = !active;
}

function stopGeneration() {
  if (controller) {
    controller.abort();
  }
}

/* =========================================
   ADULT TOKEN
========================================= */

function getAdultToken() {
  const token = localStorage.getItem(ADULT_TOKEN_KEY);
  const expires = Date.parse(
    localStorage.getItem(ADULT_EXPIRES_KEY) || ""
  );

  if (
    !token ||
    !Number.isFinite(expires) ||
    Date.now() >= expires
  ) {
    disableAdultMode();
    return null;
  }

  return token;
}

function setAdultToken(token, expiresAt) {
  localStorage.setItem(ADULT_TOKEN_KEY, token);
  localStorage.setItem(ADULT_EXPIRES_KEY, expiresAt);

  updateAdultStatus();
}

function disableAdultMode() {
  localStorage.removeItem(ADULT_TOKEN_KEY);
  localStorage.removeItem(ADULT_EXPIRES_KEY);

  updateAdultStatus();
}

function updateAdultStatus() {
  const status = $("adult-status");
  if (!status) return;

  status.textContent = getAdultToken()
    ? "Zugang aktiv"
    : "Kein Zugang aktiv";
}

/* =========================================
   ADULT AGE DECLARATION
========================================= */

async function unlockAdultMode() {
  const dob = $("adult-dob")?.value;

  if (!dob) {
    showToast("Bitte Geburtsdatum eingeben.");
    return;
  }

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

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(
        data.error || "Altersfreischaltung fehlgeschlagen."
      );
    }

    setAdultToken(data.token, data.expiresAt);
    showToast("Erwachsenenmodus aktiviert.");

  } catch (error) {
    showToast(error.message);
  }
}

/* =========================================
   DEVELOPER CODE
========================================= */

async function unlockWithDeveloperCode() {
  const input = $("adult-dev-code");
  const code = input?.value.trim();
  const dob = $("adult-dob")?.value;

  if (!code) {
    showToast("Bitte Entwickler-Code eingeben.");
    return;
  }

  if (!dob) {
    showToast("Bitte zuerst dein Geburtsdatum eingeben.");
    return;
  }

  const button = $("adult-dev-unlock");

  if (button) button.disabled = true;

  try {
    const response = await fetch(
      `${WORKER_URL}/adult/dev-unlock`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          code,
          dateOfBirth: dob
        })
      }
    );

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(
        data.error || "Entwickler-Code ungültig."
      );
    }

    setAdultToken(data.token, data.expiresAt);

    if (input) input.value = "";

    showToast("Entwicklerzugang aktiviert.");

  } catch (error) {
    showToast(error.message);

  } finally {
    if (button) button.disabled = false;
  }
}

/* =========================================
   SETTINGS
========================================= */

function loadSettings() {
  if ($("pref-name")) {
    $("pref-name").value = preferences.name;
  }

  if ($("pref-font")) {
    $("pref-font").value = preferences.font;
  }

  if ($("pref-enter")) {
    $("pref-enter").checked = preferences.enter;
  }

  if ($("pref-research")) {
    $("pref-research").checked = preferences.research;
  }

  if ($("pref-instructions")) {
    $("pref-instructions").value =
      preferences.instructions;
  }

  updateAdultStatus();
}

function saveSettings() {
  preferences.name =
    $("pref-name")?.value.trim() || "User";

  preferences.font =
    $("pref-font")?.value || "normal";

  preferences.enter =
    $("pref-enter")?.checked ?? true;

  preferences.research =
    $("pref-research")?.checked ?? false;

  preferences.instructions =
    $("pref-instructions")?.value || "";

  savePreferences();

  const profileName = $("profile-name");

  if (profileName) {
    profileName.textContent = preferences.name;
  }

  applyFontSize();
  updateResearchSetting();
  showToast("Einstellungen gespeichert.");
  closeSettings();
}

function applyFontSize() {
  const sizes = {
    small: "14px",
    normal: "16px",
    large: "19px"
  };

  document.documentElement.style.setProperty(
    "--chat-font-size",
    sizes[preferences.font] || sizes.normal
  );
}

function updateResearchSetting() {
  const research = $("research-toggle");

  if (research) {
    research.checked = preferences.research;
  }
}

function openSettings() {
  loadSettings();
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
  $("backdrop")?.classList.add("visible");
}

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("backdrop")?.classList.remove("visible");
}

/* =========================================
   SEARCH HISTORY
========================================= */

function searchHistory(query) {
  const history = $("history");
  if (!history) return;

  history.querySelectorAll(".history-item").forEach(item => {
    item.style.display =
      item.textContent.toLowerCase().includes(
        query.toLowerCase()
      )
        ? ""
        : "none";
  });
}

/* =========================================
   TOAST
========================================= */

let toastTimer;

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("visible");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 3000);
}

/* =========================================
   KEYBOARD
========================================= */

function handleInputKey(event) {
  if (event.key !== "Enter") return;
  if (event.shiftKey) return;

  if (preferences.enter) {
    event.preventDefault();
    sendMessage();
  }
}

/* =========================================
   EVENT LISTENERS
========================================= */

function bind(id, event, callback) {
  $(id)?.addEventListener(event, callback);
}

bind("new-chat", "click", createChat);
bind("send", "click", sendMessage);
bind("stop", "click", stopGeneration);

bind("open-sidebar", "click", openSidebar);
bind("close-sidebar", "click", closeSidebar);
bind("backdrop", "click", closeSidebar);

bind("open-settings", "click", openSettings);
bind("open-settings-side", "click", openSettings);
bind("close-settings", "click", closeSettings);

bind("save-settings", "click", saveSettings);
bind("clear-chats", "click", clearChats);

bind("adult-enable", "click", unlockAdultMode);
bind("adult-disable", "click", disableAdultMode);
bind("adult-dev-unlock", "click", unlockWithDeveloperCode);

bind("message", "keydown", handleInputKey);

bind("chat-search", "input", event => {
  searchHistory(event.target.value);
});

bind("research-toggle", "change", event => {
  preferences.research = event.target.checked;
  savePreferences();

  const indicator = $("mode-indicator");

  if (indicator) {
    indicator.textContent = event.target.checked
      ? "Recherche"
      : "Normal";
  }
});

/* =========================================
   INITIALIZATION
========================================= */

function initializeFoxAI() {
  if (!Array.isArray(chats)) {
    chats = [];
  }

  if (!chats.length) {
    createChat();
  } else {
    currentChatId = chats[0].id;
  }

  renderHistory();
  renderMessages();
  loadSettings();
  applyFontSize();

  const name = $("profile-name");

  if (name) {
    name.textContent = preferences.name;
  }

  updateResearchSetting();
  updateAdultStatus();
}

initializeFoxAI();

/* =========================================
   FOXAI READY
========================================= */
"use strict";

/* =========================================
   FOXAI – SCRIPT.JS
   VERSION 1.0
   BY BYTEON
========================================= */

const WORKER_URL =
  "https://foxai-backend.byteon-office.workers.dev";

const STORAGE_KEY = "foxai_chats_v1";
const PREFS_KEY = "foxai_preferences_v1";
const ADULT_TOKEN_KEY = "foxai_adult_token";
const ADULT_EXPIRES_KEY = "foxai_adult_expires";

const $ = (id) => document.getElementById(id);

let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let currentChatId = null;
let controller = null;
let isGenerating = false;

let preferences = JSON.parse(
  localStorage.getItem(PREFS_KEY) || "{}"
);

const defaults = {
  name: "User",
  font: "normal",
  enter: true,
  research: false,
  instructions: ""
};

preferences = { ...defaults, ...preferences };

/* =========================================
   STORAGE
========================================= */

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function savePreferences() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
}

/* =========================================
   CHAT MANAGEMENT
========================================= */

function createChat() {
  const chat = {
    id: crypto.randomUUID(),
    title: "Neuer Chat",
    messages: [],
    created: Date.now()
  };

  chats.unshift(chat);
  currentChatId = chat.id;

  saveChats();
  renderHistory();
  renderMessages();
}

function getCurrentChat() {
  return chats.find(chat => chat.id === currentChatId);
}

function selectChat(id) {
  currentChatId = id;
  renderHistory();
  renderMessages();
}

function deleteChat(id) {
  chats = chats.filter(chat => chat.id !== id);

  if (currentChatId === id) {
    currentChatId = chats[0]?.id || null;
  }

  saveChats();

  if (!currentChatId) createChat();

  renderHistory();
  renderMessages();
}

function clearChats() {
  if (!confirm("Alle Chats wirklich löschen?")) return;

  chats = [];
  currentChatId = null;

  saveChats();
  createChat();
}

/* =========================================
   HISTORY
========================================= */

function renderHistory() {
  const history = $("history");
  if (!history) return;

  history.innerHTML = "";

  chats.forEach(chat => {
    const item = document.createElement("div");
    item.className =
      "history-item" +
      (chat.id === currentChatId ? " active" : "");

    const title = document.createElement("span");
    title.textContent = chat.title;

    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.title = "Chat löschen";

    remove.addEventListener("click", event => {
      event.stopPropagation();
      deleteChat(chat.id);
    });

    item.append(title, remove);
    item.addEventListener("click", () => selectChat(chat.id));

    history.appendChild(item);
  });
}

/* =========================================
   MESSAGE DISPLAY
========================================= */

function renderMessages() {
  const container = $("messages");
  if (!container) return;

  container.innerHTML = "";

  const chat = getCurrentChat();

  if (!chat) {
    const empty = document.createElement("div");
    empty.className = "welcome-screen";
    empty.textContent = "Wie kann ich dir helfen?";
    container.appendChild(empty);
    return;
  }

  chat.messages.forEach(message => {
    addMessageElement(message.role, message.content);
  });

  container.scrollTop = container.scrollHeight;
}

function addMessageElement(role, content) {
  const container = $("messages");
  if (!container) return null;

  const message = document.createElement("div");
  message.className = `message ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "message-content";

  // Text sicher als Text anzeigen.
  bubble.textContent = content;

  message.appendChild(bubble);
  container.appendChild(message);

  container.scrollTop = container.scrollHeight;

  return message;
}

/* =========================================
   CHAT TITLE
========================================= */

function updateChatTitle(chat, text) {
  if (!chat || chat.messages.length > 1) return;

  chat.title =
    text.length > 35
      ? text.substring(0, 35) + "..."
      : text;

  saveChats();
  renderHistory();
}

/* =========================================
   ADULT ACCESS
========================================= */

function getAdultToken() {
  const token = localStorage.getItem(ADULT_TOKEN_KEY);
  const expires = Number(localStorage.getItem(ADULT_EXPIRES_KEY));

  if (!token || !expires || Date.now() >= expires) {
    localStorage.removeItem(ADULT_TOKEN_KEY);
    localStorage.removeItem(ADULT_EXPIRES_KEY);
    return null;
  }

  return token;
}

function setAdultToken(token, expiresAt) {
  localStorage.setItem(ADULT_TOKEN_KEY, token);
  localStorage.setItem(ADULT_EXPIRES_KEY, String(expiresAt));
  updateAdultStatus();
}

function disableAdultMode() {
  localStorage.removeItem(ADULT_TOKEN_KEY);
  localStorage.removeItem(ADULT_EXPIRES_KEY);
  updateAdultStatus();
}

function updateAdultStatus() {
  const status = $("adult-status");
  if (!status) return;

  status.textContent = getAdultToken()
    ? "Zugang aktiv"
    : "Kein Zugang aktiv";
}

/* =========================================
   ADULT AGE DECLARATION
========================================= */

async function unlockAdultMode() {
  const dob = $("adult-dob")?.value;

  if (!dob) {
    showToast("Bitte Geburtsdatum eingeben.");
    return;
  }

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

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(data.error || "Freischaltung fehlgeschlagen.");
    }

    setAdultToken(data.token, data.expiresAt);
    showToast("Zugang aktiviert.");

  } catch (error) {
    showToast(error.message);
  }
}

/* =========================================
   DEVELOPER CODE
========================================= */

async function unlockWithDeveloperCode() {
  const codeInput = $("adult-dev-code");
  const code = codeInput?.value.trim();

  if (!code) {
    showToast("Bitte Entwickler-Code eingeben.");
    return;
  }

  try {
    const response = await fetch(
      `${WORKER_URL}/adult/dev-unlock`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ code })
      }
    );

    const data = await response.json();

    if (!response.ok || !data.token) {
      throw new Error(data.error || "Ungültiger Entwickler-Code.");
    }

    setAdultToken(data.token, data.expiresAt);

    if (codeInput) codeInput.value = "";

    showToast("Entwicklerzugang aktiviert.");

  } catch (error) {
    showToast(error.message);
  }
}

/* =========================================
   SEND MESSAGE
========================================= */

async function sendMessage() {
  const input = $("message");
  if (!input || isGenerating) return;

  const text = input.value.trim();
  if (!text) return;

  if (!currentChatId) createChat();

  const chat = getCurrentChat();
  if (!chat) return;

  chat.messages.push({
    role: "user",
    content: text
  });

  updateChatTitle(chat, text);
  saveChats();

  addMessageElement("user", text);
  input.value = "";

  isGenerating = true;
  setGeneratingState(true);

  const assistantMessage = addMessageElement(
    "assistant",
    "FoxAI denkt nach..."
  );

  try {
    controller = new AbortController();

    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      signal: controller.signal,
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content: preferences.instructions || ""
          },
          ...chat.messages
        ],
        search: preferences.research,
        adultToken: getAdultToken()
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Serverfehler.");
    }

    const reply = data.reply || "Keine Antwort erhalten.";

    assistantMessage?.querySelector(
      ".message-content"
    )?.replaceChildren(document.createTextNode(reply));

    chat.messages.push({
      role: "assistant",
      content: reply
    });

    saveChats();

    if (data.sources?.length) {
      addSources(data.sources);
    }

  } catch (error) {
    if (error.name === "AbortError") {
      assistantMessage?.querySelector(
        ".message-content"
      )?.replaceChildren(
        document.createTextNode("Antwort abgebrochen.")
      );
    } else {
      assistantMessage?.querySelector(
        ".message-content"
      )?.replaceChildren(
        document.createTextNode("Fehler: " + error.message)
      );
    }

  } finally {
    controller = null;
    isGenerating = false;
    setGeneratingState(false);
  }
}

/* =========================================
   SOURCES
========================================= */

function addSources(sources) {
  const container = $("messages");
  if (!container || !Array.isArray(sources)) return;

  const section = document.createElement("div");
  section.className = "sources";

  const heading = document.createElement("strong");
  heading.textContent = "Quellen";
  section.appendChild(heading);

  sources.forEach(source => {
    if (!source.url) return;

    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title || source.url;

    section.appendChild(link);
  });

  container.appendChild(section);
}

/* =========================================
   GENERATION CONTROLS
========================================= */

function setGeneratingState(active) {
  const send = $("send");
  const stop = $("stop");

  if (send) send.disabled = active;
  if (stop) stop.hidden = !active;
}

function stopGeneration() {
  if (controller) controller.abort();
}

/* =========================================
   TOAST
========================================= */

let toastTimer;

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("visible");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("visible");
  }, 3000);
}

/* =========================================
   SETTINGS
========================================= */

function loadSettings() {
  if ($("pref-name")) {
    $("pref-name").value = preferences.name;
  }

  if ($("pref-font")) {
    $("pref-font").value = preferences.font;
  }

  if ($("pref-enter")) {
    $("pref-enter").checked = preferences.enter;
  }

  if ($("pref-research")) {
    $("pref-research").checked = preferences.research;
  }

  if ($("pref-instructions")) {
    $("pref-instructions").value = preferences.instructions;
  }

  updateAdultStatus();
}

function saveSettings() {
  preferences.name =
    $("pref-name")?.value || "User";

  preferences.font =
    $("pref-font")?.value || "normal";

  preferences.enter =
    $("pref-enter")?.checked ?? true;

  preferences.research =
    $("pref-research")?.checked ?? false;

  preferences.instructions =
    $("pref-instructions")?.value || "";

  savePreferences();

  showToast("Einstellungen gespeichert.");
  closeSettings();
}

function openSettings() {
  $("settings")?.classList.add("open");
  loadSettings();
}

function closeSettings() {
  $("settings")?.classList.remove("open");
}

/* =========================================
   SIDEBAR
========================================= */

function openSidebar() {
  $("sidebar")?.classList.add("open");
  $("backdrop")?.classList.add("visible");
}

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("backdrop")?.classList.remove("visible");
}

/* =========================================
   SEARCH HISTORY
========================================= */

function searchHistory(query) {
  const history = $("history");
  if (!history) return;

  const items = history.querySelectorAll(".history-item");

  items.forEach(item => {
    item.style.display =
      item.textContent.toLowerCase().includes(query.toLowerCase())
        ? ""
        : "none";
  });
}

/* =========================================
   KEYBOARD
========================================= */

function handleInputKey(event) {
  if (event.key !== "Enter") return;

  if (event.shiftKey) return;

  if (preferences.enter) {
    event.preventDefault();
    sendMessage();
  }
}

/* =========================================
   EVENT LISTENERS
========================================= */

function bind(id, event, callback) {
  $(id)?.addEventListener(event, callback);
}

bind("new-chat", "click", createChat);
bind("send", "click", sendMessage);
bind("stop", "click", stopGeneration);

bind("open-sidebar", "click", openSidebar);
bind("close-sidebar", "click", closeSidebar);
bind("backdrop", "click", closeSidebar);

bind("open-settings", "click", openSettings);
bind("open-settings-side", "click", openSettings);
bind("close-settings", "click", closeSettings);

bind("save-settings", "click", saveSettings);
bind("clear-chats", "click", clearChats);

bind("adult-enable", "click", unlockAdultMode);
bind("adult-disable", "click", disableAdultMode);
bind("adult-dev-unlock", "click", unlockWithDeveloperCode);

bind("message", "keydown", handleInputKey);

bind("chat-search", "input", event => {
  searchHistory(event.target.value);
});

/* =========================================
   INITIALIZATION
========================================= */

function initializeFoxAI() {
  if (!chats.length) {
    createChat();
  } else {
    currentChatId = chats[0].id;
  }

  renderHistory();
  renderMessages();
  loadSettings();

  const name = $("profile-name");
  if (name) name.textContent = preferences.name;

  const research = $("research-toggle");
  if (research) {
    research.checked = preferences.research;

    research.addEventListener("change", () => {
      preferences.research = research.checked;
      savePreferences();
    });
  }

  const mode = $("mode-indicator");
  if (mode) {
    mode.textContent = preferences.research
      ? "Recherche aktiv"
      : "Normaler Modus";
  }
}

initializeFoxAI();

/* =========================================
   FOXAI READY
========================================= */
