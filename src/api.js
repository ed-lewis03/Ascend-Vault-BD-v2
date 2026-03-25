/**
 * Ascend Vault API client — full feature set.
 */

const BASE = "/api/vault";

let _token = localStorage.getItem("vault-token") || null;

export function setToken(t) { _token = t; if (t) localStorage.setItem("vault-token", t); else localStorage.removeItem("vault-token"); }
export function getToken() { return _token; }

async function request(path, opts = {}) {
  const headers = { "Content-Type": "application/json", ...opts.headers };
  if (_token) headers["Authorization"] = `Bearer ${_token}`;
  // Remove Content-Type for FormData (browser sets it with boundary)
  if (opts.body instanceof FormData) delete headers["Content-Type"];

  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (opts.method === "DELETE" && res.status === 204) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

// ── Auth ────────────────────────────────────────────────────────
export const auth = {
  register: (username, password) =>
    request("/auth/register", { method: "POST", body: JSON.stringify({ username, password }) }),
  login: (username, password) =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }),
  me: () => request("/auth/me"),
};

// ── Entries ──────────────────────────────────────────────────────
export const entries = {
  list: (search) => request(`/entries${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  get: (id) => request(`/entries/${id}`),
  create: (key, value, tags, documentSource) =>
    request("/entries", {
      method: "POST",
      body: JSON.stringify({ key, value, tags, document_source: documentSource || null }),
    }),
  update: (id, value, tags) =>
    request(`/entries/${id}`, {
      method: "PUT",
      body: JSON.stringify({ value, tags }),
    }),
  delete: (id) => request(`/entries/${id}`, { method: "DELETE" }),
  searchSemantic: (q, topK = 10) =>
    request(`/entries/search/semantic?q=${encodeURIComponent(q)}&top_k=${topK}`),

  // Upload
  upload: (file, key, tags) => {
    const fd = new FormData();
    fd.append("file", file);
    if (key) fd.append("key", key);
    if (tags) fd.append("tags", tags);
    return request("/entries/upload", { method: "POST", body: fd });
  },

  // Versioning
  versions: (id) => request(`/entries/${id}/versions`),
  getVersion: (id, ver) => request(`/entries/${id}/versions/${ver}`),
  revert: (id, ver) => request(`/entries/${id}/revert/${ver}`, { method: "POST" }),

  // Bulk
  bulkDelete: (ids) => request("/entries/bulk/delete", { method: "POST", body: JSON.stringify({ entry_ids: ids }) }),
  bulkTag: (ids, addTags, removeTags) =>
    request("/entries/bulk/tag", { method: "POST", body: JSON.stringify({ entry_ids: ids, add_tags: addTags, remove_tags: removeTags }) }),

  // Export
  exportJson: (ids) => `${BASE}/entries/export/json${ids ? `?entry_ids=${ids.join(",")}` : ""}`,
  exportCsv: (ids) => `${BASE}/entries/export/csv${ids ? `?entry_ids=${ids.join(",")}` : ""}`,
};

// ── Pins ────────────────────────────────────────────────────────
export const pins = {
  list: () => request("/pins"),
  pin: (entryId) => request(`/pins/${entryId}`, { method: "POST" }),
  unpin: (entryId) => request(`/pins/${entryId}`, { method: "DELETE" }),
};

// ── Chat ────────────────────────────────────────────────────────
export const chat = {
  send: (text, sessionId) =>
    request("/ace/chat", {
      method: "POST",
      body: JSON.stringify({ text, session_id: sessionId || null }),
    }),
  sendStream: (text, sessionId, onText, onDone, onError) => {
    const body = JSON.stringify({ text, session_id: sessionId || null });
    const headers = { "Content-Type": "application/json" };
    if (_token) headers["Authorization"] = `Bearer ${_token}`;

    fetch(`${BASE}/ace/chat/stream`, { method: "POST", headers, body })
      .then(res => {
        if (!res.ok) throw new Error(`API ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let sid = sessionId;

        function read() {
          reader.read().then(({ done, value }) => {
            if (done) { onDone(sid); return; }
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6).replace(/\\n/g, '\n');
                // Try to detect event type from previous line
                onText(data);
              } else if (line.startsWith("event: start")) {
                // Next data line has session_id
              } else if (line.startsWith("event: done")) {
                // Stream complete
              } else if (line.startsWith("event: text")) {
                // Next data line is text chunk
              } else if (line.startsWith("event: error")) {
                // Next data line is error
              }
            }
            read();
          });
        }
        read();
      })
      .catch(onError);
  },
  sessions: () => request("/chat/sessions"),
  messages: (sessionId) => request(`/chat/sessions/${sessionId}/messages`),
  deleteSession: (sessionId) => request(`/chat/sessions/${sessionId}`, { method: "DELETE" }),
};

// ── GitHub ──────────────────────────────────────────────────────
export const github = {
  listRepos: () => request("/github/repos"),
  connect: (owner, repo, pat) =>
    request("/github/repos", { method: "POST", body: JSON.stringify({ owner, repo, pat }) }),
  disconnect: (repoId) => request(`/github/repos/${repoId}`, { method: "DELETE" }),
  browseTree: (repoId, path = "") =>
    request(`/github/repos/${repoId}/tree?path=${encodeURIComponent(path)}`),
  getFile: (repoId, path) =>
    request(`/github/repos/${repoId}/file?path=${encodeURIComponent(path)}`),
  importFile: (repoId, path, key, tags) =>
    request(`/github/repos/${repoId}/import`, { method: "POST", body: JSON.stringify({ path, key: key || null, tags: tags || [] }) }),
  sync: (repoId) =>
    request(`/github/repos/${repoId}/sync`, { method: "POST" }),
};

// ── Events ──────────────────────────────────────────────────────
export const events = {
  list: (type, limit = 50) =>
    request(`/events?limit=${limit}${type ? `&event_type=${encodeURIComponent(type)}` : ""}`),
};
