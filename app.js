const form = document.getElementById("chatForm");
const input = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const welcome = document.getElementById("welcome");
const chatArea = document.getElementById("chatArea");
const history = [];

function showChat() {
  welcome.classList.add("hidden");
  chatArea.classList.remove("hidden");
}
function addMessage(role, content) {
  showChat();
  const row = document.createElement("div");
  row.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "YOU" : "M";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = content;
  row.append(avatar, bubble);
  chatArea.appendChild(row);
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  return bubble;
}
async function sendMessage(message) {
  const clean = message.trim();
  if (!clean) return;
  addMessage("user", clean);
  history.push({ role: "user", content: clean });
  input.value = "";
  input.style.height = "auto";
  sendButton.disabled = true;
  const replyBubble = addMessage("assistant", "MEHTA AI inafikiria...");
  replyBubble.classList.add("typing");
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: clean, history: history.slice(0, -1) })
    });
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }
    if (!response.ok) {
      throw new Error(data.error || `Seva haikujibu ipasavyo (HTTP ${response.status}). Tafadhali jaribu tena.`);
    }
    if (!data.reply) throw new Error("Samahani, sijapata jibu. Jaribu tena.");
    replyBubble.textContent = data.reply;
    history.push({ role: "assistant", content: data.reply });
  } catch (error) {
    replyBubble.textContent = error.message || "Kumetokea hitilafu. Jaribu tena.";
  } finally {
    replyBubble.classList.remove("typing");
    sendButton.disabled = false;
    input.focus();
  }
}
form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
});
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
  });
});
document.getElementById("newChat").addEventListener("click", resetChat);
document.getElementById("mobileNewChat").addEventListener("click", resetChat);
function resetChat() {
  history.length = 0;
  chatArea.replaceChildren();
  chatArea.classList.add("hidden");
  welcome.classList.remove("hidden");
  input.value = "";
  input.focus();
}
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
