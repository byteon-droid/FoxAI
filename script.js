"use strict";

// FoxAI – by Byteon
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

let chats = [];
let activeChatId = null;
let isSending = false;

try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");

    if (Array.isArray(saved)) {
        chats = saved.filter(c =>
            c &&
            typeof c.id === "string" &&
            Array.isArray(c.messages)
        );
    }
} catch (error) {
    console.error("FoxAI: Chatverlauf konnte nicht geladen werden.", error);
}

const pref = (key, fallback = "") =>
    localStorage.getItem(key) ?? fallback;

function saveChats() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch (error) {
        console.error("FoxAI: Speichern fehlgeschlagen.", error);
        alert("Dein Chatverlauf konnte nicht gespeichert werden.");
    }
}

function getActiveChat() {
    return chats.find(c => c.id === activeChatId);
}

function loadPreferences() {
    document.documentElement.style.setProperty(
        "--font-size",
        pref("foxai_font_size", "14px")
    );
}

loadPreferences();

function createChat() {
    const c = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : String(Date.now()),
        title: "Neuer Chat",
        messages: []
    };

    chats.unshift(c);
    activeChatId = c.id;

    saveChats();
    renderHistory();
    renderChat();

    messageInput.focus();
}

function renderMessage(content, sender) {
    const node = document.createElement("div");

    node.className = sender === "user"
        ? "message user-message"
        : "message ai-message";

    if (sender === "ai" && window.marked && window.DOMPurify) {
        node.innerHTML = DOMPurify.sanitize(
            marked.parse(String(content), {
                gfm: true,
                breaks: true
            })
        );
    } else {
        node.textContent = String(content);
    }

    chat.appendChild(node);
    chat.scrollTop = chat.scrollHeight;

    return node;
}

function renderAssistantExtras(data) {
    if (!data) return;

    if (data.searched) {
        const status = document.createElement("div");

        status.className = "research-status";
        status.textContent = "● Im Internet recherchiert";

        chat.appendChild(status);
    }

    if (!Array.isArray(data.sources) || !data.sources.length) {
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
            // Ungültige Quelle ignorieren
        }
    });

    if (list.children.length) {
        section.append(heading, list);
        chat.appendChild(section);
    }

    chat.scrollTop = chat.scrollHeight;
}

function renderChat() {
    const current = getActiveChat();

    chat.replaceChildren();

    if (!current || !current.messages.length) {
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

    current.messages.forEach(message => {
        const sender = message.role === "user" ? "user" : "ai";

        renderMessage(message.content, sender);

        if (sender === "ai") {
            renderAssistantExtras(message);
        }
    });
}

function renameChat(id) {
    const c = chats.find(item => item.id === id);

    if (!c) return;

    const value = prompt("Neuer Chatname:", c.title || "Neuer Chat");

    if (value === null) return;

    const title = value.trim();

    if (!title) {
        alert("Der Chatname darf nicht leer sein.");
        return;
    }

    c.title = title.slice(0, 80);

    saveChats();
    renderHistory();
}

function deleteChat(id) {
    if (isSending) {
        alert("Bitte warte, bis FoxAI fertig ist.");
        return;
    }

    const c = chats.find(item => item.id === id);

    if (!c || !confirm(`Chat „${c.title}“ wirklich löschen?`)) {
        return;
    }

    chats = chats.filter(item => item.id !== id);

    if (activeChatId === id) {
        activeChatId = chats[0]?.id || null;
    }

    saveChats();

    if (!activeChatId) {
        createChat();
    } else {
        renderHistory();
        renderChat();
    }
}

function renderHistory() {
    chatHistory.replaceChildren();

    const filter = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    chats.forEach(c => {
        const title = String(c.title || "Neuer Chat");

        const match =
            title.toLowerCase().includes(filter) ||
            c.messages.some(m =>
                String(m.content || "").toLowerCase().includes(filter)
            );

        if (filter && !match) return;

        const row = document.createElement("div");
        row.className = "history-row";

        const open = document.createElement("button");

        open.className = "history-item";
        open.textContent = title;
        open.title = title;

        if (c.id === activeChatId) {
            open.classList.add("active");
        }

        open.addEventListener("click", () => {
            if (isSending) return;

            activeChatId = c.id;

            renderHistory();
            renderChat();
        });

        const actions = document.createElement("div");
        actions.className = "history-actions";

        const rename = document.createElement("button");

        rename.className = "history-action";
        rename.type = "button";
        rename.title = "Chat umbenennen";
        rename.setAttribute("aria-label", "Chat umbenennen");
        rename.textContent = "✎";

        rename.addEventListener("click", event => {
            event.stopPropagation();
            renameChat(c.id);
        });

        const remove = document.createElement("button");

        remove.className = "history-action";
        remove.type = "button";
        remove.title = "Chat löschen";
        remove.setAttribute("aria-label", "Chat löschen");
        remove.textContent = "×";

        remove.addEventListener("click", event => {
            event.stopPropagation();
            deleteChat(c.id);
        });

        actions.append(rename, remove);
        row.append(open, actions);
        chatHistory.appendChild(row);
    });
}

function isResearchRequest(text) {
    return /\b(recherchiere|recherchier|recherche|im internet|online suchen|suche im web|aktuelle informationen|aktuelle nachrichten|news|quellen|websuche|internetrecherche|recherchieren|heute|aktuell)\b/i.test(text);
}

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || isSending) return;

    if (!activeChatId) {
        createChat();
    }

    const current = getActiveChat();

    if (!current) return;

    isSending = true;
    sendButton.disabled = true;

    current.messages.push({
        role: "user",
        content: text
    });

    if (current.title === "Neuer Chat") {
        current.title = text.length > 36
            ? text.slice(0, 36) + "…"
            : text;
    }

    messageInput.value = "";
    messageInput.style.height = "auto";

    saveChats();
    renderHistory();
    renderChat();

    const loading = renderMessage("FoxAI denkt nach …", "ai");

    try {
        const researchEnabled =
            pref("foxai_research_enabled", "true") !== "false";

        const requestMessages = current.messages.slice(-40);

        const instructions = pref("foxai_instructions").trim();

        if (instructions) {
            requestMessages.unshift({
                role: "system",
                content: "Zusätzliche Nutzeranweisungen für FoxAI: " + instructions
            });
        }

        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: requestMessages,
                search: researchEnabled && isResearchRequest(text)
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error("Ungültige Serverantwort.");
        }

        if (!response.ok) {
            throw new Error(data.error || `Serverfehler ${response.status}`);
        }

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error("Keine Antwort vom KI-Server erhalten.");
        }

        loading.remove();

        const answer = {
            role: "assistant",
            content: data.reply,
            searched: data.searched === true,
            sources: Array.isArray(data.sources)
                ? data.sources
                : []
        };

        current.messages.push(answer);

        saveChats();

        renderMessage(answer.content, "ai");
        renderAssistantExtras(answer);

    } catch (error) {
        loading.textContent = "FoxAI-Fehler: " + error.message;
        console.error("FoxAI Fehler:", error);
    } finally {
        isSending = false;
        sendButton.disabled = false;
        messageInput.focus();
    }
}

function downloadChats() {
    const blob = new Blob(
        [JSON.stringify(chats, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "FoxAI-Chats.json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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

                ${sections.map(([id, name], i) => `
                    <button class="settings-nav ${i === 0 ? "active" : ""}"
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
            <p>Grundeinstellungen von FoxAI.</p>

            <label for="foxai-font-size">Schriftgröße</label>
            <select id="foxai-font-size">
                <option value="13px">Klein</option>
                <option value="14px">Normal</option>
                <option value="16px">Groß</option>
                <option value="18px">Sehr groß</option>
            </select>

            <label for="foxai-enter-mode">Nachricht senden mit</label>
            <select id="foxai-enter-mode">
                <option value="enter">Enter</option>
                <option value="ctrl">Strg + Enter</option>
            </select>
        `,

        personalization: `
            <h2>Personalisierung</h2>
            <p>Lege fest, wie FoxAI antworten soll.</p>

            <label for="foxai-username">Dein Anzeigename</label>
            <input id="foxai-username" placeholder="Name">

            <label for="foxai-instructions">Individuelle Anweisungen</label>
            <textarea id="foxai-instructions" rows="5"
                placeholder="Zum Beispiel: Antworte kurz und auf Deutsch."></textarea>

            <p class="settings-note">
                Individuelle Anweisungen werden bei Chat-Anfragen mitgesendet.
            </p>
        `,

        ai: `
            <h2>KI</h2>
            <p>Informationen zum verwendeten Modell.</p>

            <div class="settings-info">
                <strong>Modell</strong>
                <span>Qwen über Groq</span>
            </div>

            <p class="settings-note">
                Modellwechsel ist aktuell nicht eingerichtet.
            </p>
        `,

        research: `
            <h2>Internet & Recherche</h2>
            <p>Steuere die Websuche von FoxAI.</p>

            <label class="settings-switch">
                <input type="checkbox" id="foxai-research-enabled">
                Internetrecherche aktivieren
            </label>

            <p class="settings-note">
                Bei Recherche-Anfragen wird Exa verwendet.
            </p>
        `,

        privacy: `
            <h2>Datenschutz</h2>
            <p>Deine Chats werden im Browser gespeichert.</p>

            <button id="foxai-export">Chats exportieren</button>

            <button id="foxai-delete-chats" class="danger-button">
                Alle Chats löschen
            </button>
        `,

        chats: `
            <h2>Chats</h2>
            <p>Chatverwaltung</p>

            <div class="settings-info">
                <strong>${chats.length} Chats</strong>
                <span>Im lokalen Browser gespeichert</span>
            </div>

            <p class="settings-note">
                Einzelne Chats lassen sich in der Seitenleiste umbenennen oder löschen.
            </p>
        `,

        account: `
            <h2>Konto</h2>
            <p>Lokale Benutzeranzeige.</p>

            <label for="foxai-account-name">Anzeigename</label>
            <input id="foxai-account-name" placeholder="Benutzer">

            <p class="settings-note">
                FoxAI besitzt derzeit kein Online-Konto.
                Dieser Name wird nur in diesem Browser gespeichert.
            </p>
        `,

        about: `
            <h2>Über FoxAI</h2>

            <div class="settings-info">
                <strong>FoxAI</strong>
                <span>Ein Produkt von Byteon</span>
            </div>

            <p>Dein KI-Assistent.</p>

            <a href="https://github.com/byteon-droid/FoxAI"
               target="_blank" rel="noopener">
                GitHub-Projekt öffnen
            </a>
        `
    };

    function showPage(id) {
        content.innerHTML = pages[id] || pages.general;

        dialog.querySelectorAll(".settings-nav").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.section === id
            );
        });

        if (id === "general") {
            const font = content.querySelector("#foxai-font-size");
            const enter = content.querySelector("#foxai-enter-mode");

            font.value = pref("foxai_font_size", "14px");
            enter.value = pref("foxai_enter_mode", "enter");

            font.onchange = () => {
                localStorage.setItem("foxai_font_size", font.value);

                document.documentElement.style.setProperty(
                    "--font-size",
                    font.value
                );
            };

            enter.onchange = () => {
                localStorage.setItem("foxai_enter_mode", enter.value);
            };
        }

        if (id === "personalization") {
            const name = content.querySelector("#foxai-username");
            const instructions = content.querySelector("#foxai-instructions");

            name.value = pref("foxai_username");
            instructions.value = pref("foxai_instructions");

            name.onchange = () => {
                localStorage.setItem("foxai_username", name.value.trim());
            };

            instructions.onchange = () => {
                localStorage.setItem(
                    "foxai_instructions",
                    instructions.value.trim()
                );
            };
        }

        if (id === "research") {
            const toggle = content.querySelector("#foxai-research-enabled");

            toggle.checked =
                pref("foxai_research_enabled", "true") !== "false";

            toggle.onchange = () => {
                localStorage.setItem(
                    "foxai_research_enabled",
                    String(toggle.checked)
                );
            };
        }

        if (id === "privacy") {
            content.querySelector("#foxai-export").onclick = downloadChats;

            content.querySelector("#foxai-delete-chats").onclick = () => {
                if (isSending) {
                    alert("Bitte warte, bis FoxAI fertig ist.");
                    return;
                }

                if (!confirm("Wirklich alle Chats löschen?")) return;

                chats = [];
                activeChatId = null;

                saveChats();
                createChat();
                dialog.close();
            };
        }

        if (id === "account") {
            const field = content.querySelector("#foxai-account-name");

            field.value = pref("foxai_username");

            field.onchange = () => {
                localStorage.setItem("foxai_username", field.value.trim());
            };
        }
    }

    dialog.querySelectorAll(".settings-nav").forEach(button => {
        button.addEventListener("click", () => {
            showPage(button.dataset.section);
        });
    });

    dialog.querySelector(".settings-close").onclick = () => dialog.close();

    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();
    });

    showPage("general");
}

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    const mode = pref("foxai_enter_mode", "enter");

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

if (chats.length) {
    activeChatId = chats[0].id;

    renderHistory();
    renderChat();
} else {
    createChat();
}
