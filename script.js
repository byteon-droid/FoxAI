
"use strict";

/* =========================================
   FOXAI – MAIN SCRIPT
   ========================================= */

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";
const PREFS_KEY = "foxai_preferences";

const $ = id => document.getElementById(id);

let chats = [];
let activeChatId = null;
let isSending = false;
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

/* =========================================
   PREFERENCES
   ========================================= */

function savePreferences() {
    localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));

    document.documentElement.style.setProperty(
        "--chat-font-size",
        preferences.fontSize + "px"
    );

    const name = preferences.username || "Benutzer";

    if ($("account-name")) {
        $("account-name").textContent = name;
    }

    if ($("account-avatar")) {
        $("account-avatar").textContent =
            name.charAt(0).toUpperCase();
    }
}

/* =========================================
   CHAT STORAGE
   ========================================= */

function saveChats() {
    if (!preferences.saveChats) return;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function loadChats() {
    try {
        chats = JSON.parse(
            localStorage.getItem(STORAGE_KEY) || "[]"
        );

        if (!Array.isArray(chats)) chats = [];
    } catch {
        chats = [];
    }

    if (chats.length === 0) {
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
    const chat = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : String(Date.now()),
        title: "Neuer Chat",
        messages: [],
        created: Date.now()
    };

    chats.unshift(chat);
    activeChatId = chat.id;

    saveChats();
    renderHistory();
    renderChat();

    $("message")?.focus();
}

function selectChat(id) {
    activeChatId = id;

    renderHistory();
    renderChat();
}

function renameChat(id) {
    const chat = chats.find(c => c.id === id);
    if (!chat) return;

    const name = prompt("Neuer Chatname:", chat.title);

    if (name === null) return;

    chat.title = name.trim() || "Neuer Chat";

    saveChats();
    renderHistory();
}

function deleteChat(id) {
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
}

/* =========================================
   CHAT HISTORY
   ========================================= */

function renderHistory(filter = "") {
    const history = $("chat-history");
    if (!history) return;

    history.innerHTML = "";

    const query = filter.toLowerCase();

    chats.forEach(chat => {
        const matches =
            chat.title.toLowerCase().includes(query) ||
            chat.messages.some(message =>
                String(message.content).toLowerCase().includes(query)
            );

        if (!matches) return;

        const row = document.createElement("div");

        row.className =
            "history-row" +
            (chat.id === activeChatId ? " active" : "");

        const title = document.createElement("button");

        title.className = "history-title";
        title.textContent = chat.title;
        title.title = chat.title;

        title.addEventListener("click", () => {
            selectChat(chat.id);
        });

        const rename = document.createElement("button");

        rename.className = "history-action";
        rename.textContent = "✎";
        rename.title = "Chat umbenennen";

        rename.addEventListener("click", () => {
            renameChat(chat.id);
        });

        const remove = document.createElement("button");

        remove.className = "history-action";
        remove.textContent = "×";
        remove.title = "Chat löschen";

        remove.addEventListener("click", () => {
            deleteChat(chat.id);
        });

        row.append(title, rename, remove);
        history.appendChild(row);
    });
}

/* =========================================
   MARKDOWN
   ========================================= */

function renderMarkdown(text) {
    const html = window.marked
        ? marked.parse(text || "")
        : String(text || "").replace(/\n/g, "<br>");

    return window.DOMPurify
        ? DOMPurify.sanitize(html)
        : html;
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

        wrapper.className =
            "message " +
            (message.role === "user" ? "user" : "assistant");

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
                if (!source.url) return;

                const link = document.createElement("a");

                link.className = "source-link";
                link.href = source.url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = source.title || source.url;

                sources.appendChild(link);
            });

            wrapper.appendChild(sources);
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
        "internet",
        "websuche",
        "aktuell",
        "aktuelle",
        "heute",
        "neueste",
        "nachrichten",
        "news",
        "quelle",
        "quellen",
        "online",
        "was ist passiert",
        "2026",
        "2025"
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
    toast.classList.add("visible");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        toast.classList.remove("visible");
    }, 2500);
}

/* =========================================
   SEND MESSAGE
   ========================================= */

async function sendMessage(text) {
    if (!text.trim() || isSending) return;

    let chat = activeChat();

    if (!chat) {
        createChat();
        chat = activeChat();
    }

    const userMessage = text.trim();

    chat.messages.push({
        role: "user",
        content: userMessage
    });

    if (chat.title === "Neuer Chat") {
        chat.title = userMessage.slice(0, 40);
    }

    const input = $("message");

    input.value = "";
    input.style.height = "auto";

    saveChats();
    renderHistory();
    renderChat();

    isSending = true;

    const sendButton = $("send");

    if (sendButton) {
        sendButton.disabled = true;
        sendButton.textContent = "…";
    }

    const loading = document.createElement("div");

    loading.className = "message assistant";
    loading.id = "loading-message";
    loading.textContent = "FoxAI denkt nach …";

    $("messages").appendChild(loading);
    $("chat").scrollTop = $("chat").scrollHeight;

    try {
        const requestMessages = chat.messages.slice(-40);

        if (preferences.instructions.trim()) {
            requestMessages.unshift({
                role: "system",
                content:
                    "Zusätzliche Nutzeranweisungen: " +
                    preferences.instructions
            });
        }

        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: requestMessages,
                search: isResearchRequest(userMessage)
            })
        });

        if (!response.ok) {
            throw new Error("Serverfehler " + response.status);
        }

        const data = await response.json();

        if (!data.reply) {
            throw new Error("FoxAI hat keine Antwort erhalten.");
        }

        chat.messages.push({
            role: "assistant",
            content: data.reply,
            searched: data.searched || false,
            sources: data.sources || []
        });

    } catch (error) {
        chat.messages.push({
            role: "assistant",
            content:
                "Die Verbindung zu FoxAI ist fehlgeschlagen.\n\n" +
                "Fehler: " + error.message
        });
    } finally {
        isSending = false;

        if (sendButton) {
            sendButton.disabled = false;
            sendButton.textContent = "↑";
        }

        saveChats();
        renderHistory();
        renderChat();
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

    URL.revokeObjectURL(url);

    showToast("Chat-Export erstellt");
}

/* =========================================
   SETTINGS 2.0
   ========================================= */

function openSettings() {
    let dialog = document.querySelector(".settings-dialog");

    if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.className = "settings-dialog";
        document.body.appendChild(dialog);
    }

    let activeTab = "Allgemein";

    const categories = [
        {
            name: "Allgemein",
            icon: "⚙",
            description: "Oberfläche und Verhalten"
        },
        {
            name: "Personalisierung",
            icon: "◉",
            description: "Passe FoxAI an dich an"
        },
        {
            name: "KI-Modell",
            icon: "✧",
            description: "Informationen zur KI"
        },
        {
            name: "Recherche",
            icon: "⌕",
            description: "Internet und Quellen"
        },
        {
            name: "Datenschutz",
            icon: "◇",
            description: "Speicherung und Privatsphäre"
        },
        {
            name: "Chats",
            icon: "▤",
            description: "Chatverlauf verwalten"
        },
        {
            name: "Konto",
            icon: "○",
            description: "Dein lokales Profil"
        },
        {
            name: "Über FoxAI",
            icon: "ⓘ",
            description: "Informationen zur Anwendung"
        }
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

    function renderContent() {
        let content = "";

        if (activeTab === "Allgemein") {
            content = `
                <div class="settings-section-title">Darstellung</div>

                ${settingRow(
                    "Schriftgröße",
                    "Lege die Größe der Chatnachrichten fest.",
                    `
                    <select id="pref-font">
                        <option value="13">Klein</option>
                        <option value="14">Normal</option>
                        <option value="16">Groß</option>
                        <option value="18">Sehr groß</option>
                    </select>
                    `
                )}

                ${settingRow(
                    "Design",
                    "Das aktuelle FoxAI-Farbschema.",
                    `<span class="settings-value">Dunkel · Rot</span>`
                )}

                <div class="settings-section-title">Verhalten</div>

                ${settingRow(
                    "Enter-Taste",
                    "Legt fest, wie du Nachrichten sendest.",
                    `
                    <select id="pref-enter">
                        <option value="enter">Enter zum Senden</option>
                        <option value="ctrl">Strg + Enter zum Senden</option>
                    </select>
                    `
                )}

                ${settingRow(
                    "Chatverlauf speichern",
                    "Speichert deine Chats lokal in diesem Browser.",
                    `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-save-chats">
                        <span class="settings-slider"></span>
                    </label>
                    `
                )}
            `;
        }

        if (activeTab === "Personalisierung") {
            content = `
                <div class="settings-section-title">
                    Deine persönlichen Einstellungen
                </div>

                ${settingRow(
                    "Dein Name",
                    "Wie soll FoxAI dich ansprechen?",
                    `<input id="pref-name" type="text" maxlength="40" placeholder="Dein Name">`
                )}

                <div class="setting-block">
                    <label for="pref-instructions">
                        Individuelle Anweisungen
                    </label>
                    <p class="setting-description">
                        Beschreibe, wie FoxAI antworten und sich verhalten soll.
                    </p>
                    <textarea id="pref-instructions" rows="6"
                        placeholder="Zum Beispiel: Antworte kurz, verständlich und auf Deutsch."></textarea>
                </div>
            `;
        }

        if (activeTab === "KI-Modell") {
            content = `
                <div class="settings-section-title">Aktuelles KI-System</div>

                <div class="settings-model-card">
                    <div class="settings-model-icon">F</div>
                    <div>
                        <strong>FoxAI</strong>
                        <p>Qwen über Groq</p>
                        <span class="settings-status">
                            Konfiguration über Cloudflare Worker
                        </span>
                    </div>
                </div>

                ${settingRow(
                    "Modell",
                    "Das aktuell verwendete Sprachmodell.",
                    `<span class="settings-value">Qwen</span>`
                )}

                ${settingRow(
                    "Anbieter",
                    "Der Anbieter für die KI-Anfragen.",
                    `<span class="settings-value">Groq</span>`
                )}

                <p class="settings-note">
                    Das Modell wird im Cloudflare Worker eingestellt.
                    Änderungen hier würden die tatsächliche Modellauswahl nicht verändern.
                </p>
            `;
        }

        if (activeTab === "Recherche") {
            content = `
                <div class="settings-section-title">Internetrecherche</div>

                ${settingRow(
                    "Recherche aktivieren",
                    "FoxAI darf bei passenden Fragen das Internet durchsuchen.",
                    `
                    <label class="settings-switch">
                        <input type="checkbox" id="pref-research">
                        <span class="settings-slider"></span>
                    </label>
                    `
                )}

                ${settingRow(
                    "Suchanbieter",
                    "Der konfigurierte Rechercheanbieter.",
                    `<span class="settings-value">Exa</span>`
                )}

                <p class="settings-note">
                    Die Recherche wird über deinen Cloudflare Worker ausgeführt.
                    Der API-Schlüssel bleibt dort gespeichert.
                </p>
            `;
        }

        if (activeTab === "Datenschutz") {
            content = `
                <div class="settings-section-title">Deine Daten</div>

                ${settingRow(
                    "Lokale Speicherung",
                    "Deine Chatverläufe liegen im lokalen Browserspeicher.",
                    `<span class="settings-value">Browser</span>`
                )}

                ${settingRow(
                    "Datenexport",
                    "Lade deine gespeicherten Chats herunter.",
                    `<button class="settings-button" id="export-chats">Exportieren</button>`
                )}

                <p class="settings-note">
                    Bei der Nutzung werden Nachrichten an deinen Cloudflare Worker
                    und den konfigurierten KI-Anbieter übertragen.
                </p>
            `;
        }

        if (activeTab === "Chats") {
            content = `
                <div class="settings-section-title">Chatverwaltung</div>

                ${settingRow(
                    "Chats exportieren",
                    "Speichere deinen Chatverlauf als JSON-Datei.",
                    `<button class="settings-button" id="export-chats">Exportieren</button>`
                )}

                ${settingRow(
                    "Alle Chats löschen",
                    "Löscht den lokal gespeicherten Chatverlauf.",
                    `<button class="settings-button danger" id="delete-all-chats">Alle löschen</button>`
                )}
            `;
        }

        if (activeTab === "Konto") {
            content = `
                <div class="settings-section-title">Dein Profil</div>

                ${settingRow(
                    "Profilname",
                    "Dieser Name wird in deiner Sidebar angezeigt.",
                    `<input id="pref-name" type="text" maxlength="40" placeholder="Dein Name">`
                )}

                <p class="settings-note">
                    FoxAI verwendet derzeit ein lokales Profil.
                    Ein Online-Konto mit Anmeldung und Synchronisierung ist noch nicht eingerichtet.
                </p>
            `;
        }

        if (activeTab === "Über FoxAI") {
            content = `
                <div class="settings-about">
                    <div class="settings-about-logo">F</div>
                    <h2>FoxAI</h2>
                    <p>Dein KI-Assistent.</p>
                    <span>Entwickelt von Byteon</span>
                </div>

                ${settingRow(
                    "Version",
                    "Aktuelle Entwicklungsfassung.",
                    `<span class="settings-value">Development</span>`
                )}

                ${settingRow(
                    "Website",
                    "FoxAI wird über GitHub Pages bereitgestellt.",
                    `<a class="settings-link" href="https://byteon-droid.github.io/FoxAI/" target="_blank" rel="noopener noreferrer">Öffnen ↗</a>`
                )}

                ${settingRow(
                    "GitHub",
                    "Quellcode des Projekts.",
                    `<a class="settings-link" href="https://github.com/byteon-droid/FoxAI" target="_blank" rel="noopener noreferrer">Repository ↗</a>`
                )}
            `;
        }

        return content;
    }

    function render() {
        dialog.innerHTML = `
            <div class="settings-header">
                <div>
                    <div class="settings-eyebrow">FOXAI</div>
                    <h2>Einstellungen</h2>
                </div>
                <button class="settings-close" id="settings-close"
                    aria-label="Schließen">×</button>
            </div>

            <div class="settings-search-wrap">
                <span>⌕</span>
                <input type="search" id="settings-search"
                    placeholder="Einstellungen durchsuchen…">
            </div>

            <div class="settings-layout">
                <nav class="settings-nav" aria-label="Einstellungskategorien">
                    ${categories.map(category => `
                        <button class="settings-nav-item
                            ${activeTab === category.name ? "active" : ""}"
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
                    <div class="settings-content">
                        ${renderContent()}
                    </div>
                </section>
            </div>

            <div class="settings-footer">
                <span class="settings-footer-note">FoxAI · by Byteon</span>
                <div>
                    <button class="settings-button" id="settings-cancel">
                        Schließen
                    </button>
                    <button class="settings-button primary" id="settings-save">
                        Speichern
                    </button>
                </div>
            </div>
        `;

        dialog.querySelectorAll("[data-category]").forEach(button => {
            button.addEventListener("click", () => {
                activeTab = button.dataset.category;
                render();
            });
        });

        const font = dialog.querySelector("#pref-font");
        if (font) font.value = preferences.fontSize;

        const enter = dialog.querySelector("#pref-enter");
        if (enter) enter.value = preferences.enterMode;

        const name = dialog.querySelector("#pref-name");
        if (name) name.value = preferences.username;

        const instructions = dialog.querySelector("#pref-instructions");
        if (instructions) instructions.value = preferences.instructions;

        const research = dialog.querySelector("#pref-research");
        if (research) research.checked = preferences.research;

        const saveToggle = dialog.querySelector("#pref-save-chats");
        if (saveToggle) saveToggle.checked = preferences.saveChats;

        dialog.querySelector("#settings-close")
            .addEventListener("click", () => dialog.close());

        dialog.querySelector("#settings-cancel")
            .addEventListener("click", () => dialog.close());

        dialog.querySelector("#settings-save")
            .addEventListener("click", () => {
                if (font) preferences.fontSize = font.value;
                if (enter) preferences.enterMode = enter.value;

                if (name) {
                    preferences.username =
                        name.value.trim() || "Benutzer";
                }

                if (instructions) {
                    preferences.instructions = instructions.value;
                }

                if (research) {
                    preferences.research = research.checked;
                }

                if (saveToggle) {
                    preferences.saveChats = saveToggle.checked;

                    if (!preferences.saveChats) {
                        localStorage.removeItem(STORAGE_KEY);
                    } else {
                        saveChats();
                    }
                }

                savePreferences();

                showToast("Einstellungen gespeichert");
                dialog.close();
            });

        const exportButton = dialog.querySelector("#export-chats");

        if (exportButton) {
            exportButton.addEventListener("click", exportChats);
        }

        const deleteButton = dialog.querySelector("#delete-all-chats");

        if (deleteButton) {
            deleteButton.addEventListener("click", () => {
                if (!confirm("Wirklich alle Chats löschen?")) return;

                chats = [];
                activeChatId = null;

                localStorage.removeItem(STORAGE_KEY);

                createChat();
                showToast("Alle Chats wurden gelöscht");
                dialog.close();
            });
        }

        dialog.querySelector("#settings-search")
            .addEventListener("input", event => {
                const query = event.target.value.toLowerCase();

                dialog.querySelectorAll(".settings-nav-item")
                    .forEach(button => {
                        const category = categories.find(
                            c => c.name === button.dataset.category
                        );

                        button.hidden = query.length > 0 &&
                            !(
                                category.name + " " +
                                category.description
                            ).toLowerCase().includes(query);
                    });

                dialog.querySelectorAll(
                    ".setting-row, .setting-block, .settings-section-title, .settings-note"
                ).forEach(element => {
                    element.hidden = query.length > 0 &&
                        !element.textContent.toLowerCase().includes(query);
                });
            });
    }

    render();

    if (!dialog.open) {
        dialog.showModal();
    }
}

/* =========================================
   EVENTS
   ========================================= */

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

$("open-sidebar")?.addEventListener("click", () => {
    if (window.innerWidth <= 700) {
        document.body.classList.add("mobile-sidebar-open");
    } else {
        $("app").classList.toggle("sidebar-collapsed");
    }
});

$("sidebar-toggle")?.addEventListener("click", () => {
    if (window.innerWidth <= 700) {
        document.body.classList.remove("mobile-sidebar-open");
    } else {
        $("app").classList.toggle("sidebar-collapsed");
    }
});

$("mobile-backdrop")?.addEventListener("click", () => {
    document.body.classList.remove("mobile-sidebar-open");
});

$("plus-button")?.addEventListener("click", () => {
    showToast("Weitere Funktionen kommen später.");
});

$("chat-form")?.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage($("message").value);
});

$("message")?.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;

    if (
        preferences.enterMode === "enter" &&
        !event.shiftKey
    ) {
        event.preventDefault();
        sendMessage($("message").value);
    }

    if (
        preferences.enterMode === "ctrl" &&
        event.ctrlKey
    ) {
        event.preventDefault();
        sendMessage($("message").value);
    }
});

$("message")?.addEventListener("input", () => {
    const input = $("message");

    input.style.height = "auto";
    input.style.height =
        Math.min(input.scrollHeight, 180) + "px";
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 700) {
        document.body.classList.remove("mobile-sidebar-open");
    }
});

/* =========================================
   START FOXAI
   ========================================= */

savePreferences();
loadChats();
