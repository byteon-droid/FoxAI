
"use strict";

/* =========================================
   FOXAI 1.2 – FRONTEND
   BYTEON
========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";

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
   STORAGE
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
    console.error("Speicherfehler:", error);
    toast("Speichern fehlgeschlagen.");
  }
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function toast(message) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    element.classList.remove("show");
  }, 3200);
}

/* =========================================
   API
========================================= */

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
   MARKDOWN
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

function renderInline(text) {
  const protectedParts = [];

  function protect(html) {
    const token = `FOXSAFE${protectedParts.length}TOKEN`;
    protectedParts.push(html);
    return token;
  }

  let value = String(text);

  value = value.replace(/`([^`\n]+)`/g, (_, code) => {
    return protect(`<code>${escapeHTML(code)}</code>`);
  });

  value = value.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, rawUrl) => {
      try {
        const url = new URL(rawUrl);

        if (!["https:", "http:"].includes(url.protocol)) {
          return label;
        }

        return protect(
          `<a href="${escapeHTML(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(label)}</a>`
        );
      } catch {
        return label;
      }
    }
  );

  value = escapeHTML(value);

  value = value.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  value = value.replace(/__(.+?)__/g, "<strong>$1</strong>");
  value = value.replace(/~~(.+?)~~/g, "<del>$1</del>");
  value = value.replace(/(^|[^\*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  value = value.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, "$1<em>$2</em>");

  protectedParts.forEach((html, index) => {
    value = value.replace(`FOXSAFE${index}TOKEN`, html);
  });

  return value;
}

function renderMarkdown(markdown) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [];
  let index = 0;

  function flush() {
    if (!paragraph.length) return;

    output.push(`<p>${renderInline(paragraph.join(" ").trim())}</p>`);
    paragraph = [];
  }

  function tableCells(line) {
    return line.trim().replace(/^\|/, "").replace(/\|$/, "")
      .split("|").map(cell => cell.trim());
  }

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      index++;
      continue;
    }

    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      flush();

      const marker = trimmed.startsWith("```") ? "```" : "~~~";
      const language = trimmed.slice(marker.length).trim();
      const codeLines = [];

      index++;

      while (index < lines.length && !lines[index].trim().startsWith(marker)) {
        codeLines.push(lines[index]);
        index++;
      }

      if (index < lines.length) index++;

      const lang = /^[a-zA-Z0-9_-]+$/.test(language)
        ? ` class="language-${language}"`
        : "";

      output.push(`<pre><code${lang}>${escapeHTML(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);

    if (heading) {
      flush();
      const level = heading[1].length;
      output.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      index++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      output.push("<hr>");
      index++;
      continue;
    }

    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[index + 1]) &&
      lines[index + 1].includes("-")
    ) {
      flush();

      const headers = tableCells(line);
      index += 2;
      const rows = [];

      while (index < lines.length && lines[index].trim().includes("|")) {
        const cells = tableCells(lines[index]);
        rows.push(
          `<tr>${headers.map((_, i) => `<td>${renderInline(cells[i] || "")}</td>`).join("")}</tr>`
        );
        index++;
      }

      output.push(
        `<div class="markdown-table-wrap"><table><thead><tr>${headers.map(cell => `<th>${renderInline(cell)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`
      );
      continue;
    }

    if (trimmed.startsWith(">")) {
      flush();
      const quote = [];

      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quote.push(lines[index].trim().replace(/^>\s?/, ""));
        index++;
      }

      output.push(`<blockquote>${renderMarkdown(quote.join("\n"))}</blockquote>`);
      continue;
    }

    const unordered = trimmed.match(/^[-*+]\s+(.+)$/);
    const ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);

    if (unordered || ordered) {
      flush();

      const isOrdered = Boolean(ordered);
      const items = [];

      while (index < lines.length) {
        const match = lines[index].trim().match(
          isOrdered ? /^\d+[.)]\s+(.+)$/ : /^[-*+]\s+(.+)$/
        );

        if (!match) break;

        items.push(`<li>${renderInline(match[1])}</li>`);
        index++;
      }

      const tag = isOrdered ? "ol" : "ul";
      output.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

    paragraph.push(line);
    index++;
  }

  flush();
  return output.join("\n");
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
  if (state.controller) stopGeneration();

  state.activeChatId = id;
  renderHistory();
  renderMessages();
  closeSidebar();
}

function removeChat(id) {
  if (state.activeChatId === id && state.controller) {
    stopGeneration();
  }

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

  stopGeneration();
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
      select.type = "button";
      select.className = "history-select";
      select.textContent = chat.title;
      select.addEventListener("click", () => selectChat(chat.id));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "history-delete";
      remove.textContent = "×";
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

  const box = document.createElement("div");
  box.className = "message-sources";

  const heading = document.createElement("strong");
  heading.textContent = "Quellen";
  box.appendChild(heading);

  sources.forEach(source => {
    try {
      const url = new URL(source.url);
      if (!["https:", "http:"].includes(url.protocol)) return;

      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = source.title || url.hostname;
      box.appendChild(link);
    } catch {
      // Ungültige URL ignorieren.
    }
  });

  if (box.children.length > 1) container.appendChild(box);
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
   SEND MESSAGE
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
      content: "[Persönliche Antwortpräferenzen: " +
        instructions.slice(0, 3000) + "]"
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
  autoResizeInput();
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

  const controller = new AbortController();
  state.controller = controller;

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
    }, controller.signal);

    if (typeof result.reply !== "string") {
      throw new Error("Keine gültige Antwort vom Server erhalten.");
    }

    placeholder.content = result.reply;
    placeholder.sources = Array.isArray(result.sources) ? result.sources : [];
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
    if (state.controller === controller) {
      state.controller = null;
    }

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
   INPUT RESIZE
========================================= */

function autoResizeInput() {
  const input = $("message");
  if (!input) return;

  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 200) + "px";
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
    indicator.textContent = enabled
      ? "Developer"
      : ($("research-toggle")?.checked ? "Websuche" : "Standard");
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
    codeInput.value = "";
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

  if (!getDevToken()) {
    details.textContent = "Keine aktive Freischaltung.";
    return;
  }

  const expiry = Number(sessionStorage.getItem(KEYS.devExpiry));
  details.textContent = "Sitzung aktiv bis " +
    new Date(expiry).toLocaleTimeString("de-AT");
}

/* =========================================
   SETTINGS
========================================= */

function loadSettings() {
  const saved = readStorage(KEYS.preferences, {});

  state.preferences = {
    ...state.preferences,
    ...saved
  };

  state.preferences.font = [14, 16, 18, 20].includes(Number(state.preferences.font))
    ? Number(state.preferences.font)
    : 16;

  if ($("pref-name")) $("pref-name").value = state.preferences.name || "";
  if ($("pref-font")) $("pref-font").value = String(state.preferences.font);
  if ($("pref-enter")) $("pref-enter").checked = state.preferences.enter !== false;
  if ($("pref-research")) $("pref-research").checked = Boolean(state.preferences.research);
  if ($("pref-instructions")) $("pref-instructions").value = state.preferences.instructions || "";
  if ($("research-toggle")) $("research-toggle").checked = Boolean(state.preferences.research);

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

  updateDevStatus();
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

  if ($("research-toggle")) {
    $("research-toggle").checked = state.preferences.research;
  }

  applyPreferences();
  closeSettings();
  toast("Einstellungen gespeichert.");
}

function openSettings() {
  const panel = $("settings");
  if (!panel) return;

  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  $("close-settings")?.focus();
}

function closeSettings() {
  const panel = $("settings");
  if (!panel) return;

  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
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
  const element = $(id);

  if (!element) {
    console.warn(`FoxAI: Element #${id} fehlt.`);
    return;
  }

  element.addEventListener(event, callback);
}

function setupEvents() {
  bind("chat-form", "submit", sendMessage);

  bind("message", "input", () => {
    autoResizeInput();
    updateSendButton();
  });

  bind("message", "keydown", event => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      state.preferences.enter
    ) {
      event.preventDefault();
      sendMessage(event);
    }
  });

  bind("new-chat", "click", newChat);
  bind("clear-chats", "click", clearChats);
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

  bind("pref-research", "change", event => {
    if ($("research-toggle")) {
      $("research-toggle").checked = event.target.checked;
    }
  });

  bind("settings", "click", event => {
    if (event.target === $("settings")) closeSettings();
  });

  bind("message", "paste", () => {
    setTimeout(autoResizeInput, 0);
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeSettings();
      closeSidebar();
    }
  });
}

/* =========================================
   INITIALIZE
========================================= */

function initialize() {
  state.chats = readStorage(KEYS.chats, []);

  if (!Array.isArray(state.chats)) {
    state.chats = [];
  }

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

  console.log("FoxAI 1.2 gestartet.");
}

document.addEventListener("DOMContentLoaded", initialize);
