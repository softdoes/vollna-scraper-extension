const connectionStatus = document.getElementById("connectionStatus");
const lastPoll = document.getElementById("lastPoll");
const jobsSent = document.getElementById("jobsSent");
const scrapeBtn = document.getElementById("scrapeBtn");
const saveBtn = document.getElementById("saveBtn");
const edgeFunctionUrlInput = document.getElementById("edgeFunctionUrl");
const openaiKeyInput = document.getElementById("openaiKey");
const supabaseAnonKeyInput = document.getElementById("supabaseAnonKey");
const toast = document.getElementById("toast");

// Load current state
chrome.storage.local.get(["edgeFunctionUrl", "openaiKey", "supabaseAnonKey"], (data) => {
  edgeFunctionUrlInput.value = data.edgeFunctionUrl || "";
  openaiKeyInput.value = data.openaiKey || "";
  supabaseAnonKeyInput.value = data.supabaseAnonKey || "";
});

chrome.runtime.sendMessage({ action: "getStatus" }, (status) => {
  if (chrome.runtime.lastError) return;

  if (status.configured) {
    connectionStatus.textContent = "Connected";
    connectionStatus.classList.add("ok");
  } else {
    connectionStatus.textContent = "Not configured";
    connectionStatus.classList.add("missing");
  }

  jobsSent.textContent = status.sessionJobCount || 0;

  if (status.lastPollTime) {
    const d = new Date(status.lastPollTime);
    lastPoll.textContent = d.toLocaleTimeString();
  } else {
    lastPoll.textContent = "Never";
  }
});

scrapeBtn.addEventListener("click", () => {
  scrapeBtn.textContent = "Scraping...";
  scrapeBtn.disabled = true;

  chrome.runtime.sendMessage({ action: "manualScrape" }, () => {
    setTimeout(() => {
      scrapeBtn.textContent = "Scrape Now";
      scrapeBtn.disabled = false;
      // Refresh status
      chrome.runtime.sendMessage({ action: "getStatus" }, (status) => {
        if (chrome.runtime.lastError) return;
        jobsSent.textContent = status.sessionJobCount || 0;
        if (status.lastPollTime) {
          lastPoll.textContent = new Date(status.lastPollTime).toLocaleTimeString();
        }
      });
    }, 3000);
  });
});

saveBtn.addEventListener("click", () => {
  const url = edgeFunctionUrlInput.value.trim();
  const key = openaiKeyInput.value.trim();
  const anonKey = supabaseAnonKeyInput.value.trim();

  if (!url || !key || !anonKey) {
    showToast("All fields are required.", "error");
    return;
  }

  chrome.storage.local.set({ edgeFunctionUrl: url, openaiKey: key, supabaseAnonKey: anonKey }, () => {
    showToast("Settings saved.", "success");
    connectionStatus.textContent = "Connected";
    connectionStatus.className = "status-value ok";
  });
});

function showToast(msg, type) {
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  setTimeout(() => {
    toast.className = "toast";
  }, 3000);
}
