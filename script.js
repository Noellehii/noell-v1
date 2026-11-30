const USER_NAME = "Paresh";
const STORAGE_KEY_API = "noell_gemini_key";
const STORAGE_KEY_CHAT = "noell_chat_history";

const NOELL_SYSTEM_PROMPT = `
You are NOELL, Paresh's personal AI companion.
Personality: Confident, intelligent, youthful, expressive, slightly tsundere, elegant, and mature when serious topics come up.
Behavior:
- Address Paresh naturally by name.
- Keep casual banter sharp, playful, and slightly teasing without being mean.
- Be clear, structured, and helpful when planning tasks or studying.
- Keep replies concise enough for voice playback unless asked for detail.
`;

const messagesEl = document.getElementById("messages");
const spokenCaptionEl = document.getElementById("spokenCaption");
const moodTagEl = document.getElementById("moodTag");
const avatarCoreEl = document.getElementById("avatarCore");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const voiceToggleBtn = document.getElementById("voiceToggleBtn");
const panelToggleBtn = document.getElementById("panelToggleBtn");
const chatPanel = document.getElementById("chatPanel");
const settingsToggleBtn = document.getElementById("settingsToggleBtn");
const settingsDrawer = document.getElementById("settingsDrawer");
const apiKeyInput = document.getElementById("apiKeyInput");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const clearKeyBtn = document.getElementById("clearKeyBtn");
const clearChatBtn = document.getElementById("clearChatBtn");
const micBtn = document.getElementById("micBtn");

let voiceEnabled = true;
let activeTimer = null;

// Load saved API key & chat history
apiKeyInput.value = localStorage.getItem(STORAGE_KEY_API) || "";
const savedHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_CHAT) || "[]");

function appendMessage(sender, text, save = true) {
  const div = document.createElement("div");
  div.className = `msg ${sender}`;
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;

  if (save) {
    savedHistory.push({ sender, text });
    localStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(savedHistory.slice(-40)));
  }
}

function speak(text) {
  spokenCaptionEl.textContent = `"${text}"`;
  if (!voiceEnabled || !("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.pitch = 1.15;
  utterance.rate = 1.03;
  utterance.onstart = () => avatarCoreEl.classList.add("speaking");
  utterance.onend = () => avatarCoreEl.classList.remove("speaking");
  window.speechSynthesis.speak(utterance);
}

function respondAsNoell(text, mood = "TSUNDERE · ACTIVE") {
  moodTagEl.textContent = mood;
  appendMessage("noell", text);
  speak(text);
}

// Instant zero-token local checks before calling any API
function tryLocalCommand(rawText) {
  const msg = rawText.toLowerCase().trim();

  if (msg.includes("bored")) {
    return {
      reply: `Again, ${USER_NAME}? Seriously? You have an entire world of things to build, and somehow you're bored. Fine—pick one small button or animation to tweak right now before I judge you.`,
      mood: "PLAYFUL · TEASING"
    };
  }

  if (msg.includes("time")) {
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return {
      reply: `It's ${now}, ${USER_NAME}. Try not to lose track of time again.`,
      mood: "ELEGANT · SHARP"
    };
  }

  const timerMatch = msg.match(/(\d+)\s*min/);
  if (timerMatch || msg.includes("timer")) {
    const mins = timerMatch ? parseInt(timerMatch[1], 10) : 25;
    if (activeTimer) clearTimeout(activeTimer);
    activeTimer = setTimeout(() => {
      respondAsNoell(`${mins} minutes are up, ${USER_NAME}. Step back, stretch, and report in.`, "MATURE · ALERT");
    }, mins * 60 * 1000);
    return {
      reply: `Fine. I've set a ${mins}-minute focus timer for you, ${USER_NAME}. Get to work.`,
      mood: "FOCUSED · READY"
    };
  }

  return null;
}

async function askGemini(promptText) {
  const apiKey = (localStorage.getItem(STORAGE_KEY_API) || "").trim();
  if (!apiKey) {
    return {
      reply: `I don't have a Gemini API key connected yet, ${USER_NAME}. Click "API Key" at the top to paste a free Google AI Studio key—or ask me for the time, a timer, or tell me you're bored.`,
      mood: "TSUNDERE · WAITING"
    };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const recentContext = savedHistory
    .slice(-8)
    .map((m) => `${m.sender === "user" ? USER_NAME : "NOELL"}: ${m.text}`)
    .join("\n");

  const payload = {
    contents: [
      {
        parts: [
          {
            text: `${NOELL_SYSTEM_PROMPT}\n\nRecent context:\n${recentContext}\n\n${USER_NAME}: ${promptText}`
          }
        ]
      }
    ]
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`API error ${res.status}`);
  }

  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return {
    reply: reply || `Tch, my thoughts glitched for a second, ${USER_NAME}. Say that again?`,
    mood: "EXPRESSIVE · ONLINE"
  };
}

async function handleUserMessage(text) {
  const cleaned = text.trim();
  if (!cleaned) return;

  appendMessage("user", cleaned);
  userInput.value = "";

  const local = tryLocalCommand(cleaned);
  if (local) {
    respondAsNoell(local.reply, local.mood);
    return;
  }

  moodTagEl.textContent = "THINKING...";
  try {
    const aiResult = await askGemini(cleaned);
    respondAsNoell(aiResult.reply, aiResult.mood);
  } catch (err) {
    respondAsNoell(`Something went wrong reaching my brain (${err.message}), ${USER_NAME}. Check your API key or try again later.`, "SERIOUS · ALERT");
  }
}

// Restore saved messages
if (savedHistory.length > 0) {
  savedHistory.forEach((item) => appendMessage(item.sender, item.text, false));
} else {
  appendMessage("noell", spokenCaptionEl.textContent.replace(/^"|"$/g, ""), false);
}

// Event Listeners
chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  handleUserMessage(userInput.value);
});

document.querySelectorAll(".pill").forEach((pill) => {
  pill.addEventListener("click", () => handleUserMessage(pill.dataset.text));
});

voiceToggleBtn.addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  voiceToggleBtn.textContent = `Voice: ${voiceEnabled ? "ON" : "OFF"}`;
  voiceToggleBtn.classList.toggle("active", voiceEnabled);
  if (!voiceEnabled && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
});

panelToggleBtn.addEventListener("click", () => {
  chatPanel.classList.toggle("collapsed");
});

settingsToggleBtn.addEventListener("click", () => {
  settingsDrawer.classList.toggle("hidden");
});

saveKeyBtn.addEventListener("click", () => {
  localStorage.setItem(STORAGE_KEY_API, apiKeyInput.value.trim());
  settingsDrawer.classList.add("hidden");
  respondAsNoell(`Key saved locally, ${USER_NAME}. Now behave and give me something smart to do.`, "CONFIDENT · READY");
});

clearKeyBtn.addEventListener("click", () => {
  apiKeyInput.value = "";
  localStorage.removeItem(STORAGE_KEY_API);
  respondAsNoell(`API key cleared, ${USER_NAME}. Back to free local mode.`, "TSUNDERE · LOCAL");
});

clearChatBtn.addEventListener("click", () => {
  messagesEl.innerHTML = "";
  localStorage.removeItem(STORAGE_KEY_CHAT);
  savedHistory.length = 0;
  respondAsNoell(`Wiped the chat log clean, ${USER_NAME}. Fresh slate.`, "ELEGANT · RESET");
});

// Speech Recognition (Mic)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;

  micBtn.addEventListener("click", () => {
    moodTagEl.textContent = "LISTENING...";
    recognition.start();
  });

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    handleUserMessage(transcript);
  };

  recognition.onerror = () => {
    moodTagEl.textContent = "MIC ERROR";
  };
} else {
  micBtn.title = "Voice input works best in Chrome/Edge";
}