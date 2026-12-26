
"use strict";

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";

const $ = id => document.getElementById(id);

const chatBox = $("chat");
const messagesBox = $("messages");
const input = $("message");
const sendButton = $("send");
const historyBox = $("chat-history");
const welcome = $("welcome");

let chats = [];
let activeChatId = null;
let isSending = false;
let settingsTab = "Allgemein";
let toastTimer;

/* Preferences */

const defaults = {
    fontSize: "14",
    enterMode: "enter",
    research: true,
    theme: "dark",
    username: "Benutzer",
    instructions: "",
    modelInfo: "Qwen über Groq",
    saveChats: true
};

let preferences = { ...defaults };

try {
    preferences = {
        ...defaults,
        ...JSON.parse(localStorage.getItem("foxai_preferences") || "{}")
    };
} catch {}

function savePreferences() {
    localStorage.setItem("foxai_preferences", JSON.stringify(preferences));
    document.documentElement.style.setProperty("--chat-font-size", preferences.fontSize + "px");
    $("account-name").textContent = preferences.username || "Benutzer";
    $("account-avatar").textContent = (preferences.username || "U").charAt(0).toUpperCase();
}

function saveChats() {
    if (preferences.saveChats) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    }
}

function loadChats() {
    try {
        chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        if (!Array.isArray(chats)) chats = [];
    } catch {
        chats = [];
    }

    if (!chats.length) createChat();
    else {
        activeChatId = chats[0].id;
        renderHistory();
        renderChat();
    }
}

function activeChat() {
    return chats.find(chat => chat.id === activeChatId);
}

function createChat() {
    const chat = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        title: "Neuer Chat",
        messages: [],
        created: Date.now()
    };

    chats.unshift(chat);
    activeChatId = chat.id;
    saveChats();
    renderHistory();
    renderChat();
    input.focus();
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
        activeChatId = null;
        if (chats.length) activeChatId = chats[0].id;
        else {
            saveChats();
            createChat();
            return;
        }
    }

    saveChats();
    renderHistory();
    renderChat();
}

function renderHistory(filter = "") {
    historyBox.innerHTML = "";

    const query = filter.toLowerCase();

    chats.forEach(chat => {
        const matches = chat.title.toLowerCase().includes(query) ||
            chat.messages.some(m => String(m.content).toLowerCase().includes(query));

        if (!matches) return;

        const row = document.createElement("div");
        row.className = "history-row" + (chat.id === activeChatId ? " active" : "");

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
        historyBox.appendChild(row);
    });
}

function renderMarkdown(text) {
    const html = window.marked
        ? marked.parse(text || "")
        : String(text || "").replace(/\n/g, "<br>");

    return window.DOMPurify
        ? DOMPurify.sanitize(html)
        : html;
}

function renderChat() {
    messagesBox.innerHTML = "";

    const chat = activeChat();
    if (!chat) return;

    welcome.hidden = chat.messages.length > 0;

    chat.messages.forEach(message => {
        const wrapper = document.createElement("div");
        wrapper.className = "message " + (message.role === "user" ? "user" : "assistant");

        const content = document.createElement("div");
        content.className = "message-content";
        content.innerHTML = renderMarkdown(message.content);

        wrapper.appendChild(content);

        if (message.role === "assistant" && message.sources?.length) {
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

    chatBox.scrollTop = chatBox.scrollHeight;
}

function isResearchRequest(text) {
    if (!preferences.research) return false;

    const terms = [
        "recherchiere", "recherche", "internet", "websuche",
        "aktuell", "aktuelle", "heute", "neueste", "nachrichten",
        "news", "quelle", "quellen", "online", "was ist passiert",
        "2026", "2025"
    ];

    const lower = text.toLowerCase();
    return terms.some(term => lower.includes(term));
}

function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2500);
}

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

    input.value = "";
    input.style.height = "auto";

    saveChats();
    renderHistory();
    renderChat();

    isSending = true;
    sendButton.disabled = true;
    sendButton.textContent = "…";

    const loading = document.createElement("div");
    loading.className = "message assistant";
    loading.id = "loading-message";
    loading.textContent = "FoxAI denkt nach …";
    messagesBox.appendChild(loading);
    chatBox.scrollTop = chatBox.scrollHeight;

    try {
        const requestMessages = chat.messages.slice(-40);

        if (preferences.instructions.trim()) {
            requestMessages.unshift({
                role: "system",
                content: "Zusätzliche Nutzeranweisungen: " + preferences.instructions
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
            content: "Die Verbindung zu FoxAI ist fehlgeschlagen.\n\n" +
                "Fehler: " + error.message
        });
    } finally {
        isSending = false;
        sendButton.disabled = false;
        sendButton.textContent = "↑";
        saveChats();
        renderHistory();
        renderChat();
    }
}

/* Settings */

function openSettings() {
    let dialog = document.querySelector(".settings-dialog");

    if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.className = "settings-dialog";
        document.body.appendChild(dialog);
    }

    const tabs = [
        "Allgemein",
        "Personalisierung",
        "KI",
        "Internet & Recherche",
        "Datenschutz",
        "Chats",
        "Konto",
        "Über FoxAI"
    ];

    function renderSettings() {
        let content = "";

        if (settingsTab === "Allgemein") {
            content = `
                <div class="setting-row">
                    <label>Schriftgröße</label>
                    <select id="pref-font">
                        <option value="13">Klein</option>
                        <option value="14">Normal</option>
                        <option value="16">Groß</option>
                        <option value="18">Sehr groß</option>
                    </select>
                </div>
                <div class="setting-row">
                    <label>Enter-Taste</label>
                    <select id="pref-enter">
                        <option value="enter">Enter zum Senden</option>
                        <option value="ctrl">Strg + Enter zum Senden</option>
                    </select>
                </div>`;
        } else if (settingsTab === "Personalisierung") {
            content = `
                <div class="setting-row">
                    <label>Wie soll FoxAI dich nennen?</label>
                    <input id="pref-name" maxlength="40">
                </div>
                <div class="setting-row">
                    <label>Individuelle Anweisungen</label>
                    <textarea id="pref-instructions" rows="5" placeholder="Wie soll FoxAI antworten?"></textarea>
                </div>`;
        } else if (settingsTab === "KI") {
            content = `
                <p>FoxAI nutzt aktuell Qwen über Groq.</p>
                <p class="setting-description">Das KI-Modell wird serverseitig im Cloudflare Worker festgelegt.</p>`;
        } else if (settingsTab === "Internet & Recherche") {
            content = `
                <div class="setting-row">
                    <label><input id="pref-research" type="checkbox"> Internetrecherche bei passenden Fragen aktivieren</label>
                    <p class="setting-description">FoxAI kann bei Recherchefragen Exa verwenden. Die Suche wird über deinen Worker ausgeführt.</p>
                </div>`;
        } else if (settingsTab === "Datenschutz") {
            content = `
                <p>Chats werden lokal in diesem Browser gespeichert.</p>
                <p class="setting-description">Die Nachrichten werden bei der Nutzung an deinen Cloudflare Worker und den KI-Anbieter übertragen.</p>
                <button id="export-chats">Chats als JSON exportieren</button>`;
        } else if (settingsTab === "Chats") {
            content = `
                <button id="export-chats">Chats als JSON exportieren</button>
                <button id="delete-all-chats">Alle Chats löschen</button>`;
        } else if (settingsTab === "Konto") {
            content = `
                <p>Lokales FoxAI-Profil</p>
                <div class="setting-row">
                    <label>Profilname</label>
                    <input id="pref-name" maxlength="40">
                </div>
                <p class="setting-description">Aktuell gibt es noch kein serverseitiges Benutzerkonto.</p>`;
        } else {
            content = `
                <h3>FoxAI</h3>
                <p>Ein KI-Assistent von Byteon.</p>
                <p class="setting-description">FoxAI · Schwarz-Rot Edition</p>`;
        }

        dialog.innerHTML = `
            <h2>Einstellungen</h2>
            <div class="settings-tabs">
                ${tabs.map(tab => `<button class="${tab === settingsTab ? "active" : ""}" data-tab="${tab}">${tab}</button>`).join("")}
            </div>
            <div class="settings-content">${content}</div>
            <div class="settings-actions">
                <button id="settings-close">Schließen</button>
                <button id="settings-save">Speichern</button>
            </div>
        `;

        dialog.querySelectorAll("[data-tab]").forEach(button => {
            button.addEventListener("click", () => {
                settingsTab = button.dataset.tab;
                renderSettings();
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

        dialog.querySelector("#settings-close").addEventListener("click", () => dialog.close());

        dialog.querySelector("#settings-save").addEventListener("click", () => {
            if (font) preferences.fontSize = font.value;
            if (enter) preferences.enterMode = enter.value;
            if (name) preferences.username = name.value.trim() || "Benutzer";
            if (instructions) preferences.instructions = instructions.value;
            if (research) preferences.research = research.checked;

            savePreferences();
            localStorage.setItem("foxai_preferences", JSON.stringify(preferences));
            showToast("Einstellungen gespeichert");
            dialog.close();
        });

        const exportButton = dialog.querySelector("#export-chats");
        if (exportButton) exportButton.addEventListener("click", exportChats);

        const deleteButton = dialog.querySelector("#delete-all-chats");
        if (deleteButton) {
            deleteButton.addEventListener("click", () => {
                if (!confirm("Wirklich alle Chats löschen?")) return;
                chats = [];
                localStorage.removeItem(STORAGE_KEY);
                createChat();
                showToast("Chats gelöscht");
                dialog.close();
            });
        }
    }

    renderSettings();
    if (!dialog.open) dialog.showModal();
}

function exportChats() {
    const blob = new Blob([JSON.stringify(chats, null, 2)], {
        type: "application/json"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "FoxAI-Chats.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Chat-Export erstellt");
}

/* Events */

$("new-chat").addEventListener("click", createChat);

$("settings").addEventListener("click", openSettings);
$("top-settings").addEventListener("click", openSettings);

$("brand-home").addEventListener("click", event => {
    event.preventDefault();
    createChat();
});

$("search-chats").addEventListener("click", () => {
    const search = $("chat-search");
    search.hidden = !search.hidden;

    if (!search.hidden) {
        search.focus();
    } else {
        search.value = "";
        renderHistory();
    }
});

$("chat-search").addEventListener("input", event => {
    renderHistory(event.target.value);
});

$("open-sidebar").addEventListener("click", () => {
    if (window.innerWidth <= 700) {
        document.body.classList.add("mobile-sidebar-open");
    } else {
        $("app").classList.toggle("sidebar-collapsed");
    }
});

$("sidebar-toggle").addEventListener("click", () => {
    if (window.innerWidth <= 700) {
        document.body.classList.remove("mobile-sidebar-open");
    } else {
        $("app").classList.toggle("sidebar-collapsed");
    }
});

$("mobile-backdrop").addEventListener("click", () => {
    document.body.classList.remove("mobile-sidebar-open");
});

$("plus-button").addEventListener("click", () => {
    showToast("Weitere Funktionen kommen in einer späteren Version.");
});

$("chat-form").addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(input.value);
});

input.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;

    if (preferences.enterMode === "enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage(input.value);
    }

    if (preferences.enterMode === "ctrl" && event.ctrlKey) {
        event.preventDefault();
        sendMessage(input.value);
    }
});

input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 180) + "px";
});

window.addEventListener("resize", () => {
    if (window.innerWidth > 700) {
        document.body.classList.remove("mobile-sidebar-open");
    }
});

/* Start */

savePreferences();
loadChats();
