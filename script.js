```javascript
"use strict";

/* =========================================
   FOXAI – MAIN SCRIPT v0.7
   RED & BLACK DESIGN
   BY BYTEON
========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";

const STORAGE_KEY = "foxai_chats";
const PREFS_KEY = "foxai_preferences";
const ADULT_TOKEN_KEY = "foxai_adult_token";
const ADULT_EXPIRY_KEY = "foxai_adult_expires";

const $ = id => document.getElementById(id);

let chats = [];
let activeChatId = null;
let isSending = false;
let activeRequestController = null;
let toastTimer = null;

let adultToken = localStorage.getItem(ADULT_TOKEN_KEY) || "";
let adultTokenExpiresAt = Number(localStorage.getItem(ADULT_EXPIRY_KEY) || 0);

const defaults = {
    fontSize: "14",
    enterMode: "enter",
    research: true,
    username: "Benutzer",
    instructions: "",
    saveChats: true
};

let preferences = { ...defaults };

try {
    preferences = {
        ...defaults,
        ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}")
    };
} catch {
    preferences = { ...defaults };
}

/* =========================================
   ADULT MODE
========================================= */

function getValidAdultToken() {
    if (
        !adultToken ||
        !adultTokenExpiresAt ||
        Date.now() >= adultTokenExpiresAt
    ) {
        clearAdultToken();
        return "";
    }

    return adultToken;
}

function clearAdultToken() {
    adultToken = "";
    adultTokenExpiresAt = 0;

    localStorage.removeItem(ADULT_TOKEN_KEY);
    localStorage.removeItem(ADULT_EXPIRY_KEY);
}

async function requestAdultUnlock(payload) {
    const response = await fetch(`${WORKER_URL}/adult/unlock`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success || !data.token) {
        throw new Error(data.error || "Freischaltung fehlgeschlagen.");
    }

    let expiry = Number(data.expiresAt || 0);

    if (expiry > 0 && expiry < 1000000000000) {
        expiry *= 1000;
    }

    if (!expiry || expiry <= Date.now()) {
        throw new Error("Der Server hat kein gültiges Ablaufdatum geliefert.");
    }

    adultToken = data.token;
    adultTokenExpiresAt = expiry;

    localStorage.setItem(ADULT_TOKEN_KEY, adultToken);
    localStorage.setItem(ADULT_EXPIRY_KEY, String(expiry));
}

function disableAdultMode() {
    clearAdultToken();
    showToast("18+-Modus wurde deaktiviert.");
}

/* =========================================
   HELPERS
========================================= */

function createId() {
    return crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatDate(timestamp) {
    const date = new Date(timestamp || Date.now());
    const today = new Date();
    const yesterday = new Date();

    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return "Heute";
    if (date.toDateString() === yesterday.toDateString()) return "Gestern";

    return date.toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}

function getChatDate(chat) {
    return chat.updated || chat.created || Date.now();
}

/* =========================================
   PREFERENCES
========================================= */

function savePreferences() {
    try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    } catch (error) {
        console.error(error);
        showToast("Einstellungen konnten nicht gespeichert werden.");
    }

    document.documentElement.style.setProperty(
        "--chat-font-size",
        (preferences.fontSize || "14") + "px"
    );

    const name = preferences.username || "Benutzer";

    if ($("account-name")) {
        $("account-name").textContent = name;
    }

    if ($("account-avatar")) {
        $("account-avatar").textContent = name.charAt(0).toUpperCase();
    }
}

/* =========================================
   CHAT STORAGE
========================================= */

function saveChats() {
    if (!preferences.saveChats) return;

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch (error) {
        console.error(error);
        showToast("Chat-Speicherung fehlgeschlagen.");
    }
}

function loadChats() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

        chats = Array.isArray(stored)
            ? stored.filter(chat =>
                chat &&
                typeof chat.id === "string" &&
                Array.isArray(chat.messages)
            )
            : [];
    } catch {
        chats = [];
    }

    chats.forEach(chat => {
        chat.title = chat.title || "Neuer Chat";
        chat.created = chat.created || Date.now();
        chat.updated = chat.updated || chat.created;

        chat.messages = chat.messages.filter(message =>
            message &&
            ["user", "assistant"].includes(message.role) &&
            typeof message.content === "string"
        );
    });

    chats.sort((a, b) => getChatDate(b) - getChatDate(a));

    if (!chats.length) {
        createChat();
        return;
    }

    activeChatId = chats[0].id;

    renderHistory();
    renderChat();
}

function activeChat() {
    return chats.find(chat => chat.id === activeChatId);
}

/* =========================================
   CHAT MANAGEMENT
========================================= */

function createChat() {
    if (isSending) {
        showToast("Bitte warte, bis FoxAI fertig ist.");
        return;
    }

    const chat = {
        id: createId(),
        title: "Neuer Chat",
        messages: [],
        created: Date.now(),
        updated: Date.now()
    };

    chats.unshift(chat);
    activeChatId = chat.id;

    saveChats();
    renderHistory();
    renderChat();

    $("message")?.focus();
    closeMobileSidebar();
}

function selectChat(id) {
    if (isSending) {
        showToast("Bitte warte, bis FoxAI fertig ist.");
        return;
    }

    if (!chats.some(chat => chat.id === id)) return;

    activeChatId = id;

    renderHistory();
    renderChat();
    closeMobileSidebar();
}

function renameChat(id) {
    const chat = chats.find(c => c.id === id);
    if (!chat) return;

    const name = prompt("Neuer Chatname:", chat.title);
    if (name === null) return;

    const cleaned = name.trim();

    if (!cleaned) {
        showToast("Der Chatname darf nicht leer sein.");
        return;
    }

    chat.title = cleaned.slice(0, 80);
    chat.updated = Date.now();

    saveChats();
    renderHistory();
    showToast("Chat umbenannt.");
}

function deleteChat(id) {
    if (isSending) {
        showToast("Bitte warte, bis FoxAI fertig ist.");
        return;
    }

    const chat = chats.find(c => c.id === id);
    if (!chat) return;

    if (!confirm(`Chat „${chat.title}“ löschen?`)) return;

    chats = chats.filter(c => c.id !== id);

    if (activeChatId === id) {
        activeChatId = chats[0]?.id || null;
    }

    if (!activeChatId) {
        saveChats();
        createChat();
        return;
    }

    saveChats();
    renderHistory();
    renderChat();
    showToast("Chat gelöscht.");
}

/* =========================================
   CHAT HISTORY
========================================= */

function renderHistory(filter = "") {
    const history = $("chat-history");
    if (!history) return;

    history.innerHTML = "";

    const query = filter.toLowerCase().trim();

    const sortedChats = [...chats].sort(
        (a, b) => getChatDate(b) - getChatDate(a)
    );

    let lastGroup = "";

    sortedChats.forEach(chat => {
        const matches =
            chat.title.toLowerCase().includes(query) ||
            chat.messages.some(message =>
                message.content.toLowerCase().includes(query)
            );

        if (!matches) return;

        const group = formatDate(getChatDate(chat));

        if (group !== lastGroup) {
            const heading = document.createElement("div");
            heading.className = "history-date";
            heading.textContent = group;
            history.appendChild(heading);
            lastGroup = group;
        }

        const row = document.createElement("div");
        row.className = "history-row";

        if (chat.id === activeChatId) {
            row.classList.add("active");
        }

        const title = document.createElement("button");
        title.className = "history-title";
        title.textContent = chat.title;
        title.title = chat.title;
        title.addEventListener("click", () => selectChat(chat.id));

        const rename = document.createElement("button");
        rename.className = "history-action";
        rename.textContent = "✎";
        rename.title = "Umbenennen";
        rename.setAttribute("aria-label", "Chat umbenennen");
        rename.addEventListener("click", () => renameChat(chat.id));

        const remove = document.createElement("button");
        remove.className = "history-action";
        remove.textContent = "×";
        remove.title = "Löschen";
        remove.setAttribute("aria-label", "Chat löschen");
        remove.addEventListener("click", () => deleteChat(chat.id));

        row.append(title, rename, remove);
        history.appendChild(row);
    });

    if (!history.children.length) {
        const empty = document.createElement("div");
        empty.className = "history-empty";
        empty.textContent = query
            ? "Keine passenden Chats gefunden."
            : "Noch keine Chats vorhanden.";

        history.appendChild(empty);
    }
}

/* =========================================
   MARKDOWN
========================================= */

function renderMarkdown(text) {
    let html;

    try {
        html = window.marked
            ? window.marked.parse(text || "")
            : escapeHTML(text).replace(/\n/g, "<br>");
    } catch {
        html = escapeHTML(text).replace(/\n/g, "<br>");
    }

    if (window.DOMPurify) {
        return window.DOMPurify.sanitize(html);
    }

    return escapeHTML(text).replace(/\n/g, "<br>");
}

/* =========================================
   CHAT RENDERING
========================================= */

function renderChat() {
    const messagesBox = $("messages");
    const welcome = $("welcome");
    const chatBox = $("chat");

    if (!messagesBox) return;

    messagesBox.innerHTML = "";

    const chat = activeChat();

    if (!chat) {
        if (welcome) welcome.hidden = false;
        return;
    }

    if (welcome) {
        welcome.hidden = chat.messages.length > 0;
    }

    chat.messages.forEach(message => {
        const wrapper = document.createElement("div");
        wrapper.className = "message " + message.role;

        const content = document.createElement("div");
        content.className = "message-content";
        content.innerHTML = renderMarkdown(message.content);

        wrapper.appendChild(content);

        if (
            message.role === "assistant" &&
            Array.isArray(message.sources) &&
            message.sources.length
        ) {
            const sources = document.createElement("div");
            sources.className = "sources";

            const heading = document.createElement("div");
            heading.className = "sources-title";
            heading.textContent = "Quellen";
            sources.appendChild(heading);

            message.sources.forEach(source => {
                try {
                    const url = new URL(source.url);

                    if (!["http:", "https:"].includes(url.protocol)) return;

                    const link = document.createElement("a");
                    link.className = "source-link";
                    link.href = url.href;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    link.textContent = source.title || url.hostname;

                    sources.appendChild(link);
                } catch {
                    // Ungültige Quelle ignorieren.
                }
            });

            if (sources.children.length > 1) {
                wrapper.appendChild(sources);
            }
        }

        messagesBox.appendChild(wrapper);
    });

    if (chatBox) {
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}

/* =========================================
   RESEARCH
========================================= */

function isResearchRequest(text) {
    if (!preferences.research) return false;

    const terms = [
        "recherchiere",
        "recherche",
        "recherchieren",
        "internet",
        "websuche",
        "aktuell",
        "aktuelle",
        "aktuelles",
        "heute",
        "neueste",
        "nachrichten",
        "news",
        "quelle",
        "quellen",
        "online",
        "was ist passiert",
        "stimmt das",
        "überprüfe",
        "prüfe",
        "vergleiche",
        "suche im internet",
        "suche online",
        "stand heute"
    ];

    const lower = text.toLowerCase();

    return terms.some(term => lower.includes(term));
}

/* =========================================
   TOAST
========================================= */

function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

/* =========================================
   LOADING
========================================= */

function showLoading() {
    const messages = $("messages");
    if (!messages) return;

    removeLoading();

    const loading = document.createElement("div");
    loading.className = "message assistant loading-message";
    loading.id = "loading-message";

    const label = document.createElement("span");
    label.textContent = "FoxAI denkt nach";

    const dots = document.createElement("span");
    dots.className = "loading-dots";

    for (let i = 0; i < 3; i++) {
        dots.appendChild(document.createElement("span"));
    }

    loading.append(label, dots);
    messages.appendChild(loading);

    const chat = $("chat");
    if (chat) chat.scrollTop = chat.scrollHeight;
}

function removeLoading() {
    $("loading-message")?.remove();
}

/* =========================================
   SEND BUTTON
========================================= */

function setSendButtonSending(sending) {
    const button = $("send");
    if (!button) return;

    button.disabled = false;
    button.textContent = sending ? "×" : "↑";
    button.title = sending ? "Antwort abbrechen" : "Nachricht senden";

    button.setAttribute(
        "aria-label",
        sending ? "Antwort abbrechen" : "Nachricht senden"
    );

    button.classList.toggle("stop-button", sending);
}

/* =========================================
   SEND MESSAGE
========================================= */

async function sendMessage(text) {
    if (isSending) {
        activeRequestController?.abort();
        return;
    }

    if (!text || !text.trim()) return;

    const chat = activeChat();
    if (!chat) return;

    const userMessage = text.trim();

    chat.messages.push({
        role: "user",
        content: userMessage
    });

    if (chat.title === "Neuer Chat") {
        chat.title = userMessage.length > 42
            ? userMessage.slice(0, 42).trim() + "…"
            : userMessage;
    }

    chat.updated = Date.now();

    const input = $("message");

    if (input) {
        input.value = "";
        input.style.height = "auto";
    }

    saveChats();
    renderHistory();
    renderChat();

    isSending = true;
    activeRequestController = new AbortController();

    const controller = activeRequestController;
    let timedOut = false;

    setSendButtonSending(true);
    showLoading();

    const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, 60000);

    try {
        const requestMessages = chat.messages.slice(-40);

        if (preferences.instructions.trim()) {
            requestMessages.unshift({
                role: "system",
                content:
                    "Zusätzliche Nutzeranweisungen:\n" +
                    preferences.instructions
            });
        }

        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            signal: controller.signal,
            body: JSON.stringify({
                messages: requestMessages,
                search: isResearchRequest(userMessage),
                adultToken: getValidAdultToken() || null
            })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(
                data.error || `Serverfehler ${response.status}`
            );
        }

        if (!data.reply || typeof data.reply !== "string") {
            throw new Error("FoxAI hat keine gültige Antwort erhalten.");
        }

        chat.messages.push({
            role: "assistant",
            content: data.reply,
            searched: data.searched === true,
            sources: Array.isArray(data.sources) ? data.sources : []
        });

        if (data.searchError) {
            showToast("Recherche: " + data.searchError);
        }

    } catch (error) {
        console.error("FoxAI Anfrage:", error);

        if (error.name === "AbortError") {
            showToast(
                timedOut
                    ? "Zeitüberschreitung: FoxAI hat zu lange gebraucht."
                    : "Antwort wurde abgebrochen."
            );
        } else {
            chat.messages.push({
                role: "assistant",
                content:
                    "Die Verbindung zu FoxAI ist fehlgeschlagen.\n\n" +
                    "**Fehler:** " + error.message
            });
        }

    } finally {
        clearTimeout(timeout);

        removeLoading();

        isSending = false;
        activeRequestController = null;

        setSendButtonSending(false);

        chat.updated = Date.now();

        saveChats();
        renderHistory();

        if (activeChatId === chat.id) renderChat();

        $("message")?.focus();
    }
}

/* =========================================
   EXPORT
========================================= */

function exportChats() {
    const blob = new Blob(
        [JSON.stringify(chats, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "FoxAI-Chats.json";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast("Chat-Export erstellt.");
}

/* =========================================
   SETTINGS
========================================= */

function openSettings() {
    let dialog = document.querySelector(".settings-dialog");

    if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.className = "settings-dialog";
        document.body.appendChild(dialog);
    }

    let activeTab = "Allgemein";
    let searchQuery = "";
    const draft = { ...preferences };

    const categories = [
        { name: "Allgemein", icon: "⚙", description: "Oberfläche und Verhalten" },
        { name: "Personalisierung", icon: "◉", description: "Passe FoxAI an dich an" },
        { name: "KI-Modell", icon: "✧
