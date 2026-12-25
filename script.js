
const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const chatHistory = document.getElementById("chat-history");
const settingsButton =
    document.getElementById("settings-button") ||
    document.getElementById("settings");
const searchInput = document.getElementById("chat-search");

if (!chat || !messageInput || !sendButton || !newChatButton || !chatHistory) {
    throw new Error("FoxAI: Ein benötigtes HTML-Element wurde nicht gefunden.");
}

let chats = [];
let activeChatId = null;
let isSending = false;

try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    chats = Array.isArray(saved)
        ? saved.filter(c => c && c.id && Array.isArray(c.messages))
        : [];
} catch {
    chats = [];
}

function saveChats() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    } catch (error) {
        console.error("Speichern fehlgeschlagen:", error);
    }
}

function getActiveChat() {
    return chats.find(c => c.id === activeChatId);
}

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

function renderMessage(content, sender) {
    const message = document.createElement("div");

    message.className = sender === "user"
        ? "message user-message"
        : "message ai-message";

    if (sender === "ai" && window.marked && window.DOMPurify) {
        message.innerHTML = DOMPurify.sanitize(
            marked.parse(String(content), {
                gfm: true,
                breaks: true
            })
        );
    } else {
        message.textContent = String(content);
    }

    chat.appendChild(message);
    chat.scrollTop = chat.scrollHeight;

    return message;
}

function renderAssistantExtras(data) {
    if (!data) return;

    if (data.searched) {
        const status = document.createElement("div");
        status.className = "research-status";
        status.textContent = "Im Internet recherchiert";
        chat.appendChild(status);
    }

    if (!Array.isArray(data.sources) || !data.sources.length) return;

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
            // Ungültige Quellen ignorieren
        }
    });

    if (list.children.length) {
        section.append(heading, list);
        chat.appendChild(section);
    }

    chat.scrollTop = chat.scrollHeight;
}

function renderChat() {
    const currentChat = getActiveChat();
    chat.replaceChildren();

    if (!currentChat || !currentChat.messages.length) {
        const welcome = document.createElement("div");
        welcome.className = "welcome";

        welcome.innerHTML = `
            <div class="welcome-icon">F</div>
            <h1>Was kann ich für dich tun?</h1>
            <p>Ich bin FoxAI. Ich unterstütze dich bei Fragen,
            Ideen, Wissen und Projekten.</p>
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

function renderHistory() {
    chatHistory.replaceChildren();

    const filter = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    chats.forEach(currentChat => {
        if (filter && !currentChat.title.toLowerCase().includes(filter)) {
            return;
        }

        const button = document.createElement("button");
        button.className = "history-item";
        button.textContent = currentChat.title;
        button.title = currentChat.title;

        if (currentChat.id === activeChatId) {
            button.classList.add("active");
        }

        button.addEventListener("click", () => {
            activeChatId = currentChat.id;
            renderHistory();
            renderChat();
        });

        chatHistory.appendChild(button);
    });
}

function isResearchRequest(text) {
    return /\b(recherchiere|recherchier|recherche|im internet|online suchen|suche im web|aktuelle informationen|aktuelle nachrichten|news|quellen|websuche)\b/i.test(text);
}

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || isSending) return;

    if (!activeChatId) createChat();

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

    const loading = renderMessage("FoxAI denkt nach …", "ai");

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
            throw new Error("Der Server hat keine gültige Antwort geliefert.");
        }

        if (!response.ok) {
            throw new Error(data.error || `Serverfehler ${response.status}`);
        }

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error("FoxAI hat keine Antwort erhalten.");
        }

        loading.remove();

        const assistantMessage = {
            role: "assistant",
            content: data.reply,
            searched: data.searched === true,
            sources: Array.isArray(data.sources) ? data.sources : []
        };

        currentChat.messages.push(assistantMessage);

        saveChats();
        renderMessage(assistantMessage.content, "ai");
        renderAssistantExtras(assistantMessage);

    } catch (error) {
        loading.textContent = "Fehler: " + error.message;
        console.error("FoxAI:", error);

    } finally {
        isSending = false;
        sendButton.disabled = false;
        messageInput.focus();
    }
}

function openSettings() {
    const existing = document.getElementById("foxai-settings-dialog");
    if (existing) {
        existing.showModal();
        return;
    }

    const dialog = document.createElement("dialog");
    dialog.id = "foxai-settings-dialog";

    dialog.innerHTML = `
        <div class="settings-content">
            <h2>Einstellungen</h2>
            <p>FoxAI-Einstellungen</p>
            <button type="button" id="clear-chats">Alle Chats löschen</button>
            <button type="button" id="close-settings">Schließen</button>
        </div>
    `;

    document.body.appendChild(dialog);

    dialog.querySelector("#close-settings").addEventListener("click", () => {
        dialog.close();
    });

    dialog.querySelector("#clear-chats").addEventListener("click", () => {
        if (!confirm("Möchtest du wirklich alle Chats löschen?")) return;

        chats = [];
        activeChatId = null;
        saveChats();
        createChat();
        dialog.close();
    });

    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();
    });

    dialog.showModal();
}

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height =
        Math.min(messageInput.scrollHeight, 180) + "px";
});

newChatButton.addEventListener("click", createChat);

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
