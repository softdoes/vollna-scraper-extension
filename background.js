const ALARM_NAME = "vollna-poll";
const POLL_INTERVAL_MINUTES = 10;

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: POLL_INTERVAL_MINUTES });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    triggerScrape();
  }
});

function triggerScrape() {
  chrome.tabs.query({ url: "https://www.vollna.com/dashboard/filter/*" }, (tabs) => {
    if (tabs.length > 0) {
      chrome.tabs.sendMessage(tabs[0].id, { action: "scrape" });
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "submitJobs") {
    handleJobSubmission(message.jobs).then(sendResponse);
    return true; // keep channel open for async response
  }

  if (message.action === "manualScrape") {
    triggerScrape();
    sendResponse({ ok: true });
    return false;
  }

  if (message.action === "getStatus") {
    chrome.storage.local.get(
      ["lastPollTime", "sessionJobCount", "edgeFunctionUrl", "openaiKey", "supabaseAnonKey"],
      (data) => {
        sendResponse({
          lastPollTime: data.lastPollTime || null,
          sessionJobCount: data.sessionJobCount || 0,
          configured: !!(data.edgeFunctionUrl && data.openaiKey && data.supabaseAnonKey),
        });
      }
    );
    return true;
  }
});

async function handleJobSubmission(jobs) {
  const { edgeFunctionUrl, openaiKey, supabaseAnonKey, sessionJobCount } =
    await chrome.storage.local.get(["edgeFunctionUrl", "openaiKey", "supabaseAnonKey", "sessionJobCount"]);

  if (!edgeFunctionUrl || !openaiKey || !supabaseAnonKey) {
    return { ok: false, error: "Edge Function URL, OpenAI key, or Supabase anon key not configured." };
  }

  let sent = 0;
  const errors = [];

  for (const job of jobs) {
    try {
      const res = await fetch(edgeFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseAnonKey}`,
          "x-openai-key": openaiKey,
        },
        body: JSON.stringify(job),
      });

      if (!res.ok) {
        const body = await res.text();
        errors.push(`${job.upworkId}: ${res.status} - ${body}`);
      } else {
        sent++;
      }
    } catch (err) {
      errors.push(`${job.upworkId}: ${err.message}`);
    }
  }

  const newCount = (sessionJobCount || 0) + sent;
  await chrome.storage.local.set({
    sessionJobCount: newCount,
    lastPollTime: new Date().toISOString(),
  });

  return { ok: errors.length === 0, sent, errors };
}
