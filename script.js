
"use strict";

/* =========================================
   FOXAI FRONTEND 1.1
   BYTEON
   MARKDOWN RENDERING
========================================= */

const WORKER_URL =
  "https://foxai-backend.byteon-office.workers.dev";

const KEYS = {
  chats: "foxai_chats_v1",
  preferences: "foxai_preferences_v1",
  devToken: "foxai_dev_token",
  devExpiry: "foxai_dev_expiry"
};

const $ = id => document.getElementById(id);

const state = {
  chats: [],
  activeChatId: null,
  controller: null,
  devToken: null,
  preferences: {
    name: "",
    font: 16,
    enter: true,
    research: false,
    instructions: ""
  }
};

/* =========================================
   STORAGE & HELPERS
========================================= */

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("Speichern fehlgeschlagen:", error);
    toast("Daten konnten nicht gespeichert werden.");
  }
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(
    () => element.classList.remove("show"),
    3200
  );
}

async function api(path, data, signal) {
  const response = await fetch(WORKER_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.error || `Serverfehler ${response.status}`
    );
  }

  return result;
}

/* =========================================
   MARKDOWN – INLINE
========================================= */

function renderInline(text) {
  const placeholders = [];

  function storeHTML(html) {
    const token = `FOXPLACEHOLDER${placeholders.length}END`;
    placeholders.push(html);
    return token;
  }

  let value = String(text);

  // Inline-Code schützen
  value = value.replace(/`([^`\n]+)`/g, (_, code) => {
    return storeHTML(`<code>${escapeHTML(code)}</code>`);
  });

  // Markdown-Links
  value = value.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, rawURL) => {
      try {
        const url = new URL(rawURL);

        if (!["http:", "https:"].includes(url.protocol)) {
          return escapeHTML(label);
        }

        return storeHTML(
          `<a href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)}</a>`
        );
      } catch {
        return escapeHTML(label);
      }
    }
  );

  // Restlichen Text escapen
  value = escapeHTML(value);

  // Fett
  value = value.replace(
    /\*\*(.+?)\*\*/g,
    "<strong>$1</strong>"
  );

  value = value.replace(
    /__(.+?)__/g,
    "<strong>$1</strong>"
  );

  // Kursiv
  value = value.replace(
    /(^|[^\*])\*([^*\n]+)\*(?!\*)/g,
    "$1<em>$2</em>"
  );

  value = value.replace(
    /(^|[^_])_([^_\n]+)_(?!_)/g,
    "$1<em>$2</em>"
  );

  // Durchgestrichen
  value = value.replace(
    /~~(.+?)~~/g,
    "<del>$1</del>"
  );

  // Geschützte Elemente wieder einsetzen
  placeholders.forEach((html, index) => {
    value = value.replace(
      `FOXPLACEHOLDER${index}END`,
      html
    );
  });

  return value;
}

/* =========================================
   MARKDOWN – BLOCKS
========================================= */

function renderMarkdown(markdown) {
  const lines = String(markdown ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  const output = [];
  let paragraph = [];
  let index = 0;

  function flushParagraph() {
    if (!paragraph.length) return;

    const text = paragraph
      .map(line => line.trim())
      .join(" ");

    if (text.trim()) {
      output.push(`<p>${renderInline(text)}</p>`);
    }

    paragraph = [];
  }

  function isTableDelimiter(line) {
    return /^\s*\|?[\s:|-]+\|?\s*$/.test(line) &&
      line.includes("-");
  }

  function splitTableRow(line) {
    return line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map(cell => cell.trim());
  }

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    // Leere Zeilen
    if (!trimmed) {
      flushParagraph();
      index++;
      continue;
    }

    // Codeblöcke
    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      flushParagraph();

      const marker = trimmed.startsWith("```") ? "```" : "~~~";
      const language = trimmed.slice(marker.length).trim();

      const codeLines = [];
      index++;

      while (
        index < lines.length &&
        !lines[index].trim().startsWith(marker)
      ) {
        codeLines.push(lines[index]);
        index++;
      }

      if (index < lines.length) index++;

      const code = escapeHTML(codeLines.join("\n"));
      const languageClass = /^[a-zA-Z0-9_-]+$/.test(language)
        ? ` class="language-${language}"`
        : "";

      output.push(
        `<pre><code${languageClass}>${code}</code></pre>`
      );

      continue;
    }

    // Überschriften
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);

    if (heading) {
      flushParagraph();

      const level = heading[1].length;
      output.push(
        `<h${level}>${renderInline(heading[2])}</h${level}>`
      );

      index++;
      continue;
    }

    // Horizontale Linie
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph();
      output.push("<hr>");
      index++;
      continue;
    }

    // Tabellen
    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      isTableDelimiter(lines[index + 1])
    ) {
      flushParagraph();

      const headers = splitTableRow(line);
      index += 2;

      let rows = "";

      while (
        index < lines.length &&
        lines[index].trim().includes("|")
      ) {
        const cells = splitTableRow(lines[index]);

        rows += "<tr>" + headers.map((_, cellIndex) => {
          return `<td>${renderInline(cells[cellIndex] || "")}</td>`;
        }).join("") + "</tr>";

        index++;
      }

      output.push(
        `<div class="markdown-table-wrap"><table><thead><tr>${headers
          .map(cell => `<th>${renderInline(cell)}</th>`)
          .join("")}</tr></thead><tbody>${rows}</tbody></table></div>`
      );

      continue;
    }

    // Blockzitate
    if (trimmed.startsWith(">")) {
      flushParagraph();

      const quoteLines = [];

      while (
        index < lines.length &&
        lines[index].trim().startsWith(">")
      ) {
        quoteLines.push(
          lines[index].trim().replace(/^>\s?/, "")
        );
        index++;
      }

      output.push(
        `<blockquote>${renderMarkdown(quoteLines.join("\n"))}</blockquote>`
      );

      continue;
    }

    // Aufzählungen
    const unordered = trimmed.match(/^[-*+]\s+(.+)$/);

    if (unordered) {
      flushParagraph();

      const items = [];

      while (index < lines.length) {
        const match = lines[index].trim().match(/^[-*+]\s+(.+)$/);
        if (!match) break;

        items.push(`<li>${renderInline(match[1])}</li>`);
        index++;
      }

      output.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Nummerierte Listen
    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);

    if (ordered) {
      flushParagraph();

      const items = [];

      while (index < lines.length) {
        const match = lines[index].trim().match(/^\d+[.)]\s+(.+)$/);
        if (!match) break;

        items.push(`<li>${renderInline(match[1])}</li>`);
        index++;
      }

      output.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Normaler Absatz
    paragraph.push(line);
    index++;
  }

  flushParagraph();

  return output.join("\n");
}

/* =========================================
   CHATS
========================================= */

function activeChat() {
  return state.chats.find(
    chat => chat.id === state.activeChatId
  ) || null;
}

function persistChats() {
  saveStorage(KEYS.chats, state.chats);
}

function newChat() {
  const chat = {
    id: makeId(),
    title: "Neuer Chat",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  state.chats.unshift(chat);
  state.activeChatId = chat.id;

  persistChats();
  renderHistory();
  renderMessages();
  closeSidebar();
  $("message")?.focus();
}

function selectChat(id) {
  state.activeChatId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}

function removeChat(id) {
  state.chats = state.chats.filter(
    chat => chat.id !== id
  );

  if (state.activeChatId === id) {
    state.activeChatId = state.chats[0]?.id || null;
  }

  persistChats();
  renderHistory();
  renderMessages();
}

function clearChats() {
  if (!confirm("Möchtest du wirklich alle Chats löschen?")) return;

  state.chats = [];
  state.activeChatId = null;

  persistChats();
  renderHistory();
  renderMessages();
  toast("Chatverlauf gelöscht.");
}

function renderHistory(filter = "") {
  const container = $("history");
  if (!container) return;

  container.replaceChildren();

  const query = filter.toLowerCase();

  state.chats
    .filter(chat => chat.title.toLowerCase().includes(query))
    .forEach(chat => {
      const item = document.createElement("div");

      item.className = "history-item" +
        (chat.id === state.activeChatId ? " active" : "");

      const select = document.createElement("button");
      select.className = "history-select";
      select.textContent = chat.title;
      select.type = "button";
      select.addEventListener("click", () => selectChat(chat.id));

      const remove = document.createElement("button");
      remove.className = "history-delete";
      remove.textContent = "×";
      remove.type = "button";
      remove.setAttribute("aria-label", "Chat löschen");
      remove.addEventListener("click", () => removeChat(chat.id));

      item.append(select, remove);
      container.appendChild(item);
    });
}

/* =========================================
   MESSAGE DISPLAY
========================================= */

function renderSources(container, sources) {
  if (!Array.isArray(sources) || !sources.length) return;

  const sourceBox = document.createElement("div");
  sourceBox.className = "message-sources";

  const heading = document.createElement("strong");
  heading.textContent = "Quellen";
  sourceBox.appendChild(heading);

  sources.forEach(source => {
    try {
      const url = new URL(source.url);

      if (!["https:", "http:"].includes(url.protocol)) return;

      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = source.title || url.hostname;

      sourceBox.appendChild(link);
    } catch {
      // Ungültige URL ignorieren.
    }
  });

  if (sourceBox.children.length > 1) {
    container.appendChild(sourceBox);
  }
}

function renderMessages() {
  const container = $("messages");
  if (!container) return;

  container.replaceChildren();

  const chat = activeChat();

  if (!chat || !chat.messages.length) {
    const welcome = document.createElement("div");
    welcome.className = "welcome-screen";

    const logo = document.createElement("div");
    logo.className = "welcome-logo";
    logo.textContent = "F";

    const title = document.createElement("h1");
    title.textContent = "Was kann ich für dich tun?";

    const description = document.createElement("p");
    description.textContent = "Frag FoxAI alles, was dich interessiert.";

    welcome.append(logo, title, description);
    container.appendChild(welcome);
    return;
  }

  chat.messages.forEach(message => {
    const row = document.createElement("div");
    row.className = `message ${message.role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "Du" : "Fox";

    const content = document.createElement("div");
    content.className = "message-content";

    if (message.role === "assistant") {
      content.innerHTML = renderMarkdown(message.content);
    } else {
      content.textContent = message.content;
    }

    row.append(avatar, content);
    container.appendChild(row);

    if (message.role === "assistant") {
      renderSources(container, message.sources);
    }
  });

  container.scrollTop = container.scrollHeight;
}

/* =========================================
   REQUEST
========================================= */

function buildRequestMessages(chat) {
  const messages = chat.messages.map(message => ({
    role: message.role,
    content: message.content
  }));

  const instructions = state.preferences.instructions.trim();

  if (instructions) {
    messages.unshift({
      role: "user",
      content:
        "[Persönliche Antwortpräferenzen: " +
        instructions.slice(0, 3000) +
        "]"
    });
  }

  return messages;
}

async function sendMessage(event) {
  event?.preventDefault();

  if (state.controller) return;

  const input = $("message");
  const content = input?.value.trim();

  if (!content) return;

  let chat = activeChat();

  if (!chat) {
    newChat();
    chat = activeChat();
  }

  if (!chat) return;

  input.value = "";
  updateSendButton();

  chat.messages.push({
    role: "user",
    content,
    time: Date.now()
  });

  if (chat.messages.filter(m => m.role === "user").length === 1) {
    chat.title = content.slice(0, 48);
  }

  chat.updatedAt = Date.now();

  persistChats();
  renderHistory();
  renderMessages();

  await generateAnswer(chat);
}

async function generateAnswer(chat) {
  const send = $("send");
  const stop = $("stop");

  state.controller = new AbortController();

  if (send) send.disabled = true;
  if (stop) stop.hidden = false;

  const placeholder = {
    role: "assistant",
    content: "FoxAI denkt nach …",
    time: Date.now()
  };

  chat.messages.push(placeholder);
  renderMessages();

  try {
    const result = await api("/", {
      messages: buildRequestMessages(chat).slice(0, -1),
      search: Boolean(
        $("research-toggle")?.checked ||
        state.preferences.research
      ),
      devToken: getDevToken()
    }, state.controller.signal);

    if (typeof result.reply !== "string") {
      throw new Error("FoxAI hat keine gültige Antwort erhalten.");
    }

    placeholder.content = result.reply;
    placeholder.sources = Array.isArray(result.sources)
      ? result.sources
      : [];

    placeholder.time = Date.now();
    chat.updatedAt = Date.now();

    persistChats();
    renderMessages();
    renderHistory();

  } catch (error) {
    placeholder.content = error.name === "AbortError"
      ? "Antwort wurde gestoppt."
      : "Fehler: " + error.message;

    persistChats();
    renderMessages();

    if (error.name !== "AbortError") {
      toast(error.message);
    }

  } finally {
    state.controller = null;

    if (send) send.disabled = !inputHasText();
    if (stop) stop.hidden = true;
  }
}

function inputHasText() {
  return Boolean($("message")?.value.trim());
}

function updateSendButton() {
  const button = $("send");

  if (button) {
    button.disabled = !inputHasText() || Boolean(state.controller);
  }
}

function stopGeneration() {
  state.controller?.abort();
}

/* =========================================
   DEVELOPER ACCESS
========================================= */

function getDevToken() {
  const token = sessionStorage.getItem(KEYS.devToken);
  const expiry = Number(sessionStorage.getItem(KEYS.devExpiry));

  if (!token || !expiry || expiry <= Date.now()) {
    sessionStorage.removeItem(KEYS.devToken);
    sessionStorage.removeItem(KEYS.devExpiry);

    state.devToken = null;
    updateDevStatus();

    return null;
  }

  state.devToken = token;
  return token;
}

function storeDevToken(token, expiresIn) {
  const expiry = Date.now() + expiresIn * 1000;

  sessionStorage.setItem(KEYS.devToken, token);
  sessionStorage.setItem(KEYS.devExpiry, String(expiry));

  state.devToken = token;
  updateDevStatus();
}

function lockDeveloper() {
  sessionStorage.removeItem(KEYS.devToken);
  sessionStorage.removeItem(KEYS.devExpiry);

  state.devToken = null;
  updateDevStatus();

  toast("Entwicklerbereich gesperrt.");
}

function updateDevStatus() {
  const enabled = Boolean(state.devToken);
  const status = $("dev-status");
  const panel = $("dev-panel");

  if (status) {
    status.textContent = enabled
      ? "Entwicklerbereich freigeschaltet."
      : "Entwicklerbereich gesperrt.";

    status.classList.toggle("active", enabled);
  }

  if (panel) panel.hidden = !enabled;

  const indicator = $("mode-indicator");

  if (indicator) {
    indicator.textContent = enabled ? "Developer" : "Standard";
  }
}

async function unlockDeveloper() {
  const codeInput = $("dev-code");
  const code = codeInput?.value.trim();

  if (!code) {
    toast("Bitte Entwickler-Code eingeben.");
    return;
  }

  const button = $("dev-unlock");
  if (button) button.disabled = true;

  try {
    const result = await api("/dev/unlock", { code });

    if (!result.token || !result.expiresIn) {
      throw new Error("Ungültige Serverantwort.");
    }

    storeDevToken(result.token, result.expiresIn);

    if (codeInput) codeInput.value = "";

    toast("Entwicklerbereich freigeschaltet.");

  } catch (error) {
    toast(error.message);

  } finally {
    if (button) button.disabled = false;
  }
}

function showDevDetails() {
  const details = $("dev-details");
  if (!details) return;

  const token = getDevToken();

  if (!token) {
    details.textContent = "Keine aktive Freischaltung.";
    return;
  }

  const expiry = Number(sessionStorage.getItem(KEYS.devExpiry));

  details.textContent =
    "Sitzung aktiv bis " +
    new Date(expiry).toLocaleTimeString("de-AT");
}

/* =========================================
   SETTINGS
========================================= */

function loadSettings() {
  const saved = readStorage(KEYS.preferences, {});
  state.preferences = { ...state.preferences, ...saved };

  if ($("pref-name")) {
    $("pref-name").value = state.preferences.name;
  }

  if ($("pref-font")) {
    $("pref-font").value = String(state.preferences.font);
  }

  if ($("pref-enter")) {
    $("pref-enter").checked = state.preferences.enter;
  }

  if ($("pref-research")) {
    $("pref-research").checked = state.preferences.research;
  }

  if ($("pref-instructions")) {
    $("pref-instructions").value = state.preferences.instructions;
  }

  applyPreferences();
}

function applyPreferences() {
  document.documentElement.style.setProperty(
    "--chat-font-size",
    `${state.preferences.font}px`
  );

  const name = state.preferences.name.trim();

  if ($("profile-name")) {
    $("profile-name").textContent = name || "FoxAI Nutzer";
  }
}

function saveSettings() {
  state.preferences = {
    name: $("pref-name")?.value.trim() || "",
    font: Number($("pref-font")?.value) || 16,
    enter: $("pref-enter")?.checked !== false,
    research: Boolean($("pref-research")?.checked),
    instructions: $("pref-instructions")?.value.trim() || ""
  };

  saveStorage(KEYS.preferences, state.preferences);

  applyPreferences();
  closeSettings();

  toast("Einstellungen gespeichert.");
}

function openSettings() {
  $("settings")?.classList.add("open");
  $("settings")?.setAttribute("aria-hidden", "false");
}

function closeSettings() {
  $("settings")?.classList.remove("open");
  $("settings")?.setAttribute("aria-hidden", "true");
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
  bind("chat-form", "submit", sendMessage);
  bind("message", "input", updateSendButton);

  bind("message", "keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      state.preferences.enter
    ) {
      event.preventDefault();
      sendMessage();
    }
  });

  bind("new-chat", "click", newChat);
  bind("stop", "click", stopGeneration);

  bind("chat-search", "input", event => {
    renderHistory(event.target.value);
  });

  bind("open-sidebar", "click", openSidebar);
  bind("close-sidebar", "click", closeSidebar);
  bind("backdrop", "click", closeSidebar);

  bind("open-settings-side", "click", openSettings);
  bind("open-settings-top", "click", openSettings);
  bind("close-settings", "click", closeSettings);
  bind("save-settings", "click", saveSettings);

  bind("dev-unlock", "click", unlockDeveloper);
  bind("dev-lock", "click", lockDeveloper);
  bind("dev-copy-status", "click", showDevDetails);

  bind("research-toggle", "change", event => {
    const indicator = $("mode-indicator");

    if (indicator && !state.devToken) {
      indicator.textContent = event.target.checked
        ? "Websuche"
        : "Standard";
    }
  });
}

/* =========================================
   START
========================================= */

function initialize() {
  state.chats = readStorage(KEYS.chats, []);

  if (!Array.isArray(state.chats)) {
    state.chats = [];
  }

  // Alte oder unvollständige Chatdaten absichern
  state.chats = state.chats
    .filter(chat => chat && typeof chat.id === "string")
    .map(chat => ({
      ...chat,
      title: typeof chat.title === "string" ? chat.title : "Neuer Chat",
      messages: Array.isArray(chat.messages)
        ? chat.messages.filter(message =>
            message &&
            ["user", "assistant"].includes(message.role) &&
            typeof message.content === "string"
          )
        : []
    }));

  loadSettings();

  if (state.chats.length) {
    state.activeChatId = state.chats[0].id;
  }

  setupEvents();
  getDevToken();
  renderHistory();
  renderMessages();
  updateSendButton();

  console.log("FoxAI 1.1 gestartet.");
}

document.addEventListener("DOMContentLoaded", initialize);

"use strict";

/* =========================================
   FOXAI FRONTEND 1.0
   BYTEON
========================================= */

const WORKER_URL =
  "https://foxai-backend.byteon-office.workers.dev";

const KEYS = {
  chats: "foxai_chats_v1",
  preferences: "foxai_preferences_v1",
  devToken: "foxai_dev_token",
  devExpiry: "foxai_dev_expiry"
};

const $ = id => document.getElementById(id);

const state = {
  chats: [],
  activeChatId: null,
  controller: null,
  devToken: null,
  preferences: {
    name: "",
    font: 16,
    enter: true,
    research: false,
    instructions: ""
  }
};

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 3200);
}

async function api(path, data, signal) {
  const response = await fetch(WORKER_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || `Serverfehler ${response.status}`);
  }

  return result;
}

/* =========================================
   CHATS
========================================= */

function activeChat() {
  return state.chats.find(chat => chat.id === state.activeChatId) || null;
}

function persistChats() {
  saveStorage(KEYS.chats, state.chats);
}

function newChat() {
  const chat = {
    id: makeId(),
    title: "Neuer Chat",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  state.chats.unshift(chat);
  state.activeChatId = chat.id;

  persistChats();
  renderHistory();
  renderMessages();
  closeSidebar();
  $("message")?.focus();
}

function selectChat(id) {
  state.activeChatId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}

function removeChat(id) {
  state.chats = state.chats.filter(chat => chat.id !== id);

  if (state.activeChatId === id) {
    state.activeChatId = state.chats[0]?.id || null;
  }

  persistChats();
  renderHistory();
  renderMessages();
}

function clearChats() {
  if (!confirm("Möchtest du wirklich alle Chats löschen?")) return;

  state.chats = [];
  state.activeChatId = null;

  persistChats();
  renderHistory();
  renderMessages();
  toast("Chatverlauf gelöscht.");
}

function renderHistory(filter = "") {
  const container = $("history");
  if (!container) return;

  container.replaceChildren();

  const query = filter.toLowerCase();

  state.chats
    .filter(chat => chat.title.toLowerCase().includes(query))
    .forEach(chat => {
      const item = document.createElement("div");
      item.className = "history-item" +
        (chat.id === state.activeChatId ? " active" : "");

      const select = document.createElement("button");
      select.className = "history-select";
      select.textContent = chat.title;
      select.type = "button";
      select.addEventListener("click", () => selectChat(chat.id));

      const remove = document.createElement("button");
      remove.className = "history-delete";
      remove.textContent = "×";
      remove.type = "button";
      remove.setAttribute("aria-label", "Chat löschen");
      remove.addEventListener("click", () => removeChat(chat.id));

      item.append(select, remove);
      container.appendChild(item);
    });
}

/* =========================================
   MESSAGE DISPLAY
========================================= */

function renderMessages() {
  const container = $("messages");
  if (!container) return;

  container.replaceChildren();

  const chat = activeChat();

  if (!chat || !chat.messages.length) {
    const welcome = document.createElement("div");
    welcome.className = "welcome-screen";
    welcome.innerHTML = `
      <div class="welcome-logo">F</div>
      <h1>Was kann ich für dich tun?</h1>
      <p>Frag FoxAI alles, was dich interessiert.</p>
    `;
    container.appendChild(welcome);
    return;
  }

  chat.messages.forEach(message => {
    const row = document.createElement("div");
    row.className = `message ${message.role}`;

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "Du" : "Fox";

    const content = document.createElement("div");
    content.className = "message-content";
    content.textContent = message.content;

    row.append(avatar, content);
    container.appendChild(row);

    if (message.sources?.length) {
      const sources = document.createElement("div");
      sources.className = "message-sources";

      const heading = document.createElement("strong");
      heading.textContent = "Quellen";
      sources.appendChild(heading);

      message.sources.forEach(source => {
        try {
          const url = new URL(source.url);
          if (!["https:", "http:"].includes(url.protocol)) return;

          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title || url.hostname;
          sources.appendChild(link);
        } catch {
          // Ungültige URL ignorieren.
        }
      });

      container.appendChild(sources);
    }
  });

  container.scrollTop = container.scrollHeight;
}

/* =========================================
   REQUEST
========================================= */

function buildRequestMessages(chat) {
  const messages = chat.messages.map(message => ({
    role: message.role,
    content: message.content
  }));

  const instructions = state.preferences.instructions.trim();

  if (instructions) {
    messages.unshift({
      role: "user",
      content:
        "[Persönliche Antwortpräferenzen: " +
        instructions.slice(0, 3000) +
        "]"
    });
  }

  return messages;
}

async function sendMessage(event) {
  event?.preventDefault();

  if (state.controller) return;

  const input = $("message");
  const content = input?.value.trim();

  if (!content) return;

  let chat = activeChat();

  if (!chat) {
    newChat();
    chat = activeChat();
  }

  if (!chat) return;

  input.value = "";
  updateSendButton();

  chat.messages.push({
    role: "user",
    content,
    time: Date.now()
  });

  if (chat.messages.filter(m => m.role === "user").length === 1) {
    chat.title = content.slice(0, 48);
  }

  chat.updatedAt = Date.now();

  persistChats();
  renderHistory();
  renderMessages();

  await generateAnswer(chat);
}

async function generateAnswer(chat) {
  const send = $("send");
  const stop = $("stop");

  state.controller = new AbortController();

  if (send) send.disabled = true;
  if (stop) stop.hidden = false;

  const placeholder = {
    role: "assistant",
    content: "FoxAI denkt nach …",
    time: Date.now()
  };

  chat.messages.push(placeholder);
  renderMessages();

  try {
    const result = await api("/", {
      messages: buildRequestMessages(chat).slice(0, -1),
      search: Boolean(
        $("research-toggle")?.checked ||
        state.preferences.research
      ),
      devToken: getDevToken()
    }, state.controller.signal);

    placeholder.content = result.reply;
    placeholder.sources = result.sources || [];
    placeholder.time = Date.now();

    chat.updatedAt = Date.now();

    persistChats();
    renderMessages();
    renderHistory();

  } catch (error) {
    placeholder.content = error.name === "AbortError"
      ? "Antwort wurde gestoppt."
      : "Fehler: " + error.message;

    persistChats();
    renderMessages();

    if (error.name !== "AbortError") toast(error.message);

  } finally {
    state.controller = null;
    if (send) send.disabled = !inputHasText();
    if (stop) stop.hidden = true;
  }
}

function inputHasText() {
  return Boolean($("message")?.value.trim());
}

function updateSendButton() {
  const button = $("send");
  if (button) button.disabled = !inputHasText() || Boolean(state.controller);
}

function stopGeneration() {
  state.controller?.abort();
}

/* =========================================
   DEVELOPER ACCESS
========================================= */

function getDevToken() {
  const token = sessionStorage.getItem(KEYS.devToken);
  const expiry = Number(sessionStorage.getItem(KEYS.devExpiry));

  if (!token || !expiry || expiry <= Date.now()) {
    sessionStorage.removeItem(KEYS.devToken);
    sessionStorage.removeItem(KEYS.devExpiry);
    state.devToken = null;
    updateDevStatus();
    return null;
  }

  state.devToken = token;
  return token;
}

function storeDevToken(token, expiresIn) {
  const expiry = Date.now() + expiresIn * 1000;

  sessionStorage.setItem(KEYS.devToken, token);
  sessionStorage.setItem(KEYS.devExpiry, String(expiry));

  state.devToken = token;
  updateDevStatus();
}

function lockDeveloper() {
  sessionStorage.removeItem(KEYS.devToken);
  sessionStorage.removeItem(KEYS.devExpiry);

  state.devToken = null;
  updateDevStatus();
  toast("Entwicklerbereich gesperrt.");
}

function updateDevStatus() {
  const enabled = Boolean(state.devToken);
  const status = $("dev-status");
  const panel = $("dev-panel");

  if (status) {
    status.textContent = enabled
      ? "Entwicklerbereich freigeschaltet."
      : "Entwicklerbereich gesperrt.";

    status.classList.toggle("active", enabled);
  }

  if (panel) panel.hidden = !enabled;

  const indicator = $("mode-indicator");
  if (indicator) {
    indicator.textContent = enabled ? "Developer" : "Standard";
  }
}

async function unlockDeveloper() {
  const codeInput = $("dev-code");
  const code = codeInput?.value.trim();

  if (!code) {
    toast("Bitte Entwickler-Code eingeben.");
    return;
  }

  const button = $("dev-unlock");
  if (button) button.disabled = true;

  try {
    const result = await api("/dev/unlock", { code });

    storeDevToken(result.token, result.expiresIn);

    if (codeInput) codeInput.value = "";

    toast("Entwicklerbereich freigeschaltet.");
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

function showDevDetails() {
  const details = $("dev-details");
  if (!details) return;

  const token = getDevToken();

  if (!token) {
    details.textContent = "Keine aktive Freischaltung.";
    return;
  }

  const expiry = Number(sessionStorage.getItem(KEYS.devExpiry));

  details.textContent =
    "Sitzung aktiv bis " +
    new Date(expiry).toLocaleTimeString("de-AT");
}

/* =========================================
   SETTINGS
========================================= */

function loadSettings() {
  const saved = readStorage(KEYS.preferences, {});
  state.preferences = { ...state.preferences, ...saved };

  if ($("pref-name")) $("pref-name").value = state.preferences.name;
  if ($("pref-font")) $("pref-font").value = String(state.preferences.font);
  if ($("pref-enter")) $("pref-enter").checked = state.preferences.enter;
  if ($("pref-research")) $("pref-research").checked = state.preferences.research;
  if ($("pref-instructions")) {
    $("pref-instructions").value = state.preferences.instructions;
  }

  applyPreferences();
}

function applyPreferences() {
  document.documentElement.style.setProperty(
    "--chat-font-size",
    `${state.preferences.font}px`
  );

  const name = state.preferences.name.trim();
  if ($("profile-name")) {
    $("profile-name").textContent = name || "FoxAI Nutzer";
  }
}

function saveSettings() {
  state.preferences = {
    name: $("pref-name")?.value.trim() || "",
    font: Number($("pref-font")?.value) || 16,
    enter: $("pref-enter")?.checked !== false,
    research: Boolean($("pref-research")?.checked),
    instructions: $("pref-instructions")?.value.trim() || ""
  };

  saveStorage(KEYS.preferences, state.preferences);
  applyPreferences();
  closeSettings();
  toast("Einstellungen gespeichert.");
}

function openSettings() {
  $("settings")?.classList.add("open");
  $("settings")?.setAttribute("aria-hidden", "false");
}

function closeSettings() {
  $("settings")?.classList.remove("open");
  $("settings")?.setAttribute("aria-hidden", "true");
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
  bind("chat-form", "submit", sendMessage);
  bind("message", "input", updateSendButton);

  bind("message", "keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      state.preferences.enter
    ) {
      event.preventDefault();
      sendMessage();
    }
  });

  bind("new-chat", "click", newChat);
  bind("stop", "click", stopGeneration);
  bind("chat-search", "input", event => renderHistory(event.target.value));

  bind("open-sidebar", "click", openSidebar);
  bind("close-sidebar", "click", closeSidebar);
  bind("backdrop", "click", closeSidebar);

  bind("open-settings-side", "click", openSettings);
  bind("open-settings-top", "click", openSettings);
  bind("close-settings", "click", closeSettings);
  bind("save-settings", "click", saveSettings);

  bind("dev-unlock", "click", unlockDeveloper);
  bind("dev-lock", "click", lockDeveloper);
  bind("dev-copy-status", "click", showDevDetails);

  bind("research-toggle", "change", event => {
    const indicator = $("mode-indicator");
    if (indicator && !state.devToken) {
      indicator.textContent = event.target.checked ? "Websuche" : "Standard";
    }
  });
}

/* =========================================
   START
========================================= */

function initialize() {
  state.chats = readStorage(KEYS.chats, []);

  if (!Array.isArray(state.chats)) state.chats = [];

  loadSettings();

  if (state.chats.length) {
    state.activeChatId = state.chats[0].id;
  }

  setupEvents();
  getDevToken();
  renderHistory();
  renderMessages();
  updateSendButton();

  console.log("FoxAI 1.0 gestartet.");
}

document.addEventListener("DOMContentLoaded", initialize);
