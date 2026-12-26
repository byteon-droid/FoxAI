"use strict";

/* =========================================
   FOXAI – MAIN SCRIPT v0.4.1
   ========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";
const PREFS_KEY = "foxai_preferences";

const $ = id => document.getElementById(id);

let chats = [];
let activeChatId = null;
let isSending = false;
let activeRequestController = null;
let toastTimer = null;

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

/* HELPERS */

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

/* PREFERENCES */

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

    if ($("account-name")) $("account-name").textContent = name;
    if ($("account-avatar")) {
        $("account-avatar").textContent = name.charAt(0).toUpperCase();
    }
}

/* CHAT STORAGE */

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

/* CHAT MANAGEMENT */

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

/* CHAT HISTORY */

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

        const title = document.createElement("button");
        title.className = "history-title";
        title.textContent = chat.title;
        title.title = chat.title;
        title.addEventListener("click", () => selectChat(chat.id));

        const rename = document.createElement("button");
        rename.className = "history-action";
        rename.textContent = "✎";
        rename.title = "Umbenennen";
        rename.addEventListener("click", () => renameChat(chat.id));

        const remove = document.createElement("button");
        remove.className = "history-action";
        remove.textContent = "×";
        remove.title = "Löschen";
        remove.addEventListener("click", () => deleteChat(chat.id));

        row.append(title, rename, remove);

        if (chat.id === activeChatId) row.classList.add("active");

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

/* MARKDOWN */

function renderMarkdown(text) {
    let html;

    try {
        html = window.marked
            ? window.marked.parse(text || "")
            : escapeHTML(text).replace(/\n/g, "<br>");
    } catch {
        html = escapeHTML(text).replace(/\n/g, "<br>");
    }

    return window.DOMPurify
        ? window.DOMPurify.sanitize(html)
        : escapeHTML(text).replace(/\n/g, "<br>");
}

/* CHAT RENDERING */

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

    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}

/* RESEARCH */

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

/* TOAST */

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

/* LOADING */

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

/* SEND BUTTON */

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

/* SEND MESSAGE */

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
                search: isResearchRequest(userMessage)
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
            if (timedOut) {
                showToast("Zeitüberschreitung: FoxAI hat zu lange gebraucht.");
            } else {
                showToast("Antwort wurde abgebrochen.");
            }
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

/* EXPORT */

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

/* SETTINGS */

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
        { name: "KI-Modell", icon: "✧", description: "Informationen zur KI" },
        { name: "Recherche", icon: "⌕", description: "Internet und Quellen" },
        { name: "Datenschutz", icon: "◇", description: "Speicherung und Privatsphäre" },
        { name: "Chats", icon: "▤", description: "Chatverlauf verwalten" },
        { name: "Konto", icon: "○", description: "Dein lokales Profil" },
        { name: "Über FoxAI", icon: "ⓘ", description: "Informationen zur Anwendung" }
    ];

    function settingRow(title, description, control) {
        return `
            <div class="setting-row">
                <div class="setting-info">
                    <div class="setting-title">${title}</div>
                    <div class="setting-description">${description}</div>
                </div>
                <div class="setting-control">${control}</div>
            </div>
        `;
    }

    function collectDraft() {
        const fields = {
            fontSize: "#pref-font",
            enterMode: "#pref-enter",
            username: "#pref-name",
            instructions: "#pref-instructions"
        };

        Object.entries(fields).forEach(([key, selector]) => {
            const element = dialog.querySelector(selector);
            if (element) draft[key] = element.value;
        });

        const research = dialog.querySelector("#pref-research");
        if (research) draft.research = research.checked;

        const saving = dialog.querySelector("#pref-save-chats");
        if (saving) draft.saveChats = saving.checked;
    }

    function renderContent() {
        if (activeTab === "Allgemein") {
            return `
                <div class="settings-section-title">Darstellung</div>
                ${settingRow("Schriftgröße", "Größe der Chatnachrichten.", `
                    <select id="pref-font">
                        <option value="13">Klein</option>
                        <option value="14">Normal</option>
                        <option value="16">Groß</option>
                        <option value="18">Sehr groß</option>
                    </select>
                `)}
                ${settingRow("Design", "Aktuelles Farbschema.", `
                    <span class="settings-value">Dunkel · Rot</span>
                `)}
                <div class="settings-section-title">Verhalten</div>
                ${settingRow("Enter-Taste", "Nachrichten senden.", `
                    <select id="pref-enter">
                        <option value="enter">Enter zum Senden</option>
                        <option value="ctrl">Strg + Enter zum Senden</option>
                    </select>
                `)}
                ${settingRow("Chatverlauf speichern", "Speicherung im Browser.", `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-save-chats">
                        <span class="settings-slider"></span>
                    </label>
                `)}
            `;
        }

        if (activeTab === "Personalisierung") {
            return `
                <div class="settings-section-title">Persönliche Einstellungen</div>
                ${settingRow("Dein Name", "Name in der Sidebar.", `
                    <input id="pref-name" type="text" maxlength="40">
                `)}
                <div class="setting-block">
                    <label for="pref-instructions">Individuelle Anweisungen</label>
                    <p class="setting-description">Wie soll FoxAI antworten?</p>
                    <textarea id="pref-instructions" rows="6"
                        placeholder="Zum Beispiel: Antworte kurz und verständlich."></textarea>
                </div>
            `;
        }

        if (activeTab === "KI-Modell") {
            return `
                <div class="settings-section-title">Aktuelles KI-System</div>
                <div class="settings-model-card">
                    <div class="settings-model-icon">F</div>
                    <div>
                        <strong>FoxAI</strong>
                        <p>Qwen über Groq</p>
                        <span class="settings-status">Cloudflare Worker</span>
                    </div>
                </div>
                ${settingRow("Modell", "Sprachmodell.", `<span class="settings-value">Qwen</span>`)}
                ${settingRow("Anbieter", "KI-Infrastruktur.", `<span class="settings-value">Groq</span>`)}
                <p class="settings-note">Das Modell wird im Cloudflare Worker eingestellt.</p>
            `;
        }

        if (activeTab === "Recherche") {
            return `
                <div class="settings-section-title">Internetrecherche</div>
                ${settingRow("Recherche aktivieren", "FoxAI darf das Internet durchsuchen.", `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-research">
                        <span class="settings-slider"></span>
                    </label>
                `)}
                ${settingRow("Suchanbieter", "Rechercheanbieter.", `<span class="settings-value">Exa</span>`)}
                <p class="settings-note">Recherche über deinen Cloudflare Worker.</p>
            `;
        }

        if (activeTab === "Datenschutz") {
            return `
                <div class="settings-section-title">Deine Daten</div>
                ${settingRow("Lokale Speicherung", "Chatverläufe im Browser.", `<span class="settings-value">Browser</span>`)}
                ${settingRow("Datenexport", "Chats herunterladen.", `<button class="settings-button" id="export-chats">Exportieren</button>`)}
                <p class="settings-note">Nachrichten werden an deinen Worker und den KI-Anbieter übertragen.</p>
            `;
        }

        if (activeTab === "Chats") {
            return `
                <div class="settings-section-title">Chatverwaltung</div>
                ${settingRow("Chats exportieren", "Chatverlauf als JSON.", `<button class="settings-button" id="export-chats">Exportieren</button>`)}
                ${settingRow("Alle Chats löschen", "Löscht den lokalen Chatverlauf.", `<button class="settings-button danger" id="delete-all-chats">Alle löschen</button>`)}
            `;
        }

        if (activeTab === "Konto") {
            return `
                <div class="settings-section-title">Dein Profil</div>
                ${settingRow("Profilname", "Name in deiner Sidebar.", `<input id="pref-name" type="text" maxlength="40">`)}
                <p class="settings-note">FoxAI verwendet derzeit ein lokales Profil. Ein Online-Konto ist noch nicht eingerichtet.</p>
            `;
        }

        return `
            <div class="settings-about">
                <div class="settings-about-logo">F</div>
                <h2>FoxAI</h2>
                <p>Dein KI-Assistent.</p>
                <span>Entwickelt von Byteon</span>
            </div>
            ${settingRow("Version", "Aktuelle Entwicklungsfassung.", `<span class="settings-value">v0.4.1</span>`)}
            ${settingRow("Website", "FoxAI auf GitHub Pages.", `<a class="settings-link" href="https://byteon-droid.github.io/FoxAI/" target="_blank" rel="noopener noreferrer">Öffnen ↗</a>`)}
            ${settingRow("GitHub", "Quellcode des Projekts.", `<a class="settings-link" href="https://github.com/byteon-droid/FoxAI" target="_blank" rel="noopener noreferrer">Repository ↗</a>`)}
        `;
    }

    function render() {
        dialog.innerHTML = `
            <div class="settings-header">
                <div>
                    <div class="settings-eyebrow">FOXAI</div>
                    <h2>Einstellungen</h2>
                </div>
                <button class="settings-close" id="settings-close">×</button>
            </div>
            <div class="settings-search-wrap">
                <span>⌕</span>
                <input type="search" id="settings-search"
                    placeholder="Einstellungen durchsuchen…"
                    value="${escapeHTML(searchQuery)}">
            </div>
            <div class="settings-layout">
                <nav class="settings-nav">
                    ${categories.map(category => `
                        <button class="settings-nav-item ${activeTab === category.name ? "active" : ""}"
                            data-category="${category.name}">
                            <span class="settings-nav-icon">${category.icon}</span>
                            <span>${category.name}</span>
                        </button>
                    `).join("")}
                </nav>
                <section class="settings-panel">
                    <div class="settings-panel-heading">
                        <h3>${activeTab}</h3>
                        <p>${categories.find(c => c.name === activeTab).description}</p>
                    </div>
                    <div class="settings-content">${renderContent()}</div>
                </section>
            </div>
            <div class="settings-footer">
                <span class="settings-footer-note">FoxAI · by Byteon</span>
                <div>
                    <button class="settings-button" id="settings-cancel">Schließen</button>
                    <button class="settings-button primary" id="settings-save">Speichern</button>
                </div>
            </div>
        `;

        const setValue = (selector, value) => {
            const element = dialog.querySelector(selector);
            if (element) element.value = value;
        };

        setValue("#pref-font", draft.fontSize);
        setValue("#pref-enter", draft.enterMode);
        setValue("#pref-name", draft.username);
        setValue("#pref-instructions", draft.instructions);

        const research = dialog.querySelector("#pref-research");
        if (research) research.checked = draft.research;

        const saving = dialog.querySelector("#pref-save-chats");
        if (saving) saving.checked = draft.saveChats;

        dialog.querySelectorAll("[data-category]").forEach(button => {
            button.addEventListener("click", () => {
                collectDraft();
                activeTab = button.dataset.category;
                render();
            });
        });

        dialog.querySelector("#settings-close").addEventListener("click", () => dialog.close());
        dialog.querySelector("#settings-cancel").addEventListener("click", () => dialog.close());

        dialog.querySelector("#settings-save").addEventListener("click", () => {
            collectDraft();

            const wasSaving = preferences.saveChats;

            preferences = {
                ...preferences,
                ...draft,
                username: (draft.username || "").trim() || "Benutzer"
            };

            if (wasSaving && !preferences.saveChats) {
                localStorage.removeItem(STORAGE_KEY);
            } else if (preferences.saveChats) {
                saveChats();
            }

            savePreferences();
            renderHistory();
            showToast("Einstellungen gespeichert.");
            dialog.close();
        });

        dialog.querySelector("#export-chats")?.addEventListener("click", exportChats);

        dialog.querySelector("#delete-all-chats")?.addEventListener("click", () => {
            if (!confirm("Wirklich alle Chats löschen?")) return;

            chats = [];
            activeChatId = null;
            localStorage.removeItem(STORAGE_KEY);

            createChat();
            showToast("Alle Chats wurden gelöscht.");
            dialog.close();
        });

        dialog.querySelector("#settings-search").addEventListener("input", event => {
            searchQuery = event.target.value.toLowerCase().trim();

            const matching = categories.filter(category =>
                (category.name + " " + category.description)
                    .toLowerCase().includes(searchQuery)
            );

            dialog.querySelectorAll(".settings-nav-item").forEach(button => {
                button.hidden = !!searchQuery &&
                    !matching.some(c => c.name === button.dataset.category);
            });

            if (searchQuery && matching.length && !matching.some(c => c.name === activeTab)) {
                collectDraft();
                activeTab = matching[0].name;
                render();
            }
        });
    }

    render();

    if (!dialog.open) dialog.showModal();
}

/* SIDEBAR */

function closeMobileSidebar() {
    document.body.classList.remove("mobile-sidebar-open");
}

$("open-sidebar")?.addEventListener("click", () => {
    if (window.innerWidth <= 760) {
        document.body.classList.add("mobile-sidebar-open");
    } else {
        $("app")?.classList.toggle("sidebar-collapsed");
    }
});

$("sidebar-toggle")?.addEventListener("click", () => {
    if (window.innerWidth <= 760) {
        closeMobileSidebar();
    } else {
        $("app")?.classList.toggle("sidebar-collapsed");
    }
});

$("mobile-backdrop")?.addEventListener("click", closeMobileSidebar);

/* EVENTS */

$("new-chat")?.addEventListener("click", createChat);
$("settings")?.addEventListener("click", openSettings);
$("top-settings")?.addEventListener("click", openSettings);

$("brand-home")?.addEventListener("click", event => {
    event.preventDefault();
    createChat();
});

$("search-chats")?.addEventListener("click", () => {
    const search = $("chat-search");
    if (!search) return;

    search.hidden = !search.hidden;

    if (!search.hidden) {
        search.focus();
    } else {
        search.value = "";
        renderHistory();
    }
});

$("chat-search")?.addEventListener("input", event => {
    renderHistory(event.target.value);
});

$("plus-button")?.addEventListener("click", () => {
    showToast("Weitere Funktionen kommen später.");
});

$("chat-form")?.addEventListener("submit", event => {
    event.preventDefault();

    if (isSending) {
        activeRequestController?.abort();
        return;
    }

    sendMessage($("message")?.value || "");
});

$("message")?.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;

    if (preferences.enterMode === "enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage($("message").value);
    }

    if (preferences.enterMode === "ctrl" && event.ctrlKey) {
        event.preventDefault();
        sendMessage($("message").value);
    }
});

$("message")?.addEventListener("input", () => {
    const input = $("message");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 760) closeMobileSidebar();
});

/* START */

savePreferences();
loadChats();
"use strict";

/* =========================================
   FOXAI – MAIN SCRIPT v0.4.1
   ========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";
const PREFS_KEY = "foxai_preferences";

const $ = id => document.getElementById(id);

let chats = [];
let activeChatId = null;
let isSending = false;
let activeRequestController = null;
let toastTimer = null;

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

/* HELPERS */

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

/* PREFERENCES */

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

    if ($("account-name")) $("account-name").textContent = name;
    if ($("account-avatar")) {
        $("account-avatar").textContent = name.charAt(0).toUpperCase();
    }
}

/* CHAT STORAGE */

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

/* CHAT MANAGEMENT */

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

/* CHAT HISTORY */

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

        const title = document.createElement("button");
        title.className = "history-title";
        title.textContent = chat.title;
        title.title = chat.title;
        title.addEventListener("click", () => selectChat(chat.id));

        const rename = document.createElement("button");
        rename.className = "history-action";
        rename.textContent = "✎";
        rename.title = "Umbenennen";
        rename.addEventListener("click", () => renameChat(chat.id));

        const remove = document.createElement("button");
        remove.className = "history-action";
        remove.textContent = "×";
        remove.title = "Löschen";
        remove.addEventListener("click", () => deleteChat(chat.id));

        row.append(title, rename, remove);

        if (chat.id === activeChatId) row.classList.add("active");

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

/* MARKDOWN */

function renderMarkdown(text) {
    let html;

    try {
        html = window.marked
            ? window.marked.parse(text || "")
            : escapeHTML(text).replace(/\n/g, "<br>");
    } catch {
        html = escapeHTML(text).replace(/\n/g, "<br>");
    }

    return window.DOMPurify
        ? window.DOMPurify.sanitize(html)
        : escapeHTML(text).replace(/\n/g, "<br>");
}

/* CHAT RENDERING */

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

    if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}

/* RESEARCH */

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

/* TOAST */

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

/* LOADING */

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

/* SEND BUTTON */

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

/* SEND MESSAGE */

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
                search: isResearchRequest(userMessage)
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
            if (timedOut) {
                showToast("Zeitüberschreitung: FoxAI hat zu lange gebraucht.");
            } else {
                showToast("Antwort wurde abgebrochen.");
            }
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

/* EXPORT */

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

/* SETTINGS */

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
        { name: "KI-Modell", icon: "✧", description: "Informationen zur KI" },
        { name: "Recherche", icon: "⌕", description: "Internet und Quellen" },
        { name: "Datenschutz", icon: "◇", description: "Speicherung und Privatsphäre" },
        { name: "Chats", icon: "▤", description: "Chatverlauf verwalten" },
        { name: "Konto", icon: "○", description: "Dein lokales Profil" },
        { name: "Über FoxAI", icon: "ⓘ", description: "Informationen zur Anwendung" }
    ];

    function settingRow(title, description, control) {
        return `
            <div class="setting-row">
                <div class="setting-info">
                    <div class="setting-title">${title}</div>
                    <div class="setting-description">${description}</div>
                </div>
                <div class="setting-control">${control}</div>
            </div>
        `;
    }

    function collectDraft() {
        const fields = {
            fontSize: "#pref-font",
            enterMode: "#pref-enter",
            username: "#pref-name",
            instructions: "#pref-instructions"
        };

        Object.entries(fields).forEach(([key, selector]) => {
            const element = dialog.querySelector(selector);
            if (element) draft[key] = element.value;
        });

        const research = dialog.querySelector("#pref-research");
        if (research) draft.research = research.checked;

        const saving = dialog.querySelector("#pref-save-chats");
        if (saving) draft.saveChats = saving.checked;
    }

    function renderContent() {
        if (activeTab === "Allgemein") {
            return `
                <div class="settings-section-title">Darstellung</div>
                ${settingRow("Schriftgröße", "Größe der Chatnachrichten.", `
                    <select id="pref-font">
                        <option value="13">Klein</option>
                        <option value="14">Normal</option>
                        <option value="16">Groß</option>
                        <option value="18">Sehr groß</option>
                    </select>
                `)}
                ${settingRow("Design", "Aktuelles Farbschema.", `
                    <span class="settings-value">Dunkel · Rot</span>
                `)}
                <div class="settings-section-title">Verhalten</div>
                ${settingRow("Enter-Taste", "Nachrichten senden.", `
                    <select id="pref-enter">
                        <option value="enter">Enter zum Senden</option>
                        <option value="ctrl">Strg + Enter zum Senden</option>
                    </select>
                `)}
                ${settingRow("Chatverlauf speichern", "Speicherung im Browser.", `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-save-chats">
                        <span class="settings-slider"></span>
                    </label>
                `)}
            `;
        }

        if (activeTab === "Personalisierung") {
            return `
                <div class="settings-section-title">Persönliche Einstellungen</div>
                ${settingRow("Dein Name", "Name in der Sidebar.", `
                    <input id="pref-name" type="text" maxlength="40">
                `)}
                <div class="setting-block">
                    <label for="pref-instructions">Individuelle Anweisungen</label>
                    <p class="setting-description">Wie soll FoxAI antworten?</p>
                    <textarea id="pref-instructions" rows="6"
                        placeholder="Zum Beispiel: Antworte kurz und verständlich."></textarea>
                </div>
            `;
        }

        if (activeTab === "KI-Modell") {
            return `
                <div class="settings-section-title">Aktuelles KI-System</div>
                <div class="settings-model-card">
                    <div class="settings-model-icon">F</div>
                    <div>
                        <strong>FoxAI</strong>
                        <p>Qwen über Groq</p>
                        <span class="settings-status">Cloudflare Worker</span>
                    </div>
                </div>
                ${settingRow("Modell", "Sprachmodell.", `<span class="settings-value">Qwen</span>`)}
                ${settingRow("Anbieter", "KI-Infrastruktur.", `<span class="settings-value">Groq</span>`)}
                <p class="settings-note">Das Modell wird im Cloudflare Worker eingestellt.</p>
            `;
        }

        if (activeTab === "Recherche") {
            return `
                <div class="settings-section-title">Internetrecherche</div>
                ${settingRow("Recherche aktivieren", "FoxAI darf das Internet durchsuchen.", `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-research">
                        <span class="settings-slider"></span>
                    </label>
                `)}
                ${settingRow("Suchanbieter", "Rechercheanbieter.", `<span class="settings-value">Exa</span>`)}
                <p class="settings-note">Recherche über deinen Cloudflare Worker.</p>
            `;
        }

        if (activeTab === "Datenschutz") {
            return `
                <div class="settings-section-title">Deine Daten</div>
                ${settingRow("Lokale Speicherung", "Chatverläufe im Browser.", `<span class="settings-value">Browser</span>`)}
                ${settingRow("Datenexport", "Chats herunterladen.", `<button class="settings-button" id="export-chats">Exportieren</button>`)}
                <p class="settings-note">Nachrichten werden an deinen Worker und den KI-Anbieter übertragen.</p>
            `;
        }

        if (activeTab === "Chats") {
            return `
                <div class="settings-section-title">Chatverwaltung</div>
                ${settingRow("Chats exportieren", "Chatverlauf als JSON.", `<button class="settings-button" id="export-chats">Exportieren</button>`)}
                ${settingRow("Alle Chats löschen", "Löscht den lokalen Chatverlauf.", `<button class="settings-button danger" id="delete-all-chats">Alle löschen</button>`)}
            `;
        }

        if (activeTab === "Konto") {
            return `
                <div class="settings-section-title">Dein Profil</div>
                ${settingRow("Profilname", "Name in deiner Sidebar.", `<input id="pref-name" type="text" maxlength="40">`)}
                <p class="settings-note">FoxAI verwendet derzeit ein lokales Profil. Ein Online-Konto ist noch nicht eingerichtet.</p>
            `;
        }

        return `
            <div class="settings-about">
                <div class="settings-about-logo">F</div>
                <h2>FoxAI</h2>
                <p>Dein KI-Assistent.</p>
                <span>Entwickelt von Byteon</span>
            </div>
            ${settingRow("Version", "Aktuelle Entwicklungsfassung.", `<span class="settings-value">v0.4.1</span>`)}
            ${settingRow("Website", "FoxAI auf GitHub Pages.", `<a class="settings-link" href="https://byteon-droid.github.io/FoxAI/" target="_blank" rel="noopener noreferrer">Öffnen ↗</a>`)}
            ${settingRow("GitHub", "Quellcode des Projekts.", `<a class="settings-link" href="https://github.com/byteon-droid/FoxAI" target="_blank" rel="noopener noreferrer">Repository ↗</a>`)}
        `;
    }

    function render() {
        dialog.innerHTML = `
            <div class="settings-header">
                <div>
                    <div class="settings-eyebrow">FOXAI</div>
                    <h2>Einstellungen</h2>
                </div>
                <button class="settings-close" id="settings-close">×</button>
            </div>
            <div class="settings-search-wrap">
                <span>⌕</span>
                <input type="search" id="settings-search"
                    placeholder="Einstellungen durchsuchen…"
                    value="${escapeHTML(searchQuery)}">
            </div>
            <div class="settings-layout">
                <nav class="settings-nav">
                    ${categories.map(category => `
                        <button class="settings-nav-item ${activeTab === category.name ? "active" : ""}"
                            data-category="${category.name}">
                            <span class="settings-nav-icon">${category.icon}</span>
                            <span>${category.name}</span>
                        </button>
                    `).join("")}
                </nav>
                <section class="settings-panel">
                    <div class="settings-panel-heading">
                        <h3>${activeTab}</h3>
                        <p>${categories.find(c => c.name === activeTab).description}</p>
                    </div>
                    <div class="settings-content">${renderContent()}</div>
                </section>
            </div>
            <div class="settings-footer">
                <span class="settings-footer-note">FoxAI · by Byteon</span>
                <div>
                    <button class="settings-button" id="settings-cancel">Schließen</button>
                    <button class="settings-button primary" id="settings-save">Speichern</button>
                </div>
            </div>
        `;

        const setValue = (selector, value) => {
            const element = dialog.querySelector(selector);
            if (element) element.value = value;
        };

        setValue("#pref-font", draft.fontSize);
        setValue("#pref-enter", draft.enterMode);
        setValue("#pref-name", draft.username);
        setValue("#pref-instructions", draft.instructions);

        const research = dialog.querySelector("#pref-research");
        if (research) research.checked = draft.research;

        const saving = dialog.querySelector("#pref-save-chats");
        if (saving) saving.checked = draft.saveChats;

        dialog.querySelectorAll("[data-category]").forEach(button => {
            button.addEventListener("click", () => {
                collectDraft();
                activeTab = button.dataset.category;
                render();
            });
        });

        dialog.querySelector("#settings-close").addEventListener("click", () => dialog.close());
        dialog.querySelector("#settings-cancel").addEventListener("click", () => dialog.close());

        dialog.querySelector("#settings-save").addEventListener("click", () => {
            collectDraft();

            const wasSaving = preferences.saveChats;

            preferences = {
                ...preferences,
                ...draft,
                username: (draft.username || "").trim() || "Benutzer"
            };

            if (wasSaving && !preferences.saveChats) {
                localStorage.removeItem(STORAGE_KEY);
            } else if (preferences.saveChats) {
                saveChats();
            }

            savePreferences();
            renderHistory();
            showToast("Einstellungen gespeichert.");
            dialog.close();
        });

        dialog.querySelector("#export-chats")?.addEventListener("click", exportChats);

        dialog.querySelector("#delete-all-chats")?.addEventListener("click", () => {
            if (!confirm("Wirklich alle Chats löschen?")) return;

            chats = [];
            activeChatId = null;
            localStorage.removeItem(STORAGE_KEY);

            createChat();
            showToast("Alle Chats wurden gelöscht.");
            dialog.close();
        });

        dialog.querySelector("#settings-search").addEventListener("input", event => {
            searchQuery = event.target.value.toLowerCase().trim();

            const matching = categories.filter(category =>
                (category.name + " " + category.description)
                    .toLowerCase().includes(searchQuery)
            );

            dialog.querySelectorAll(".settings-nav-item").forEach(button => {
                button.hidden = !!searchQuery &&
                    !matching.some(c => c.name === button.dataset.category);
            });

            if (searchQuery && matching.length && !matching.some(c => c.name === activeTab)) {
                collectDraft();
                activeTab = matching[0].name;
                render();
            }
        });
    }

    render();

    if (!dialog.open) dialog.showModal();
}

/* SIDEBAR */

function closeMobileSidebar() {
    document.body.classList.remove("mobile-sidebar-open");
}

$("open-sidebar")?.addEventListener("click", () => {
    if (window.innerWidth <= 760) {
        document.body.classList.add("mobile-sidebar-open");
    } else {
        $("app")?.classList.toggle("sidebar-collapsed");
    }
});

$("sidebar-toggle")?.addEventListener("click", () => {
    if (window.innerWidth <= 760) {
        closeMobileSidebar();
    } else {
        $("app")?.classList.toggle("sidebar-collapsed");
    }
});

$("mobile-backdrop")?.addEventListener("click", closeMobileSidebar);

/* EVENTS */

$("new-chat")?.addEventListener("click", createChat);
$("settings")?.addEventListener("click", openSettings);
$("top-settings")?.addEventListener("click", openSettings);

$("brand-home")?.addEventListener("click", event => {
    event.preventDefault();
    createChat();
});

$("search-chats")?.addEventListener("click", () => {
    const search = $("chat-search");
    if (!search) return;

    search.hidden = !search.hidden;

    if (!search.hidden) {
        search.focus();
    } else {
        search.value = "";
        renderHistory();
    }
});

$("chat-search")?.addEventListener("input", event => {
    renderHistory(event.target.value);
});

$("plus-button")?.addEventListener("click", () => {
    showToast("Weitere Funktionen kommen später.");
});

$("chat-form")?.addEventListener("submit", event => {
    event.preventDefault();

    if (isSending) {
        activeRequestController?.abort();
        return;
    }

    sendMessage($("message")?.value || "");
});

$("message")?.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;

    if (preferences.enterMode === "enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage($("message").value);
    }

    if (preferences.enterMode === "ctrl" && event.ctrlKey) {
        event.preventDefault();
        sendMessage($("message").value);
    }
});

$("message")?.addEventListener("input", () => {
    const input = $("message");
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 760) closeMobileSidebar();
});

/* START */

savePreferences();
loadChats();
