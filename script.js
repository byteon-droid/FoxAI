function openSettings() {
    document.getElementById("foxai-settings-dialog")?.remove();

    const dialog = document.createElement("dialog");
    dialog.id = "foxai-settings-dialog";
    dialog.className = "foxai-settings";

    const sections = [
        ["general", "Allgemein"],
        ["personalization", "Personalisierung"],
        ["ai", "KI"],
        ["research", "Internet & Recherche"],
        ["privacy", "Datenschutz"],
        ["chats", "Chats"],
        ["account", "Konto"],
        ["about", "Über FoxAI"]
    ];

    dialog.innerHTML = `
        <div class="settings-layout">
            <aside class="settings-sidebar">
                <div class="settings-heading">Einstellungen</div>
                ${sections.map(([id, name], index) => `
                    <button class="settings-nav ${index === 0 ? "active" : ""}"
                            data-section="${id}">
                        ${name}
                    </button>
                `).join("")}
            </aside>

            <main class="settings-main">
                <button class="settings-close" aria-label="Schließen">×</button>
                <div id="settings-content"></div>
            </main>
        </div>
    `;

    document.body.appendChild(dialog);
    dialog.showModal();

    const content = dialog.querySelector("#settings-content");

    const pages = {
        general: `
            <h2>Allgemein</h2>
            <p>Persönliche Grundeinstellungen von FoxAI.</p>

            <label>Schriftgröße</label>
            <select id="foxai-font-size">
                <option value="13">Klein</option>
                <option value="14">Normal</option>
                <option value="16">Groß</option>
                <option value="18">Sehr groß</option>
            </select>

            <label>Nachricht senden mit</label>
            <select id="foxai-enter-mode">
                <option value="enter">Enter</option>
                <option value="ctrl">Strg + Enter</option>
            </select>
        `,

        personalization: `
            <h2>Personalisierung</h2>
            <p>Lege fest, wie FoxAI mit dir kommuniziert.</p>

            <label>Dein Anzeigename</label>
            <input id="foxai-username" placeholder="Name">

            <label>Individuelle Anweisungen</label>
            <textarea id="foxai-instructions"
                placeholder="Wie soll FoxAI antworten?"></textarea>
        `,

        ai: `
            <h2>KI</h2>
            <p>Informationen über das verwendete KI-Modell.</p>

            <div class="settings-info">
                <strong>Aktuelles Modell</strong>
                <span>Qwen – über Groq</span>
            </div>

            <p class="settings-note">
                Ein Modellwechsel ist derzeit noch nicht verfügbar.
            </p>
        `,

        research: `
            <h2>Internet & Recherche</h2>
            <p>Steuere die Internetrecherche von FoxAI.</p>

            <label class="settings-switch">
                <input type="checkbox" id="foxai-research-enabled">
                Internetrecherche aktivieren
            </label>

            <p class="settings-note">
                Die Recherche wird über Exa bereitgestellt.
            </p>
        `,

        privacy: `
            <h2>Datenschutz</h2>
            <p>Verwalte deine lokal gespeicherten Daten.</p>

            <button id="foxai-export">Chats exportieren</button>
            <button id="foxai-delete-chats" class="danger-button">
                Alle Chats löschen
            </button>
        `,

        chats: `
            <h2>Chats</h2>
            <p>Verwalte deine Unterhaltungen.</p>

            <div class="settings-info">
                <strong>Chatverlauf</strong>
                <span>Lokal im Browser gespeichert</span>
            </div>
        `,

        account: `
            <h2>Konto</h2>
            <p>Deine lokale Benutzeridentität.</p>

            <label>Anzeigename</label>
            <input id="foxai-account-name" placeholder="Benutzer">
            <p class="settings-note">
                FoxAI besitzt derzeit noch kein eigenes Kontosystem.
            </p>
        `,

        about: `
            <h2>Über FoxAI</h2>

            <div class="settings-info">
                <strong>FoxAI</strong>
                <span>Entwickelt von Byteon</span>
            </div>

            <p>Dein KI-Assistent.</p>
            <a href="https://github.com/byteon-droid/FoxAI"
               target="_blank" rel="noopener">
                GitHub-Projekt öffnen
            </a>
        `
    };

    function showPage(section) {
        content.innerHTML = pages[section] || pages.general;

        dialog.querySelectorAll(".settings-nav").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.section === section
            );
        });

        if (section === "general") {
            document.getElementById("foxai-font-size").value =
                localStorage.getItem("foxai_font_size") || "14";

            document.getElementById("foxai-enter-mode").value =
                localStorage.getItem("foxai_enter_mode") || "enter";

            document.getElementById("foxai-font-size").onchange = event => {
                localStorage.setItem("foxai_font_size", event.target.value);
                document.documentElement.style.setProperty(
                    "--chat-font-size",
                    event.target.value + "px"
                );
            };

            document.getElementById("foxai-enter-mode").onchange = event => {
                localStorage.setItem("foxai_enter_mode", event.target.value);
            };
        }

        if (section === "personalization") {
            document.getElementById("foxai-username").value =
                localStorage.getItem("foxai_username") || "";

            document.getElementById("foxai-instructions").value =
                localStorage.getItem("foxai_instructions") || "";

            document.getElementById("foxai-username").onchange = event =>
                localStorage.setItem("foxai_username", event.target.value);

            document.getElementById("foxai-instructions").onchange = event =>
                localStorage.setItem("foxai_instructions", event.target.value);
        }

        if (section === "research") {
            const toggle = document.getElementById("foxai-research-enabled");
            toggle.checked =
                localStorage.getItem("foxai_research_enabled") !== "false";

            toggle.onchange = () =>
                localStorage.setItem(
                    "foxai_research_enabled",
                    String(toggle.checked)
                );
        }

        if (section === "privacy") {
            document.getElementById("foxai-export").onclick = () => {
                const data = localStorage.getItem("foxai_chats") || "[]";
                const blob = new Blob([data], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "foxai-chats.json";
                link.click();
                URL.revokeObjectURL(url);
            };

            document.getElementById("foxai-delete-chats").onclick = () => {
                if (confirm("Wirklich alle Chats löschen?")) {
                    localStorage.removeItem("foxai_chats");
                    location.reload();
                }
            };
        }

        if (section === "account") {
            document.getElementById("foxai-account-name").value =
                localStorage.getItem("foxai_username") || "";

            document.getElementById("foxai-account-name").onchange = event =>
                localStorage.setItem("foxai_username", event.target.value);
        }
    }

    dialog.querySelectorAll(".settings-nav").forEach(button => {
        button.onclick = () => showPage(button.dataset.section);
    });

    dialog.querySelector(".settings-close").onclick = () => dialog.close();

    dialog.onclick = event => {
        if (event.target === dialog) dialog.close();
    };

    showPage("general");
}
"use strict";

// ==========================================
// FOXAI – BY BYTEON
// ==========================================

const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const chatHistory = document.getElementById("chat-history");
const searchInput = document.getElementById("chat-search");
const settingsButton =
    document.getElementById("settings-button") ||
    document.getElementById("settings");

if (!chat || !messageInput || !sendButton || !newChatButton || !chatHistory) {
    throw new Error("FoxAI: Benötigte HTML-Elemente fehlen.");
}

// ==========================================
// SPEICHER
// ==========================================

let chats = [];
let activeChatId = null;
let isSending = false;

try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    if (Array.isArray(saved)) {
        chats = saved.filter(item =>
            item &&
            typeof item.id === "string" &&
            Array.isArray(item.messages)
        );
    }
} catch (error) {
    console.error("FoxAI: Chatverlauf konnte nicht geladen werden.", error);
}

function saveChats() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch (error) {
        console.error("FoxAI: Speichern fehlgeschlagen.", error);
        alert("Dein Chatverlauf konnte nicht gespeichert werden.");
    }
}

function getActiveChat() {
    return chats.find(item => item.id === activeChatId);
}

// ==========================================
// EINSTELLUNGEN LADEN
// ==========================================

function loadPreferences() {
    const fontSize = localStorage.getItem("foxai_font_size") || "14px";

    document.documentElement.style.setProperty(
        "--font-size",
        fontSize
    );
}

loadPreferences();

// ==========================================
// CHAT ERSTELLEN
// ==========================================

function createChat() {
    const newChat = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : Date.now().toString(),
        title: "Neuer Chat",
        messages: []
    };

    chats.unshift(newChat);
    activeChatId = newChat.id;

    saveChats();
    renderHistory();
    renderChat();

    messageInput.focus();
}

// ==========================================
// NACHRICHTEN ANZEIGEN
// ==========================================

function renderMessage(content, sender) {
    const message = document.createElement("div");

    message.className = sender === "user"
        ? "message user-message"
        : "message ai-message";

    if (sender === "ai" && window.marked && window.DOMPurify) {
        const html = marked.parse(String(content), {
            gfm: true,
            breaks: true
        });

        message.innerHTML = DOMPurify.sanitize(html);
    } else {
        message.textContent = String(content);
    }

    chat.appendChild(message);
    chat.scrollTop = chat.scrollHeight;

    return message;
}

// ==========================================
// QUELLEN UND RECHERCHE
// ==========================================

function renderAssistantExtras(data) {
    if (!data) return;

    if (data.searched === true) {
        const status = document.createElement("div");
        status.className = "research-status";
        status.textContent = "● Im Internet recherchiert";

        chat.appendChild(status);
    }

    if (!Array.isArray(data.sources) || data.sources.length === 0) {
        return;
    }

    const section = document.createElement("section");
    section.className = "sources-section";

    const heading = document.createElement("div");
    heading.className = "sources-heading";
    heading.textContent = "Quellen";

    const list = document.createElement("div");
    list.className = "sources-list";

    data.sources.forEach(source => {
        if (!source || typeof source.url !== "string") return;

        try {
            const url = new URL(source.url);

            if (!["http:", "https:"].includes(url.protocol)) return;

            const link = document.createElement("a");
            link.className = "source-card";
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            const title = document.createElement("span");
            title.className = "source-title";
            title.textContent = source.title || url.hostname;

            const domain = document.createElement("span");
            domain.className = "source-domain";
            domain.textContent = url.hostname;

            link.append(title, domain);
            list.appendChild(link);
        } catch {
            // Ungültige Quelle überspringen
        }
    });

    if (list.children.length > 0) {
        section.append(heading, list);
        chat.appendChild(section);
    }

    chat.scrollTop = chat.scrollHeight;
}

// ==========================================
// CHAT RENDERN
// ==========================================

function renderChat() {
    const currentChat = getActiveChat();

    chat.replaceChildren();

    if (!currentChat || currentChat.messages.length === 0) {
        const welcome = document.createElement("div");

        welcome.className = "welcome";
        welcome.innerHTML = `
            <div class="welcome-icon">F</div>
            <h1>Was kann ich für dich tun?</h1>
            <p>
                Ich bin FoxAI. Ich unterstütze dich bei Fragen,
                Ideen, Wissen und Projekten.
            </p>
        `;

        chat.appendChild(welcome);
        return;
    }

    currentChat.messages.forEach(message => {
        const sender = message.role === "user" ? "user" : "ai";

        renderMessage(message.content, sender);

        if (sender === "ai") {
            renderAssistantExtras(message);
        }
    });
}

// ==========================================
// CHATVERLAUF UND SUCHE
// ==========================================

function renderHistory() {
    chatHistory.replaceChildren();

    const filter = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    chats.forEach(currentChat => {
        const title = String(currentChat.title || "Neuer Chat");

        const matchesTitle = title.toLowerCase().includes(filter);

        const matchesMessages = currentChat.messages.some(message =>
            String(message.content || "").toLowerCase().includes(filter)
        );

        if (filter && !matchesTitle && !matchesMessages) return;

        const button = document.createElement("button");

        button.className = "history-item";
        button.textContent = title;
        button.title = title;

        if (currentChat.id === activeChatId) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {
            if (isSending) return;

            activeChatId = currentChat.id;

            renderHistory();
            renderChat();
        });

        chatHistory.appendChild(button);
    });
}

// ==========================================
// RECHERCHE ERKENNEN
// ==========================================

function isResearchRequest(text) {
    return /\b(recherchiere|recherchier|recherche|im internet|online suchen|suche im web|aktuelle informationen|aktuelle nachrichten|news|quellen|websuche|internetrecherche|recherchieren)\b/i.test(text);
}

// ==========================================
// NACHRICHT SENDEN
// ==========================================

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || isSending) return;

    if (!activeChatId) {
        createChat();
    }

    const currentChat = getActiveChat();

    if (!currentChat) return;

    isSending = true;
    sendButton.disabled = true;

    currentChat.messages.push({
        role: "user",
        content: text
    });

    if (currentChat.title === "Neuer Chat") {
        currentChat.title = text.length > 36
            ? text.substring(0, 36) + "…"
            : text;
    }

    messageInput.value = "";
    messageInput.style.height = "auto";

    saveChats();
    renderHistory();
    renderChat();

    const loadingMessage = renderMessage(
        "FoxAI denkt nach …",
        "ai"
    );

    try {
        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: currentChat.messages.slice(-40),
                search: isResearchRequest(text)
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("Ungültige Serverantwort.");
        }

        if (!response.ok) {
            throw new Error(
                data.error || `Serverfehler ${response.status}`
            );
        }

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error("Keine Antwort vom KI-Server erhalten.");
        }

        loadingMessage.remove();

        const assistantMessage = {
            role: "assistant",
            content: data.reply,
            searched: data.searched === true,
            sources: Array.isArray(data.sources)
                ? data.sources
                : []
        };

        currentChat.messages.push(assistantMessage);

        saveChats();

        renderMessage(assistantMessage.content, "ai");
        renderAssistantExtras(assistantMessage);

    } catch (error) {
        loadingMessage.textContent = "FoxAI-Fehler: " + error.message;

        console.error("FoxAI Fehler:", error);

    } finally {
        isSending = false;
        sendButton.disabled = false;
        messageInput.focus();
    }
}

// ==========================================
// EINSTELLUNGEN
// ==========================================

function openSettings() {
    let dialog = document.getElementById("foxai-settings-dialog");

    if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.id = "foxai-settings-dialog";

        dialog.innerHTML = `
            <div class="settings-content">

                <h2>Einstellungen</h2>

                <p class="settings-description">
                    Passe FoxAI an deine Bedürfnisse an.
                </p>

                <div class="settings-group">
                    <label for="foxai-font-size">
                        Schriftgröße
                    </label>

                    <select id="foxai-font-size">
                        <option value="13px">Klein</option>
                        <option value="14px">Normal</option>
                        <option value="16px">Groß</option>
                        <option value="18px">Sehr groß</option>
                    </select>
                </div>

                <div class="settings-group">
                    <label for="foxai-enter-mode">
                        Nachricht senden
                    </label>

                    <select id="foxai-enter-mode">
                        <option value="enter">
                            Enter zum Senden
                        </option>

                        <option value="ctrl">
                            Strg + Enter zum Senden
                        </option>
                    </select>
                </div>

                <div class="settings-group">
                    <label>Datenverwaltung</label>

                    <button id="foxai-export">
                        Chats exportieren
                    </button>

                    <button id="foxai-clear" class="danger-button">
                        Alle Chats löschen
                    </button>
                </div>

                <button id="foxai-close" class="close-settings">
                    Schließen
                </button>

            </div>
        `;

        document.body.appendChild(dialog);

        dialog.querySelector("#foxai-font-size")
            .addEventListener("change", event => {
                const value = event.target.value;

                localStorage.setItem("foxai_font_size", value);

                document.documentElement.style.setProperty(
                    "--font-size",
                    value
                );
            });

        dialog.querySelector("#foxai-enter-mode")
            .addEventListener("change", event => {
                localStorage.setItem(
                    "foxai_enter_mode",
                    event.target.value
                );
            });

        dialog.querySelector("#foxai-export")
            .addEventListener("click", () => {
                const file = new Blob(
                    [JSON.stringify(chats, null, 2)],
                    { type: "application/json" }
                );

                const url = URL.createObjectURL(file);
                const link = document.createElement("a");

                link.href = url;
                link.download = "FoxAI-Chats.json";

                document.body.appendChild(link);
                link.click();
                link.remove();

                URL.revokeObjectURL(url);
            });

        dialog.querySelector("#foxai-clear")
            .addEventListener("click", () => {
                if (isSending) {
                    alert("Bitte warte, bis FoxAI fertig ist.");
                    return;
                }

                if (!confirm("Möchtest du wirklich alle Chats löschen?")) {
                    return;
                }

                chats = [];
                activeChatId = null;

                saveChats();
                createChat();

                dialog.close();
            });

        dialog.querySelector("#foxai-close")
            .addEventListener("click", () => {
                dialog.close();
            });

        dialog.addEventListener("click", event => {
            if (event.target === dialog) {
                dialog.close();
            }
        });
    }

    const fontSize =
        localStorage.getItem("foxai_font_size") || "14px";

    const enterMode =
        localStorage.getItem("foxai_enter_mode") || "enter";

    dialog.querySelector("#foxai-font-size").value = fontSize;
    dialog.querySelector("#foxai-enter-mode").value = enterMode;

    document.documentElement.style.setProperty(
        "--font-size",
        fontSize
    );

    dialog.showModal();
}

// ==========================================
// EREIGNISSE
// ==========================================

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    const mode =
        localStorage.getItem("foxai_enter_mode") || "enter";

    const shouldSend = mode === "enter"
        ? event.key === "Enter" && !event.shiftKey
        : event.key === "Enter" && event.ctrlKey;

    if (shouldSend) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";

    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 180) + "px";
});

newChatButton.addEventListener("click", () => {
    if (!isSending) createChat();
});

if (searchInput) {
    searchInput.addEventListener("input", renderHistory);
}

if (settingsButton) {
    settingsButton.addEventListener("click", openSettings);
}

// ==========================================
// START
// ==========================================

if (chats.length > 0) {
    activeChatId = chats[0].id;

    renderHistory();
    renderChat();
} else {
    createChat();
}
