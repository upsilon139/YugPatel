const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyt9-3yVI7drB7fD95_No81KIWd7rIwrESA69ZWzBUwcD7JKIKNJWw8EY2F61FGcAWASQ/exec";

// Cloud Storage is selected by default on load
let selectedMode = "storage";
let activeFolder = "folder1";
let credentials = { username: "", password: "" };
let chatTimer = null;

const btnModeStorage = document.getElementById("btn-mode-storage");
const btnModeChat = document.getElementById("btn-mode-chat");
const btnEnter = document.getElementById("btn-enter");
const btnLogout = document.getElementById("btn-logout");

const tabStorage = document.getElementById("tab-storage");
const tabChat = document.getElementById("tab-chat");

const authCard = document.getElementById("auth-card");
const workspace = document.getElementById("workspace");
const viewStorage = document.getElementById("view-storage");
const viewChat = document.getElementById("view-chat");
const statusMsg = document.getElementById("status-msg");

const fileInput = document.getElementById("file-input");
const btnUpload = document.getElementById("btn-upload");
const fileListEl = document.getElementById("file-list");

const chatMessagesEl = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");

function setMode(mode) {
  selectedMode = mode;
  btnModeStorage.classList.toggle("active", mode === "storage");
  btnModeChat.classList.toggle("active", mode === "chat");

  if (!workspace.classList.contains("hidden")) {
    switchWorkspaceTab(mode);
  }
}

function switchWorkspaceTab(mode) {
  selectedMode = mode;
  tabStorage.classList.toggle("active", mode === "storage");
  tabChat.classList.toggle("active", mode === "chat");
  btnModeStorage.classList.toggle("active", mode === "storage");
  btnModeChat.classList.toggle("active", mode === "chat");

  viewStorage.classList.toggle("hidden", mode !== "storage");
  viewChat.classList.toggle("hidden", mode !== "chat");

  clearInterval(chatTimer);
  if (mode === "storage") {
    loadFiles();
  } else {
    loadMessages();
    chatTimer = setInterval(loadMessages, 4000);
  }
}

btnModeStorage.addEventListener("click", () => setMode("storage"));
btnModeChat.addEventListener("click", () => setMode("chat"));
tabStorage.addEventListener("click", () => switchWorkspaceTab("storage"));
tabChat.addEventListener("click", () => switchWorkspaceTab("chat"));

document.querySelectorAll(".folder-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeFolder = btn.dataset.folder;
    document.querySelectorAll(".folder-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    loadFiles();
  });
});

async function apiPost(payload) {
  // text/plain avoids CORS preflight issues with Google Apps Script
  const res = await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      ...payload,
      username: credentials.username,
      password: credentials.password
    })
  });
  return res.json();
}

btnEnter.addEventListener("click", async () => {
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;

  if (!username || !password) {
    statusMsg.textContent = "Enter both Username and Password.";
    return;
  }

  credentials = { username, password };
  statusMsg.textContent = "Checking credentials...";

  try {
    const data = await apiPost({ action: "login" });
    if (!data.ok) {
      statusMsg.textContent = data.error || "Invalid credentials.";
      return;
    }

    statusMsg.textContent = "";
    authCard.classList.add("hidden");
    workspace.classList.remove("hidden");
    switchWorkspaceTab(selectedMode);
  } catch (err) {
    statusMsg.textContent = "Connection error: " + err.message;
  }
});

btnLogout.addEventListener("click", () => {
  clearInterval(chatTimer);
  credentials = { username: "", password: "" };
  document.getElementById("password").value = "";
  workspace.classList.add("hidden");
  authCard.classList.remove("hidden");
  statusMsg.textContent = "Locked.";
});

async function loadFiles() {
  fileListEl.innerHTML = "<li>Loading files...</li>";
  try {
    const data = await apiPost({ action: "listFiles", folderKey: activeFolder });
    if (!data.ok) {
      fileListEl.innerHTML = `<li>${data.error}</li>`;
      return;
    }
    if (!data.files.length) {
      fileListEl.innerHTML = "<li>No files in this storage folder yet.</li>";
      return;
    }
    fileListEl.innerHTML = data.files
      .map(
        (f) => `
        <li class="file-item">
          <span>${escapeHtml(f.name)}</span>
          <a href="${f.url}" target="_blank" rel="noopener noreferrer">Open</a>
        </li>`
      )
      .join("");
  } catch (err) {
    fileListEl.innerHTML = `<li>Error loading files: ${escapeHtml(err.message)}</li>`;
  }
}

btnUpload.addEventListener("click", async () => {
  const file = fileInput.files[0];
  if (!file) {
    statusMsg.textContent = "Choose a file first.";
    return;
  }

  statusMsg.textContent = "Uploading file...";
  const base64 = await fileToBase64(file);

  try {
    const data = await apiPost({
      action: "uploadFile",
      folderKey: activeFolder,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      base64Data: base64
    });

    if (!data.ok) {
      statusMsg.textContent = data.error || "Upload failed.";
      return;
    }

    fileInput.value = "";
    statusMsg.textContent = "Uploaded: " + file.name;
    loadFiles();
  } catch (err) {
    statusMsg.textContent = "Upload error: " + err.message;
  }
});

async function loadMessages() {
  try {
    const data = await apiPost({ action: "getMessages" });
    if (!data.ok) return;

    chatMessagesEl.innerHTML = data.messages
      .map(
        (m) => `
        <div class="msg-row">
          <div class="msg-meta"><strong>${escapeHtml(m.sender)}</strong> • ${escapeHtml(m.time)}</div>
          <div>${escapeHtml(m.text)}</div>
        </div>`
      )
      .join("");
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  } catch (err) {
    console.error("Chat poll error:", err);
  }
}

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;

  chatInput.value = "";
  const data = await apiPost({ action: "sendMessage", text });
  if (data.ok) {
    loadMessages();
  } else {
    statusMsg.textContent = data.error || "Could not send message.";
  }
});

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
                           }
