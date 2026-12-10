const tokenInput = document.querySelector("#token");
const statusEl = document.querySelector("#status");
chrome.storage.local.get(["token"], ({ token }) => { if (token) tokenInput.value = token; });
document.querySelector("#save").addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  if (!token) { statusEl.textContent = "Paste the local hub token first."; return; }
  await chrome.storage.local.set({ token });
  statusEl.textContent = "Token saved in this browser profile.";
});
document.querySelector("#capture").addEventListener("click", async () => {
  const { token } = await chrome.storage.local.get(["token"]);
  if (!token) { statusEl.textContent = "Save the local hub token first."; return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https:\/\/(gemini\.google\.com|chatgpt\.com|claude\.ai)\//.test(tab.url)) { statusEl.textContent = "Open a supported AI chat page first."; return; }
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => {
      const main = document.querySelector("main,[role=main]");
      const text = (main?.innerText || window.getSelection()?.toString() || "").trim();
      return { title: document.title, url: location.href, text: text.slice(-120000) };
    } });
    if (!result.text) throw new Error("No conversation text found. Select text on the page and try again.");
    const response = await fetch("http://127.0.0.1:43191/api/context", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ source: "browser", title: result.title, url: result.url, content: result.text }) });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Hub returned ${response.status}`);
    statusEl.textContent = `Captured ${result.text.length.toLocaleString()} characters for connected agents.`;
  } catch (error) { statusEl.textContent = error instanceof Error ? error.message : "Capture failed."; }
});
