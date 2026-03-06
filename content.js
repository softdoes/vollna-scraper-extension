chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "scrape") {
    scrapeAndSubmit().then(sendResponse);
    return true;
  }
});

async function scrapeAndSubmit() {
  const { lastSeenTimestamp } = await chrome.storage.local.get("lastSeenTimestamp");

  const jobs = scrapeJobs();

  if (jobs.length === 0) {
    return { scraped: 0, submitted: 0 };
  }

  // Filter to only jobs newer than lastSeenTimestamp
  const newJobs = lastSeenTimestamp
    ? jobs.filter((j) => new Date(j.publishedAt) > new Date(lastSeenTimestamp))
    : jobs;

  if (newJobs.length === 0) {
    return { scraped: jobs.length, submitted: 0 };
  }

  // Submit via background service worker
  const result = await chrome.runtime.sendMessage({
    action: "submitJobs",
    jobs: newJobs,
  });

  // Update lastSeenTimestamp to the newest job in this batch
  const newest = newJobs.reduce((latest, job) =>
    new Date(job.publishedAt) > new Date(latest.publishedAt) ? job : latest
  );
  await chrome.storage.local.set({ lastSeenTimestamp: newest.publishedAt });

  return { scraped: jobs.length, submitted: newJobs.length, result };
}

function scrapeJobs() {
  const jobs = [];
  const buttons = document.querySelectorAll("button[data-project-context]");

  for (const button of buttons) {
    try {
      const contextRaw = button.getAttribute("data-project-context");
      const ciphertext = button.getAttribute("data-project-ciphertext");

      if (!contextRaw || !ciphertext) continue;

      const context = JSON.parse(contextRaw);

      // Find the sibling timestamp cell
      const row = button.closest("tr");
      const timeCell = row?.querySelector(".js-projects-table-time");
      const publishedAt = timeCell?.getAttribute("data-timestamp") || new Date().toISOString();

      jobs.push({
        title: context.title || "",
        description: context.description || "",
        budgetRaw: context.budgetRaw || {
          type: "not_specified",
          fixedAmount: null,
          hourlyMin: null,
          hourlyMax: null,
        },
        skills: context.skills || [],
        clientQuestions: context.clientQuestions || [],
        upworkId: ciphertext,
        upworkUrl: `https://www.upwork.com/jobs/${ciphertext}`,
        publishedAt: publishedAt,
      });
    } catch (err) {
      console.error("[SoftDoes] Failed to parse job row:", err);
    }
  }

  return jobs;
}
