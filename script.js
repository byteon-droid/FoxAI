
const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const chatHistory = document.getElementById("chat-history");

let chats = [];

try {
    chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(chats)) chats = [];
} catch {
    chats = [];
}

let activeChatId = null;

function saveChats() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function getActiveChat() {
    return chats.find(c => c.id === activeChatId);
}

function createChat() {
    const newChat = {
        id: Date.now().toString(),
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

function renderMessage(text, sender) {
    const message = document.createElement("div");

    message.className = sender === "user"
        ? "message user-message"
        : "message ai-message";

    if (
        sender === "ai" &&
        window.marked &&
        window.DOMPurify
    ) {
        const html = marked.parse(text, {
            gfm: true,
            breaks: true
        });

        message.innerHTML = DOMPurify.sanitize(html);
    } else {
        message.textContent = text;
    }

    chat.appendChild(message);
    chat.scrollTop = chat.scrollHeight;

    return message;
}

function renderChat() {
    const currentChat = getActiveChat();

    chat.innerHTML = "";

    if (!currentChat || currentChat.messages.length === 0) {
        chat.innerHTML = `
            <div class="welcome">
                <div class="welcome-icon">F</div>
                <div class="eyebrow">DEIN KI-ASSISTENT</div>
                <h1>Was kann ich für dich tun?</h1>
                <p>
                    Ich bin FoxAI. Ich unterstütze dich bei Fragen,
                    Ideen, Wissen und Projekten.
                </p>
                <div class="welcome-credit">
                    Entwickelt von <strong>Byteon</strong>
                </div>
            </div>
        `;
        return;
    }

    currentChat.messages.forEach(message => {
        renderMessage(
            message.content,
            message.role === "user" ? "user" : "ai"
        );
    });
}

function renderHistory() {
    chatHistory.innerHTML = "";

    chats.forEach(currentChat => {
        const button = document.createElement("button");

        button.textContent = currentChat.title;
        button.title = currentChat.title;

        if (currentChat.id === activeChatId) {
            button.style.background = "#303030";
            button.style.color = "#fff";
        }

        button.addEventListener("click", () => {
            activeChatId = currentChat.id;
            renderHistory();
            renderChat();
        });

        chatHistory.appendChild(button);
    });
}

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || sendButton.disabled) return;

    if (!activeChatId) {
        createChat();
    }

    const currentChat = getActiveChat();

    if (!currentChat) return;

    const welcome = document.querySelector(".welcome");
    if (welcome) welcome.remove();

    currentChat.messages.push({
        role: "user",
        content: text
    });

    if (currentChat.title === "Neuer Chat") {
        currentChat.title = text.length > 32
            ? text.substring(0, 32) + "..."
            : text;
    }

    saveChats();
    renderHistory();

    renderMessage(text, "user");

    messageInput.value = "";
    messageInput.style.height = "auto";
    sendButton.disabled = true;

    const loadingMessage = renderMessage(
        "FoxAI denkt nach...",
        "ai"
    );

    try {
        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: currentChat.messages
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || `HTTP ${response.status}`);
        }

        if (!data.reply) {
            throw new Error("Keine Antwort erhalten.");
        }

        const html = window.marked
            ? marked.parse(data.reply, {
                gfm: true,
                breaks: true
            })
            : null;

        loadingMessage.innerHTML = "";

        if (html && window.DOMPurify) {
            loadingMessage.innerHTML = DOMPurify.sanitize(html);
        } else {
            loadingMessage.textContent = data.reply;
        }

        currentChat.messages.push({
            role: "assistant",
            content: data.reply
        });

        saveChats();

    } catch (error) {
        loadingMessage.textContent =
            "FoxAI-Fehler: " + error.message;

        console.error("FoxAI Fehler:", error);

    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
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

const settingsButton = document.getElementById("settings-button");

if (settingsButton) {
    settingsButton.addEventListener("click", () => {
        alert("FoxAI-Einstellungen sind noch in Entwicklung.");
    });
}

// Gespeicherte Gespräche laden
if (chats.length > 0) {
    activeChatId = chats[0].id;
    renderHistory();
    renderChat();
} else {
    createChat();
}
