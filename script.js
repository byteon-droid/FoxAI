
const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";
const STORAGE_KEY = "foxai_chats";

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const chatHistory = document.getElementById("chat-history");

let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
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
}

function addMessage(text, sender) {
    const message = document.createElement("div");

    message.style.maxWidth = "800px";
    message.style.margin = "20px auto";
    message.style.padding = "15px 20px";
    message.style.borderRadius = "14px";
    message.style.whiteSpace = "pre-wrap";
    message.style.lineHeight = "1.6";

    if (sender === "user") {
        message.style.background = "#303030";
        message.style.marginLeft = "auto";
        message.style.width = "fit-content";
        message.style.maxWidth = "80%";
    } else {
        message.style.background = "transparent";
        message.style.color = "#f5f5f5";
    }

    message.textContent = text;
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
                <h1>Willkommen bei FoxAI</h1>
                <p>Was möchtest du heute wissen?</p>
            </div>
        `;
        return;
    }

    currentChat.messages.forEach(message => {
        addMessage(message.content, message.role === "user" ? "user" : "ai");
    });
}

function renderHistory() {
    chatHistory.innerHTML = "";

    chats.forEach(currentChat => {
        const button = document.createElement("button");

        button.textContent = currentChat.title;
        button.style.display = "block";
        button.style.width = "100%";
        button.style.textAlign = "left";
        button.style.padding = "12px";
        button.style.color = "#999";
        button.style.background = currentChat.id === activeChatId
            ? "#303030"
            : "transparent";
        button.style.border = "none";
        button.style.cursor = "pointer";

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

    const welcome = document.querySelector(".welcome");
    if (welcome) welcome.remove();

    currentChat.messages.push({
        role: "user",
        content: text
    });

    if (currentChat.title === "Neuer Chat") {
        currentChat.title = text.length > 30
            ? text.substring(0, 30) + "..."
            : text;
    }

    saveChats();
    renderHistory();

    addMessage(text, "user");
    messageInput.value = "";
    sendButton.disabled = true;

    const loadingMessage = addMessage("FoxAI denkt nach...", "ai");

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

        loadingMessage.textContent = data.reply;

        currentChat.messages.push({
            role: "assistant",
            content: data.reply
        });

        saveChats();

    } catch (error) {
        loadingMessage.textContent = "FoxAI-Fehler: " + error.message;

        currentChat.messages.pop();
        saveChats();

        console.error("FoxAI:", error);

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

newChatButton.addEventListener("click", createChat);

// Gespeicherte Gespräche beim Start laden
if (chats.length > 0) {
    activeChatId = chats[0].id;
    renderHistory();
    renderChat();
} else {
    createChat();
}
