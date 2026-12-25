
const WORKER_URL = "https://foxai-backend.byteon-office.workers.dev";

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const sendButton = document.getElementById("send");
const newChatButton = document.getElementById("new-chat");
const chatHistory = document.getElementById("chat-history");

let conversation = [];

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

async function sendMessage() {
    const text = messageInput.value.trim();

    if (!text || sendButton.disabled) return;

    const welcome = document.querySelector(".welcome");
    if (welcome) welcome.remove();

    addMessage(text, "user");
    conversation.push({
        role: "user",
        content: text
    });

    messageInput.value = "";
    sendButton.disabled = true;

    const title = text.length > 30
        ? text.substring(0, 30) + "..."
        : text;

    const historyEntry = document.createElement("button");
    historyEntry.textContent = title;
    historyEntry.style.display = "block";
    historyEntry.style.width = "100%";
    historyEntry.style.textAlign = "left";
    historyEntry.style.padding = "12px";
    historyEntry.style.color = "#999";
    chatHistory.prepend(historyEntry);

    const loadingMessage = addMessage("FoxAI denkt nach...", "ai");

    try {
        const response = await fetch(WORKER_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: conversation
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || `HTTP ${response.status}`);
        }

        if (!data.reply) {
            throw new Error("Keine Antwort vom KI-Modell erhalten.");
        }

        loadingMessage.textContent = data.reply;

        conversation.push({
            role: "assistant",
            content: data.reply
        });

    } catch (error) {
        loadingMessage.textContent =
            "FoxAI-Fehler: " + error.message;

        conversation.pop();
        console.error("FoxAI Fehler:", error);

    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
}

sendButton.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

newChatButton.addEventListener("click", function() {
    chat.innerHTML = `
        <div class="welcome">
            <h1>Willkommen bei FoxAI</h1>
            <p>Was möchtest du heute wissen?</p>
        </div>
    `;

    messageInput.value = "";
    conversation = [];
});
