import { useState, useEffect, useCallback, useRef } from "react";
import * as api from "./api.js";
import { setToken, getToken } from "./api.js";

// ── Helpers ──────────────────────────────────────────────────────
function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

// ── Icons ────────────────────────────────────────────────────────
const I = {
  Plus:()=><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><line x1="8" y1="3" x2="8" y2="13"/><line x1="3" y1="8" x2="13" y2="8"/></svg>,
  Send:()=><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2L7 9"/><path d="M14 2L9.5 14L7 9L2 6.5L14 2Z"/></svg>,
  Search:()=><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="7" cy="7" r="4.5"/><line x1="10.5" y1="10.5" x2="14" y2="14"/></svg>,
  Trash:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 4h10M5.5 4V3a1 1 0 011-1h3a1 1 0 011 1v1M6 7v4M10 7v4"/><path d="M4 4l.7 8.5a1 1 0 001 .9h4.6a1 1 0 001-.9L12 4"/></svg>,
  Db:()=><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4.03 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/></svg>,
  Bot:()=><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="8" width="18" height="12" rx="3"/><circle cx="9" cy="14" r="1.5" fill="currentColor"/><circle cx="15" cy="14" r="1.5" fill="currentColor"/><path d="M12 2v4"/><circle cx="12" cy="2" r="1.2" fill="currentColor"/></svg>,
  Tag:()=><svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M1 9.5V2.5A1.5 1.5 0 012.5 1h7L15 6.5 8.5 13z"/><circle cx="5" cy="5" r="1" fill="currentColor"/></svg>,
  Copy:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="5" y="5" width="9" height="9" rx="1.5"/><path d="M3 11V3a1.5 1.5 0 011.5-1.5H11"/></svg>,
  Pin:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M9.5 2.5L13.5 6.5L9 11L5 11L5 7L9.5 2.5Z"/><line x1="5" y1="11" x2="2" y2="14"/></svg>,
  Unpin:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M9.5 2.5L13.5 6.5L9 11L5 11L5 7L9.5 2.5Z"/><line x1="2" y1="2" x2="14" y2="14" strokeWidth="2" stroke="#e55"/></svg>,
  Eye:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2.5"/></svg>,
  Zap:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 1.5L3 9h4.5L6.5 14.5 13 7H8.5L9.5 1.5z"/></svg>,
  X:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="4" x2="12" y2="12"/><line x1="12" y1="4" x2="4" y2="12"/></svg>,
  Edit:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M11 2l3 3-8.5 8.5H2.5v-3L11 2z"/></svg>,
  At:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="8" cy="8" r="3"/><path d="M11 8v1.5a1.5 1.5 0 003 0V8a6 6 0 10-3.5 5.5"/></svg>,
  Arrow:()=><svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 8L8 2M8 2H3M8 2V7"/></svg>,
  GitHub:()=><svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>,
  Folder:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v8a1.5 1.5 0 001.5 1.5h9A1.5 1.5 0 0014 12V6.5A1.5 1.5 0 0012.5 5H8L6.5 3H3.5A1.5 1.5 0 002 4z"/></svg>,
  FileIcon:()=><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 1H4.5A1.5 1.5 0 003 2.5v11A1.5 1.5 0 004.5 15h7a1.5 1.5 0 001.5-1.5V5L9 1z"/><path d="M9 1v4h4"/></svg>,
  ChevRight:()=><svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 2L6.5 5L3.5 8"/></svg>,
  Back:()=><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 2L4 8l6 6"/></svg>,
};



// ── Styles ───────────────────────────────────────────────────────
const S = {
  label: { display:"block", fontSize:10, fontWeight:700, color:"var(--text-muted)", marginBottom:4, marginTop:12, letterSpacing:0.8, textTransform:"uppercase", fontFamily:"var(--font-display)" },
  input: { width:"100%", padding:"9px 11px", borderRadius:8, border:"1px solid var(--border)", background:"var(--bg-deep)", color:"var(--text)", fontSize:13, fontFamily:"var(--font-body)", outline:"none", boxSizing:"border-box" },
  btnP: { padding:"8px 16px", borderRadius:8, border:"none", background:"var(--accent)", color:"#fff", fontWeight:700, fontSize:12.5, cursor:"pointer", fontFamily:"var(--font-display)", display:"inline-flex", alignItems:"center", gap:5 },
  btnS: { padding:"8px 14px", borderRadius:8, border:"1px solid var(--border)", background:"transparent", color:"var(--text-secondary)", fontWeight:600, fontSize:12.5, cursor:"pointer", fontFamily:"var(--font-display)" },
  iconBtn: { display:"inline-flex", alignItems:"center", justifyContent:"center", padding:6, borderRadius:7, border:"1px solid var(--border)", background:"transparent", color:"var(--text-muted)", cursor:"pointer", transition:"all 0.12s" },
};

// ── Tag ──────────────────────────────────────────────────────────
function Tag({ tag }) {
  const h = [...tag].reduce((a,c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:3, padding:"1px 7px", borderRadius:20, fontSize:10, fontWeight:600, background:`hsla(${h},55%,50%,0.12)`, color:`hsl(${h},50%,45%)`, border:`1px solid hsla(${h},45%,50%,0.15)` }}>
      <I.Tag />{tag}
    </span>
  );
}

// ── Message renderer with clickable [entry-keys] ─────────────────
function MessageContent({ text, entries, onEntryClick }) {
  const parts = text.split(/(\*?\*?\[[\w\-_.]+\]\*?\*?)/g);
  return (
    <span>
      {parts.map((part, i) => {
        const keyMatch = part.match(/\*?\*?\[([\w\-_.]+)\]\*?\*?/);
        if (keyMatch) {
          const key = keyMatch[1];
          const entry = entries.find(e => e.key === key);
          if (entry) {
            return (
              <span key={i} onClick={() => onEntryClick(entry)} style={{
                color:"var(--accent)", fontWeight:700, cursor:"pointer",
                borderBottom:"1px dashed var(--accent)", fontFamily:"var(--font-mono)", fontSize:"0.92em",
              }} title={`View: ${key}`}>
                {key} <I.Arrow />
              </span>
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

// ── Add Modal ────────────────────────────────────────────────────
function AddModal({ onClose, onAdd }) {
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [tags, setTags] = useState("");
  const r = useRef(null);
  useEffect(() => { r.current?.focus(); }, []);
  const submit = () => {
    if (!key.trim() || !value.trim()) return;
    onAdd({ key:key.trim(), value:value.trim(), tags:tags.split(",").map(t=>t.trim()).filter(Boolean) });
    onClose();
  };
  return (
    <div style={{ position:"fixed", inset:0, zIndex:200, background:"rgba(0,0,0,0.55)", backdropFilter:"blur(10px)", display:"flex", alignItems:"center", justifyContent:"center", animation:"fadeIn 0.15s ease" }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"var(--surface)", borderRadius:14, border:"1px solid var(--border)", width:"min(420px,90vw)", padding:24, boxShadow:"0 20px 50px rgba(0,0,0,0.4)", animation:"slideUp 0.2s ease" }}>
        <h3 style={{ margin:"0 0 4px", fontSize:16, fontWeight:800, color:"var(--text)", fontFamily:"var(--font-display)" }}>New Vault Entry</h3>
        <p style={{ margin:"0 0 14px", fontSize:11.5, color:"var(--text-muted)" }}>Store data that Ace can interact with and strategize around.</p>
        <label style={S.label}>Key / Name</label>
        <input ref={r} value={key} onChange={e=>setKey(e.target.value)} placeholder="e.g. q3-growth-plan" style={S.input} onKeyDown={e=>e.key==="Enter"&&submit()} />
        <label style={S.label}>Content</label>
        <textarea value={value} onChange={e=>setValue(e.target.value)} placeholder="The data, strategy, config, note, or reference..." rows={5} style={{...S.input,resize:"vertical",fontFamily:"var(--font-mono)",fontSize:12,lineHeight:1.65}} />
        <label style={S.label}>Tags <span style={{ fontWeight:400 }}>(comma-separated)</span></label>
        <input value={tags} onChange={e=>setTags(e.target.value)} placeholder="e.g. strategy, q3, growth" style={S.input} onKeyDown={e=>e.key==="Enter"&&submit()} />
        <div style={{ display:"flex", gap:8, marginTop:18, justifyContent:"flex-end" }}>
          <button onClick={onClose} style={S.btnS}>Cancel</button>
          <button onClick={submit} style={{...S.btnP, opacity:(!key.trim()||!value.trim())?0.4:1}}>Store Entry</button>
        </div>
      </div>
    </div>
  );
}

// ── Entry detail overlay ─────────────────────────────────────────
function EntryOverlay({ entry, onClose, onDelete, onPin, isPinned, onEdit, onVersions }) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(entry.value);
  const [editTags, setEditTags] = useState(entry.tags.join(", "));

  const copy = () => { navigator.clipboard.writeText(entry.value); setCopied(true); setTimeout(()=>setCopied(false),1200); };
  const saveEdit = () => {
    onEdit(entry.id, { value: editValue, tags: editTags.split(",").map(t=>t.trim()).filter(Boolean) });
    setEditing(false);
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:200, background:"rgba(0,0,0,0.55)", backdropFilter:"blur(10px)", display:"flex", alignItems:"center", justifyContent:"center", animation:"fadeIn 0.15s ease" }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"var(--surface)", borderRadius:14, border:"1px solid var(--border)", width:"min(560px,92vw)", maxHeight:"80vh", display:"flex", flexDirection:"column", boxShadow:"0 20px 50px rgba(0,0,0,0.4)", animation:"slideUp 0.2s ease" }}>
        <div style={{ padding:"16px 20px", borderBottom:"1px solid var(--border)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div>
            <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"var(--accent)", fontFamily:"var(--font-mono)", letterSpacing:-0.3 }}>{entry.key}</h2>
            <span style={{ fontSize:10, color:"var(--text-muted)" }}>Added {new Date(entry.created_at).toLocaleString()}</span>
          </div>
          <div style={{ display:"flex", gap:5 }}>
            <button onClick={()=>setEditing(!editing)} style={{...S.iconBtn, color: editing ? "var(--accent)" : "var(--text-muted)"}} title="Edit"><I.Edit /></button>
            <button onClick={copy} style={S.iconBtn} title="Copy">{copied ? "✓" : <I.Copy />}</button>
            {onVersions && <button onClick={()=>{onVersions(entry);onClose();}} style={S.iconBtn} title="Version history"><I.Eye /></button>}
            <button onClick={onPin} style={{...S.iconBtn, color: isPinned ? "var(--accent)" : "var(--text-muted)"}} title={isPinned ? "Unpin" : "Pin"}>
              {isPinned ? <I.Unpin /> : <I.Pin />}
            </button>
            <button onClick={()=>{onDelete(entry.id);onClose();}} style={{...S.iconBtn, color:"#e55"}} title="Delete"><I.Trash /></button>
            <button onClick={onClose} style={S.iconBtn}><I.X /></button>
          </div>
        </div>
        <div style={{ flex:1, overflow:"auto", padding:"16px 20px" }}>
          {entry.tags.length > 0 && <div style={{ display:"flex", gap:4, flexWrap:"wrap", marginBottom:14 }}>{entry.tags.map(t => <Tag key={t} tag={t} />)}</div>}
          {editing ? (
            <div>
              <label style={S.label}>Content</label>
              <textarea value={editValue} onChange={e=>setEditValue(e.target.value)} rows={8} style={{...S.input, fontFamily:"var(--font-mono)", fontSize:12.5, lineHeight:1.65, resize:"vertical"}} />
              <label style={S.label}>Tags</label>
              <input value={editTags} onChange={e=>setEditTags(e.target.value)} style={S.input} />
              <div style={{ display:"flex", gap:8, marginTop:12, justifyContent:"flex-end" }}>
                <button onClick={()=>setEditing(false)} style={S.btnS}>Cancel</button>
                <button onClick={saveEdit} style={S.btnP}>Save Changes</button>
              </div>
            </div>
          ) : (
            <div style={{ padding:"14px 16px", borderRadius:10, background:"var(--bg-deep)", border:"1px solid var(--border)", fontFamily:"var(--font-mono)", fontSize:12.5, lineHeight:1.7, color:"var(--text-secondary)", whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
              {entry.value}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Quick Strategy Commands ───────────────────────────────────────
function QuickCommands({ onCommand, entryCount }) {
  const cmds = [
    { label:"Summarize vault", icon:<I.Db />, prompt:"Give me a concise strategic summary of everything in my vault. Group by theme and highlight the most important items." },
    { label:"Find gaps", icon:<I.Search />, prompt:"Analyze my vault entries and identify what's missing — gaps in documentation, incomplete strategies, areas that need more data." },
    { label:"Action plan", icon:<I.Zap />, prompt:"Based on my pinned entries (or all entries if none pinned), create a prioritized action plan with specific next steps." },
    { label:"Cross-reference", icon:<I.At />, prompt:"Find connections, dependencies, and potential conflicts between my vault entries. What relates to what?" },
  ];
  if (entryCount === 0) return null;
  return (
    <div style={{ display:"flex", gap:6, flexWrap:"wrap", padding:"0 2px" }}>
      {cmds.map((c,i) => (
        <button key={i} onClick={()=>onCommand(c.prompt)} style={{
          display:"inline-flex", alignItems:"center", gap:5,
          padding:"5px 10px", borderRadius:20, border:"1px solid var(--border)",
          background:"var(--surface)", color:"var(--text-muted)",
          fontSize:11, fontWeight:600, cursor:"pointer", fontFamily:"var(--font-display)",
          transition:"all 0.12s", whiteSpace:"nowrap",
        }}
        onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--accent)";e.currentTarget.style.color="var(--accent)";}}
        onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--border)";e.currentTarget.style.color="var(--text-muted)";}}
        >
          {c.icon} {c.label}
        </button>
      ))}
    </div>
  );
}

// ── @mention dropdown ────────────────────────────────────────────
function MentionDropdown({ entries, filter, onSelect }) {
  const matches = entries.filter(e => e.key.toLowerCase().includes(filter.toLowerCase())).slice(0, 6);
  if (matches.length === 0) return null;
  return (
    <div style={{
      position:"absolute", bottom:"100%", left:0, marginBottom:4,
      background:"var(--surface)", border:"1px solid var(--border)", borderRadius:10,
      boxShadow:"0 8px 24px rgba(0,0,0,0.4)", zIndex:50, overflow:"hidden",
      minWidth: 220, maxWidth: 300, animation:"slideUp 0.15s ease",
    }}>
      <div style={{ padding:"6px 10px", fontSize:10, fontWeight:700, color:"var(--text-muted)", letterSpacing:0.5, textTransform:"uppercase", borderBottom:"1px solid var(--border)" }}>
        Reference an entry
      </div>
      {matches.map(e => (
        <div key={e.id} onClick={()=>onSelect(e)} style={{
          padding:"8px 12px", cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center",
          borderBottom:"1px solid var(--border)",
        }}
        onMouseEnter={ev=>ev.currentTarget.style.background="var(--surface-hover)"}
        onMouseLeave={ev=>ev.currentTarget.style.background="transparent"}
        >
          <span style={{ fontFamily:"var(--font-mono)", fontSize:12, fontWeight:600, color:"var(--accent)" }}>{e.key}</span>
          <span style={{ fontSize:10, color:"var(--text-muted)", maxWidth:120, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{e.tags.join(", ")}</span>
        </div>
      ))}
    </div>
  );
}

// ── GitHub File Preview ──────────────────────────────────────────
function FilePreview({ file, repoLabel, repoId, onImport, onBack }) {
  const ext = file.name.includes(".") ? "." + file.name.split(".").pop() : "";
  const [key, setKey] = useState(`${repoLabel}:${file.path}`);
  const [tags, setTags] = useState(`github, ${repoLabel}${ext ? ", " + ext : ""}`);
  const [imported, setImported] = useState(false);

  const doImport = async () => {
    try {
      const entry = await api.github.importFile(
        repoId, file.path, key.trim(),
        tags.split(",").map(t => t.trim()).filter(Boolean)
      );
      onImport(entry);
      setImported(true);
    } catch (e) { alert(e.message); }
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
      <div style={{ padding:"10px 16px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", gap:8 }}>
        <button onClick={onBack} style={{...S.iconBtn, border:"none", padding:3}}><I.Back /></button>
        <I.FileIcon />
        <span style={{ fontFamily:"var(--font-mono)", fontSize:12, fontWeight:600, color:"var(--text)" }}>{file.path}</span>
        <span style={{ fontSize:10, color:"var(--text-muted)", marginLeft:"auto" }}>{(file.size / 1024).toFixed(1)} KB</span>
      </div>
      <div style={{ flex:1, overflow:"auto", padding:16 }}>
        <pre style={{ padding:14, borderRadius:10, background:"var(--bg-deep)", border:"1px solid var(--border)", fontFamily:"var(--font-mono)", fontSize:11.5, lineHeight:1.6, color:"var(--text-secondary)", whiteSpace:"pre-wrap", wordBreak:"break-word", maxHeight:280, overflow:"auto", margin:"0 0 14px" }}>
          {file.content}
        </pre>
        <label style={S.label}>Vault Key</label>
        <input value={key} onChange={e => setKey(e.target.value)} style={S.input} />
        <label style={S.label}>Tags <span style={{ fontWeight:400 }}>(comma-separated)</span></label>
        <input value={tags} onChange={e => setTags(e.target.value)} style={S.input} />
      </div>
      <div style={{ padding:"12px 16px", borderTop:"1px solid var(--border)", display:"flex", gap:8, justifyContent:"flex-end" }}>
        <button onClick={onBack} style={S.btnS}>Cancel</button>
        {imported ? (
          <span style={{ padding:"8px 16px", fontSize:12.5, fontWeight:700, color:"var(--green)", fontFamily:"var(--font-display)" }}>Imported ✓</span>
        ) : (
          <button onClick={doImport} disabled={!key.trim()} style={{...S.btnP, opacity: key.trim() ? 1 : 0.4}}>Import to Vault</button>
        )}
      </div>
    </div>
  );
}

// ── GitHub Tree Browser ─────────────────────────────────────────
function GitHubTree({ repoId, owner, repo, onImport }) {
  const [items, setItems] = useState([]);
  const [path, setPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const repoLabel = `${owner}/${repo}`;

  const fetchDir = useCallback(async (dirPath) => {
    setLoading(true); setError(null);
    try {
      const data = await api.github.browseTree(repoId, dirPath);
      const sorted = [...data].sort((a, b) => {
        if (a.type === "dir" && b.type !== "dir") return -1;
        if (a.type !== "dir" && b.type === "dir") return 1;
        return a.name.localeCompare(b.name);
      });
      setItems(sorted);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, [repoId]);

  useEffect(() => { fetchDir(path); }, [path, fetchDir]);

  const openFile = async (item) => {
    if (item.size > 1048576) { setError("File too large (>1MB) to preview"); return; }
    setLoading(true); setError(null);
    try {
      const file = await api.github.getFile(repoId, item.path);
      setPreview({ name: item.name, path: item.path, content: file.content, size: item.size });
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const pathParts = path ? path.split("/") : [];
  const breadcrumbs = [{ label: repo, path: "" }, ...pathParts.map((seg, i) => ({
    label: seg, path: pathParts.slice(0, i + 1).join("/"),
  }))];

  if (preview) {
    return <FilePreview file={preview} repoLabel={repoLabel} repoId={repoId} onImport={onImport} onBack={() => setPreview(null)} />;
  }

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%" }}>
      {/* Breadcrumbs */}
      <div style={{ padding:"8px 16px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", gap:2, flexWrap:"wrap" }}>
        {breadcrumbs.map((bc, i) => (
          <span key={i} style={{ display:"inline-flex", alignItems:"center", gap:2 }}>
            {i > 0 && <span style={{ color:"var(--text-muted)", fontSize:10 }}>/</span>}
            <span
              onClick={() => setPath(bc.path)}
              style={{ fontSize:11.5, fontFamily:"var(--font-mono)", fontWeight: i === breadcrumbs.length - 1 ? 700 : 500, color: i === breadcrumbs.length - 1 ? "var(--text)" : "var(--accent)", cursor:"pointer" }}
            >{bc.label}</span>
          </span>
        ))}
      </div>

      {/* File list */}
      <div style={{ flex:1, overflow:"auto" }}>
        {loading && (
          <div style={{ padding:20, textAlign:"center", color:"var(--text-muted)", fontSize:12 }}>
            <span style={{ animation:"pulse 1.2s ease infinite" }}>Loading...</span>
          </div>
        )}
        {error && (
          <div style={{ padding:"10px 16px", fontSize:12, color:"#e55", background:"rgba(238,85,85,0.08)", borderBottom:"1px solid var(--border)" }}>
            {error}
          </div>
        )}
        {!loading && items.map(item => (
          <div
            key={item.sha}
            onClick={() => item.type === "dir" ? setPath(item.path) : openFile(item)}
            style={{ padding:"7px 16px", cursor:"pointer", display:"flex", alignItems:"center", gap:8, borderBottom:"1px solid var(--border)", transition:"background 0.1s" }}
            onMouseEnter={e => e.currentTarget.style.background = "var(--surface-hover)"}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
          >
            <span style={{ color: item.type === "dir" ? "var(--accent)" : "var(--text-muted)", display:"flex" }}>
              {item.type === "dir" ? <I.Folder /> : <I.FileIcon />}
            </span>
            <span style={{ flex:1, fontFamily:"var(--font-mono)", fontSize:12, fontWeight: item.type === "dir" ? 600 : 400, color: item.type === "dir" ? "var(--accent)" : "var(--text-secondary)" }}>
              {item.name}
            </span>
            {item.type === "dir" && <I.ChevRight />}
            {item.type === "file" && item.size != null && (
              <span style={{ fontSize:10, color:"var(--text-muted)" }}>{item.size > 1024 ? `${(item.size/1024).toFixed(1)}K` : `${item.size}B`}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── GitHub Modal ────────────────────────────────────────────────
function GitHubModal({ onClose, ghRepos, onAddRepo, onRemoveRepo, onImport, onSynced }) {
  const [view, setView] = useState("repos");
  const [activeRepo, setActiveRepo] = useState(null);
  const [ownerRepo, setOwnerRepo] = useState("");
  const [pat, setPat] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(null); // repo id being synced
  const [syncResult, setSyncResult] = useState(null);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const connect = async () => {
    const parts = ownerRepo.trim().split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) { setError("Enter owner/repo format"); return; }
    if (!pat.trim()) { setError("PAT is required"); return; }
    const [owner, repo] = parts;
    setConnecting(true); setError(null);
    try {
      const connected = await api.github.connect(owner, repo, pat.trim());
      onAddRepo(connected);
      setOwnerRepo(""); setPat("");
      // Auto-sync all files
      setSyncing(connected.id);
      const result = await api.github.sync(connected.id);
      setSyncResult(result);
      setSyncing(null);
      if (onSynced) onSynced();
    } catch (e) { setError(e.message); setSyncing(null); }
    setConnecting(false);
  };

  const syncRepo = async (repoId) => {
    setSyncing(repoId); setSyncResult(null); setError(null);
    try {
      const result = await api.github.sync(repoId);
      setSyncResult(result);
      if (onSynced) onSynced();
    } catch (e) { setError(e.message); }
    setSyncing(null);
  };

  const browse = (repo) => { setActiveRepo(repo); setView("browse"); };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:200, background:"rgba(0,0,0,0.55)", backdropFilter:"blur(10px)", display:"flex", alignItems:"center", justifyContent:"center", animation:"fadeIn 0.15s ease" }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ background:"var(--surface)", borderRadius:14, border:"1px solid var(--border)", width:"min(620px,94vw)", height:"min(520px,80vh)", display:"flex", flexDirection:"column", boxShadow:"0 20px 50px rgba(0,0,0,0.4)", animation:"slideUp 0.2s ease", overflow:"hidden" }}>

        {/* Header */}
        <div style={{ padding:"14px 18px", borderBottom:"1px solid var(--border)", display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            {view === "browse" && <button onClick={() => setView("repos")} style={{...S.iconBtn, border:"none", padding:3}}><I.Back /></button>}
            <I.GitHub />
            <span style={{ fontSize:15, fontWeight:800, fontFamily:"var(--font-display)" }}>
              {view === "browse" ? `${activeRepo.owner}/${activeRepo.repo}` : "GitHub Repos"}
            </span>
            {view === "repos" && ghRepos.length > 0 && (
              <span style={{ fontSize:9, padding:"2px 6px", borderRadius:12, background:"var(--accent-dim)", color:"var(--accent)", fontWeight:700, fontFamily:"var(--font-mono)" }}>{ghRepos.length}</span>
            )}
          </div>
          <button onClick={onClose} style={S.iconBtn}><I.X /></button>
        </div>

        {view === "repos" ? (
          <div style={{ flex:1, overflow:"auto", display:"flex", flexDirection:"column" }}>
            {/* Connect form */}
            <div style={{ padding:"14px 18px", borderBottom:"1px solid var(--border)" }}>
              <div style={{ display:"flex", gap:8, alignItems:"flex-end" }}>
                <div style={{ flex:1 }}>
                  <label style={{...S.label, marginTop:0}}>Repository</label>
                  <input ref={inputRef} value={ownerRepo} onChange={e => setOwnerRepo(e.target.value)} placeholder="owner/repo" style={S.input} onKeyDown={e => e.key === "Enter" && connect()} />
                </div>
                <div style={{ flex:1 }}>
                  <label style={{...S.label, marginTop:0}}>Personal Access Token</label>
                  <input type="password" value={pat} onChange={e => setPat(e.target.value)} placeholder="ghp_..." style={S.input} onKeyDown={e => e.key === "Enter" && connect()} />
                </div>
                <button onClick={connect} disabled={connecting} style={{...S.btnP, whiteSpace:"nowrap", marginBottom:0}}>
                  {connecting ? "..." : "Connect"}
                </button>
              </div>
              {error && <div style={{ marginTop:8, fontSize:11.5, color:"#e55" }}>{error}</div>}
            </div>

            {/* Repo list */}
            <div style={{ flex:1, overflow:"auto" }}>
              {ghRepos.length === 0 ? (
                <div style={{ padding:40, textAlign:"center", color:"var(--text-muted)", fontSize:12, fontFamily:"var(--font-display)" }}>
                  <div style={{ fontSize:28, marginBottom:8 }}><I.GitHub /></div>
                  Connect a repo to browse and import files
                </div>
              ) : (
                ghRepos.map((r, i) => (
                  <div key={i} style={{ padding:"10px 18px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", justifyContent:"space-between" }}
                    onMouseEnter={e => e.currentTarget.style.background = "var(--surface-hover)"}
                    onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                  >
                    <div>
                      <span style={{ fontFamily:"var(--font-mono)", fontSize:13, fontWeight:700, color:"var(--accent)" }}>{r.owner}/{r.repo}</span>
                      <div style={{ fontSize:10, color:"var(--text-muted)", marginTop:2 }}>
                        PAT: {r.pat_masked} · added {timeAgo(new Date(r.added_at).getTime())}
                      </div>
                    </div>
                    <div style={{ display:"flex", gap:6 }}>
                      <button onClick={() => syncRepo(r.id)} disabled={syncing===r.id} style={{...S.btnP, padding:"5px 12px", fontSize:11}}>
                        {syncing===r.id ? "Syncing..." : "Sync All"}
                      </button>
                      <button onClick={() => browse(r)} style={{...S.btnS, padding:"5px 12px", fontSize:11}}>Browse</button>
                      <button onClick={() => onRemoveRepo(r.id)} style={{...S.iconBtn, color:"#e55"}}><I.Trash /></button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ padding:"8px 18px", borderTop:"1px solid var(--border)", fontSize:9, color:"var(--text-muted)", fontFamily:"var(--font-mono)", letterSpacing:0.5 }}>
              {syncResult && <span style={{ color:"var(--green)" }}>Synced: {syncResult.imported} imported, {syncResult.skipped} already in vault{syncResult.errors?.length > 0 ? `, ${syncResult.errors.length} errors` : ""}</span>}
              {!syncResult && "PATs encrypted server-side · connect then Sync All to import files"}
            </div>
          </div>
        ) : (
          <GitHubTree repoId={activeRepo.id} owner={activeRepo.owner} repo={activeRepo.repo} onImport={onImport} />
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// ── MAIN APP ─────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════
// ── Login Screen ────────────────────────────────────────────────
function LoginScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const r = useRef(null);
  useEffect(() => { r.current?.focus(); }, []);

  const submit = async () => {
    if (!username.trim() || !password.trim()) return;
    setLoading(true); setError(null);
    try {
      const res = mode === "login"
        ? await api.auth.login(username.trim(), password.trim())
        : await api.auth.register(username.trim(), password.trim());
      setToken(res.token);
      onAuth(res);
    } catch (e) { setError(e.message); }
    setLoading(false);
  };

  const css = `
    :root {
      --bg:#0c0e13;--bg-deep:#090b10;
      --surface:#14161d;--surface-hover:#1a1d27;
      --border:#222639;--border-light:#2a2f42;
      --text:#e2e5ef;--text-secondary:#969db5;--text-muted:#555c72;
      --accent:#5b8af5;--accent-dim:rgba(91,138,245,0.1);--accent-glow:rgba(91,138,245,0.22);
      --font-display:'Outfit',sans-serif;
      --font-body:'DM Sans',sans-serif;
      --font-mono:'JetBrains Mono',monospace;
    }
    *{margin:0;padding:0;box-sizing:border-box;}
    input:focus{border-color:var(--accent)!important;box-shadow:0 0 0 2px var(--accent-glow);}
    button:hover:not(:disabled){opacity:0.88;}
  `;

  return (
    <>
      <style>{css}</style>
      <div style={{ height:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#0c0e13", fontFamily:"'Outfit',sans-serif" }}>
        <div style={{ background:"#14161d", borderRadius:14, border:"1px solid #222639", width:"min(380px,90vw)", padding:28 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:20 }}>
            <I.Db />
            <span style={{ fontSize:18, fontWeight:800, color:"#e2e5ef" }}>Ascend Vault</span>
          </div>
          <div style={{ display:"flex", gap:8, marginBottom:16 }}>
            <button onClick={()=>setMode("login")} style={{...S.btnS, flex:1, background:mode==="login"?"rgba(91,138,245,0.1)":"transparent", color:mode==="login"?"#5b8af5":"#555c72"}}>Login</button>
            <button onClick={()=>setMode("register")} style={{...S.btnS, flex:1, background:mode==="register"?"rgba(91,138,245,0.1)":"transparent", color:mode==="register"?"#5b8af5":"#555c72"}}>Register</button>
          </div>
          <label style={S.label}>Username</label>
          <input ref={r} value={username} onChange={e=>setUsername(e.target.value)} style={S.input} onKeyDown={e=>e.key==="Enter"&&submit()} />
          <label style={S.label}>Password</label>
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)} style={S.input} onKeyDown={e=>e.key==="Enter"&&submit()} />
          {error && <div style={{ marginTop:10, fontSize:11.5, color:"#e55" }}>{error}</div>}
          <button onClick={submit} disabled={loading} style={{...S.btnP, width:"100%", justifyContent:"center", marginTop:16}}>
            {loading ? "..." : mode === "login" ? "Login" : "Create Account"}
          </button>
          <button onClick={()=>onAuth(null)} style={{...S.btnS, width:"100%", marginTop:8, textAlign:"center", justifyContent:"center", display:"flex"}}>
            Skip (no auth)
          </button>
        </div>
      </div>
    </>
  );
}

// ── Upload Modal ────────────────────────────────────────────────
function UploadModal({ onClose, onUpload }) {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [key, setKey] = useState("");
  const [tags, setTags] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const handleFile = (f) => {
    setFile(f);
    if (!key) setKey(f.name);
  };

  const submit = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const entry = await api.entries.upload(file, key || null, tags || null);
      onUpload(entry);
      onClose();
    } catch (e) { alert(e.message); }
    setUploading(false);
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:200, background:"rgba(0,0,0,0.55)", backdropFilter:"blur(10px)", display:"flex", alignItems:"center", justifyContent:"center" }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"var(--surface)", borderRadius:14, border:"1px solid var(--border)", width:"min(440px,90vw)", padding:24 }}>
        <h3 style={{ margin:"0 0 14px", fontSize:16, fontWeight:800, color:"var(--text)", fontFamily:"var(--font-display)" }}>Upload File</h3>
        <div
          onDragOver={e=>{e.preventDefault();setDragging(true);}}
          onDragLeave={()=>setDragging(false)}
          onDrop={e=>{e.preventDefault();setDragging(false);if(e.dataTransfer.files[0])handleFile(e.dataTransfer.files[0]);}}
          onClick={()=>fileRef.current?.click()}
          style={{ padding:30, borderRadius:10, border:`2px dashed ${dragging?"var(--accent)":"var(--border)"}`, background:dragging?"var(--accent-dim)":"var(--bg-deep)", textAlign:"center", cursor:"pointer", transition:"all 0.15s" }}
        >
          <input ref={fileRef} type="file" style={{display:"none"}} onChange={e=>{if(e.target.files[0])handleFile(e.target.files[0]);}} />
          {file ? (
            <div style={{ fontSize:13, color:"var(--text)" }}><I.FileIcon /> {file.name} ({(file.size/1024).toFixed(1)} KB)</div>
          ) : (
            <div style={{ fontSize:12, color:"var(--text-muted)" }}>Drop a file here or click to browse<br/><span style={{fontSize:10}}>Text/UTF-8 files only, max 10MB</span></div>
          )}
        </div>
        <label style={S.label}>Vault Key</label>
        <input value={key} onChange={e=>setKey(e.target.value)} placeholder="e.g. my-config" style={S.input} />
        <label style={S.label}>Tags <span style={{fontWeight:400}}>(comma-separated)</span></label>
        <input value={tags} onChange={e=>setTags(e.target.value)} placeholder="e.g. upload, config" style={S.input} />
        <div style={{ display:"flex", gap:8, marginTop:18, justifyContent:"flex-end" }}>
          <button onClick={onClose} style={S.btnS}>Cancel</button>
          <button onClick={submit} disabled={!file||uploading} style={{...S.btnP, opacity:(!file||uploading)?0.4:1}}>{uploading?"Uploading...":"Upload"}</button>
        </div>
      </div>
    </div>
  );
}

// ── Version History Modal ───────────────────────────────────────
function VersionModal({ entry, onClose, onRevert }) {
  const [versions, setVersions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.entries.versions(entry.id).then(v => { setVersions(v); setLoading(false); });
  }, [entry.id]);

  const doRevert = async (ver) => {
    const updated = await api.entries.revert(entry.id, ver);
    onRevert(updated);
    onClose();
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:200, background:"rgba(0,0,0,0.55)", backdropFilter:"blur(10px)", display:"flex", alignItems:"center", justifyContent:"center" }} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"var(--surface)", borderRadius:14, border:"1px solid var(--border)", width:"min(600px,94vw)", maxHeight:"80vh", display:"flex", flexDirection:"column", overflow:"hidden" }}>
        <div style={{ padding:"14px 18px", borderBottom:"1px solid var(--border)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <span style={{ fontSize:15, fontWeight:800, fontFamily:"var(--font-display)" }}>Version History — {entry.key}</span>
          <button onClick={onClose} style={S.iconBtn}><I.X /></button>
        </div>
        <div style={{ flex:1, overflow:"auto", display:"flex" }}>
          <div style={{ width:200, borderRight:"1px solid var(--border)", overflow:"auto" }}>
            {loading ? <div style={{padding:20,color:"var(--text-muted)",fontSize:12}}>Loading...</div> :
              versions.map(v => (
                <div key={v.version} onClick={()=>setSelected(v)} style={{
                  padding:"10px 14px", cursor:"pointer", borderBottom:"1px solid var(--border)",
                  background: selected?.version===v.version ? "var(--accent-dim)" : "transparent",
                }}
                onMouseEnter={e=>{if(selected?.version!==v.version)e.currentTarget.style.background="var(--surface-hover)";}}
                onMouseLeave={e=>{if(selected?.version!==v.version)e.currentTarget.style.background="transparent";}}
                >
                  <div style={{ fontSize:12, fontWeight:700, color:"var(--accent)", fontFamily:"var(--font-mono)" }}>v{v.version}</div>
                  <div style={{ fontSize:10, color:"var(--text-muted)" }}>{new Date(v.created_at).toLocaleString()}</div>
                  <div style={{ display:"flex", gap:3, flexWrap:"wrap", marginTop:4 }}>{v.tags.slice(0,3).map(t=><Tag key={t} tag={t} />)}</div>
                </div>
              ))
            }
          </div>
          <div style={{ flex:1, padding:16, overflow:"auto" }}>
            {selected ? (
              <div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:"var(--text)" }}>Version {selected.version}</span>
                  {selected.version !== versions[0]?.version && (
                    <button onClick={()=>doRevert(selected.version)} style={{...S.btnS, padding:"5px 12px", fontSize:11, color:"var(--accent)"}}>Revert to this</button>
                  )}
                </div>
                <pre style={{ padding:14, borderRadius:10, background:"var(--bg-deep)", border:"1px solid var(--border)", fontFamily:"var(--font-mono)", fontSize:11.5, lineHeight:1.6, color:"var(--text-secondary)", whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
                  {selected.value}
                </pre>
              </div>
            ) : (
              <div style={{ padding:30, textAlign:"center", color:"var(--text-muted)", fontSize:12 }}>Select a version to view</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Session Picker ──────────────────────────────────────────────
function SessionPicker({ sessions, activeId, onSelect, onNew, onDelete }) {
  return (
    <div style={{ borderBottom:"1px solid var(--border)", maxHeight:200, overflow:"auto" }}>
      <div style={{ padding:"6px 14px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <span style={{ fontSize:9, fontWeight:700, color:"var(--text-muted)", letterSpacing:1, textTransform:"uppercase" }}>Sessions</span>
        <button onClick={onNew} style={{...S.iconBtn, padding:3, border:"none"}} title="New session"><I.Plus /></button>
      </div>
      {sessions.map(s => (
        <div key={s.id} onClick={()=>onSelect(s.id)} style={{
          padding:"7px 14px", cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center",
          borderBottom:"1px solid var(--border)", background: s.id===activeId ? "var(--accent-dim)" : "transparent",
        }}
        onMouseEnter={e=>{if(s.id!==activeId)e.currentTarget.style.background="var(--surface-hover)";}}
        onMouseLeave={e=>{if(s.id!==activeId)e.currentTarget.style.background="transparent";}}
        >
          <div>
            <div style={{ fontSize:11.5, fontWeight:600, color: s.id===activeId?"var(--accent)":"var(--text-secondary)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", maxWidth:180 }}>{s.title || "Untitled"}</div>
            <div style={{ fontSize:9, color:"var(--text-muted)" }}>{timeAgo(new Date(s.created_at).getTime())}</div>
          </div>
          <button onClick={ev=>{ev.stopPropagation();onDelete(s.id);}} style={{...S.iconBtn, padding:3, border:"none", color:"var(--text-muted)"}}><I.Trash /></button>
        </div>
      ))}
    </div>
  );
}

export default function AscendVault() {
  const [authed, setAuthed] = useState(!!getToken());
  const [entries, setEntries] = useState([]);
  const [messages, setMessages] = useState([]);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [showSessions, setShowSessions] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [viewEntry, setViewEntry] = useState(null);
  const [viewVersions, setViewVersions] = useState(null);
  const [mention, setMention] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [showGitHub, setShowGitHub] = useState(false);
  const [ghRepos, setGhRepos] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  const reload = useCallback(async () => {
    const [e, p, g, s] = await Promise.all([
      api.entries.list(),
      api.pins.list(),
      api.github.listRepos(),
      api.chat.sessions(),
    ]);
    setEntries(e || []);
    setPinnedIds(p || []);
    setGhRepos(g || []);
    setSessions(s || []);
    setLoaded(true);
  }, []);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior:"smooth" }); }, [messages, loading]);

  const addEntry = async ({ key, value, tags }) => {
    const entry = await api.entries.create(key, value, tags);
    setEntries(prev => [entry, ...prev]);
  };

  const deleteEntry = async (id) => {
    await api.entries.delete(id);
    setEntries(prev => prev.filter(e => e.id !== id));
    setPinnedIds(prev => prev.filter(p => p !== id));
  };

  const editEntry = async (id, updates) => {
    const updated = await api.entries.update(id, updates.value, updates.tags);
    setEntries(prev => prev.map(e => e.id === id ? updated : e));
  };

  const togglePin = async (id) => {
    if (pinnedIds.includes(id)) {
      await api.pins.unpin(id);
      setPinnedIds(prev => prev.filter(p => p !== id));
    } else {
      await api.pins.pin(id);
      setPinnedIds(prev => [...prev, id]);
    }
  };

  const sendMessage = useCallback(async (text) => {
    const msg = text || input.trim();
    if (!msg || loading) return;
    setInput(""); setMention(null);
    const userMsg = { role:"user", text:msg, created_at: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true); setStreaming("");

    // Use streaming
    const streamingMsg = { role:"assistant", text:"", created_at: new Date().toISOString() };
    setMessages(prev => [...prev, streamingMsg]);
    let fullText = "";

    api.chat.sendStream(msg, sessionId,
      (chunk) => {
        // SSE data chunks — filter out JSON metadata
        try { const j = JSON.parse(chunk); if (j.session_id) { setSessionId(j.session_id); return; } } catch {}
        fullText += chunk;
        setMessages(prev => {
          const copy = [...prev];
          copy[copy.length - 1] = { ...copy[copy.length - 1], text: fullText };
          return copy;
        });
      },
      (sid) => {
        setLoading(false);
        setStreaming("");
        // Refresh sessions list
        api.chat.sessions().then(s => setSessions(s || []));
        // Refresh entries in case Ace used tools
        api.entries.list().then(e => setEntries(e || []));
        inputRef.current?.focus();
      },
      (err) => {
        setMessages(prev => {
          const copy = [...prev];
          copy[copy.length - 1] = { ...copy[copy.length - 1], text: `Error: ${err.message}` };
          return copy;
        });
        setLoading(false);
      }
    );
  }, [input, loading, sessionId]);

  const switchSession = async (sid) => {
    if (sid === sessionId) return;
    setSessionId(sid);
    const msgs = await api.chat.messages(sid);
    setMessages(msgs || []);
  };

  const newSession = () => {
    setSessionId(null);
    setMessages([]);
  };

  const deleteSession = async (sid) => {
    await api.chat.deleteSession(sid);
    setSessions(prev => prev.filter(s => s.id !== sid));
    if (sid === sessionId) newSession();
  };

  // Bulk operations
  const toggleSelect = (id) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const bulkDelete = async () => {
    if (selected.size === 0) return;
    await api.entries.bulkDelete([...selected]);
    setEntries(prev => prev.filter(e => !selected.has(e.id)));
    setPinnedIds(prev => prev.filter(p => !selected.has(p)));
    setSelected(new Set());
    setSelectMode(false);
  };

  const bulkAddTag = async (tag) => {
    if (selected.size === 0 || !tag) return;
    await api.entries.bulkTag([...selected], [tag], []);
    await reload();
    setSelected(new Set());
  };

  const handleInput = (val) => {
    setInput(val);
    const atIdx = val.lastIndexOf("@");
    if (atIdx >= 0 && (atIdx === 0 || val[atIdx - 1] === " ")) {
      const filter = val.slice(atIdx + 1);
      if (!filter.includes(" ")) { setMention({ active:true, filter }); return; }
    }
    setMention(null);
  };

  const insertMention = (entry) => {
    const atIdx = input.lastIndexOf("@");
    setInput(`${input.slice(0, atIdx)}[${entry.key}] `);
    setMention(null); inputRef.current?.focus();
  };

  const clearChat = async () => {
    if (sessionId) {
      try { await api.chat.deleteSession(sessionId); } catch {}
      setSessions(prev => prev.filter(s => s.id !== sessionId));
    }
    setMessages([]);
    setSessionId(null);
  };

  const filtered = entries.filter(e => {
    if (!search) return true;
    const q = search.toLowerCase();
    return e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q) || e.tags.some(t=>t.toLowerCase().includes(q));
  });

  if (!authed && !getToken()) {
    return <LoginScreen onAuth={(res) => { setAuthed(true); }} />;
  }

  if (!loaded) return (
    <div style={{ height:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#0c0e13", color:"#5c6378", fontFamily:"'Outfit',sans-serif", fontSize:14, gap:10 }}>
      <span style={{ animation:"pulse 1.2s ease infinite" }}>◆</span> Loading Ascend Vault...
    </div>
  );

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@400;500;600;700;800&display=swap');
        :root {
          --bg:#0c0e13;--bg-deep:#090b10;
          --surface:#14161d;--surface-hover:#1a1d27;--surface-selected:#1a2238;
          --border:#222639;--border-light:#2a2f42;
          --text:#e2e5ef;--text-secondary:#969db5;--text-muted:#555c72;
          --accent:#5b8af5;--accent-dim:rgba(91,138,245,0.1);--accent-glow:rgba(91,138,245,0.22);
          --green:#34d399;--green-dim:rgba(52,211,153,0.1);
          --font-display:'Outfit',sans-serif;
          --font-body:'DM Sans',sans-serif;
          --font-mono:'JetBrains Mono',monospace;
        }
        *{margin:0;padding:0;box-sizing:border-box;}
        input:focus,textarea:focus{border-color:var(--accent)!important;box-shadow:0 0 0 2px var(--accent-glow);}
        button:hover:not(:disabled){opacity:0.88;}
        button:disabled{cursor:not-allowed;opacity:0.4;}
        ::-webkit-scrollbar{width:4px;}::-webkit-scrollbar-track{background:transparent;}::-webkit-scrollbar-thumb{background:var(--border);border-radius:10px;}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes slideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:0.3}50%{opacity:1}}
        .dot-p{width:5px;height:5px;border-radius:50%;background:var(--text-muted);animation:pulse 1s ease infinite;display:inline-block;}
      `}</style>

      <div style={{ display:"flex", height:"100vh", width:"100%", overflow:"hidden", background:"var(--bg)", fontFamily:"var(--font-body)", color:"var(--text)" }}>

        {/* LEFT: VAULT SIDEBAR */}
        <div style={{ width:300, minWidth:240, borderRight:"1px solid var(--border)", display:"flex", flexDirection:"column", background:"var(--surface)" }}>
          <div style={{ padding:"14px 14px 12px", borderBottom:"1px solid var(--border)" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <I.Db />
                <span style={{ fontSize:14, fontWeight:800, fontFamily:"var(--font-display)", letterSpacing:-0.3 }}>Ascend Vault</span>
                <span style={{ fontSize:9, padding:"2px 6px", borderRadius:12, background:"var(--accent-dim)", color:"var(--accent)", fontWeight:700, fontFamily:"var(--font-mono)" }}>{entries.length}</span>
              </div>
              <button onClick={()=>setShowUpload(true)} style={{...S.iconBtn, padding:"5px 8px"}} title="Upload File"><I.FileIcon /></button>
              <button onClick={()=>setShowGitHub(true)} style={{...S.iconBtn, padding:"5px 8px"}} title="GitHub Import"><I.GitHub /></button>
              <button onClick={()=>{setSelectMode(!selectMode);setSelected(new Set());}} style={{...S.iconBtn, padding:"5px 8px", color:selectMode?"var(--accent)":"var(--text-muted)"}} title="Select mode"><I.Eye /></button>
              <button onClick={()=>setShowAdd(true)} style={{...S.btnP, padding:"5px 10px", fontSize:11, borderRadius:7}}><I.Plus /> New</button>
            </div>
            <div style={{ position:"relative" }}>
              <span style={{ position:"absolute", left:9, top:"50%", transform:"translateY(-50%)", color:"var(--text-muted)" }}><I.Search /></span>
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search vault..." style={{...S.input, paddingLeft:30, fontSize:12}} />
            </div>
          </div>

          {/* Bulk actions bar */}
          {selectMode && selected.size > 0 && (
            <div style={{ padding:"8px 14px", borderBottom:"1px solid var(--border)", display:"flex", gap:6, alignItems:"center", flexWrap:"wrap" }}>
              <span style={{ fontSize:10, fontWeight:700, color:"var(--accent)", fontFamily:"var(--font-mono)" }}>{selected.size} selected</span>
              <button onClick={bulkDelete} style={{...S.btnS, padding:"4px 10px", fontSize:10, color:"#e55", borderColor:"#e55"}}>Delete</button>
              <button onClick={()=>{const t=prompt("Add tag:");if(t)bulkAddTag(t.trim());}} style={{...S.btnS, padding:"4px 10px", fontSize:10}}>+ Tag</button>
              <button onClick={()=>window.open(api.entries.exportJson([...selected]))} style={{...S.btnS, padding:"4px 10px", fontSize:10}}>Export</button>
            </div>
          )}

          {/* Export bar */}
          {!selectMode && entries.length > 0 && (
            <div style={{ padding:"4px 14px", borderBottom:"1px solid var(--border)", display:"flex", gap:6 }}>
              <button onClick={()=>window.open(api.entries.exportJson())} style={{...S.btnS, padding:"3px 8px", fontSize:9}}>Export JSON</button>
              <button onClick={()=>window.open(api.entries.exportCsv())} style={{...S.btnS, padding:"3px 8px", fontSize:9}}>Export CSV</button>
            </div>
          )}

          {pinnedIds.length > 0 && (
            <div style={{ borderBottom:"1px solid var(--border)" }}>
              <div style={{ padding:"8px 14px 4px", fontSize:9, fontWeight:700, color:"var(--accent)", letterSpacing:1, textTransform:"uppercase", fontFamily:"var(--font-display)" }}>
                Pinned to Context ({pinnedIds.length})
              </div>
              {entries.filter(e => pinnedIds.includes(e.id)).map(e => (
                <div key={e.id} onClick={()=>setViewEntry(e)} style={{
                  padding:"8px 14px", cursor:"pointer", display:"flex", justifyContent:"space-between", alignItems:"center",
                  borderBottom:"1px solid var(--border)", background:"var(--accent-dim)",
                }}
                onMouseEnter={ev=>ev.currentTarget.style.background="rgba(91,138,245,0.15)"}
                onMouseLeave={ev=>ev.currentTarget.style.background="var(--accent-dim)"}
                >
                  <span style={{ fontFamily:"var(--font-mono)", fontSize:11.5, fontWeight:700, color:"var(--accent)" }}>{e.key}</span>
                  <button onClick={ev=>{ev.stopPropagation();togglePin(e.id);}} style={{...S.iconBtn, padding:3, border:"none", color:"var(--accent)"}}><I.Unpin /></button>
                </div>
              ))}
            </div>
          )}

          <div style={{ flex:1, overflow:"auto" }}>
            {filtered.length === 0 ? (
              <div style={{ padding:30, textAlign:"center", color:"var(--text-muted)", fontSize:12 }}>
                {entries.length === 0 ? <><div style={{fontSize:24,marginBottom:6}}>&#9671;</div>Add entries to start strategizing</> : "No matches."}
              </div>
            ) : (
              filtered.map(e => (
                <div key={e.id} onClick={()=>selectMode?toggleSelect(e.id):setViewEntry(e)} style={{
                  padding:"10px 14px", cursor:"pointer", borderBottom:"1px solid var(--border)",
                  background: selected.has(e.id) ? "rgba(91,138,245,0.18)" : pinnedIds.includes(e.id) ? "var(--accent-dim)" : "transparent", transition:"background 0.1s",
                }}
                onMouseEnter={ev=>{if(!pinnedIds.includes(e.id)&&!selected.has(e.id))ev.currentTarget.style.background="var(--surface-hover)";}}
                onMouseLeave={ev=>{if(!pinnedIds.includes(e.id)&&!selected.has(e.id))ev.currentTarget.style.background="transparent";}}
                >
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      {selectMode && <input type="checkbox" checked={selected.has(e.id)} onChange={()=>toggleSelect(e.id)} onClick={ev=>ev.stopPropagation()} style={{ accentColor:"var(--accent)" }} />}
                      <span style={{ fontFamily:"var(--font-mono)", fontSize:12, fontWeight:700, color:"var(--accent)", letterSpacing:-0.2 }}>{e.key}</span>
                      {e.version > 1 && <span style={{ fontSize:8, padding:"1px 4px", borderRadius:8, background:"var(--accent-dim)", color:"var(--accent)", fontWeight:700, fontFamily:"var(--font-mono)" }}>v{e.version}</span>}
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                      <button onClick={ev=>{ev.stopPropagation();togglePin(e.id);}} style={{...S.iconBtn, padding:3, border:"none", color:pinnedIds.includes(e.id)?"var(--accent)":"var(--text-muted)"}} title="Pin"><I.Pin /></button>
                      <span style={{ fontSize:9, color:"var(--text-muted)" }}>{timeAgo(new Date(e.created_at).getTime())}</span>
                    </div>
                  </div>
                  <p style={{ fontSize:11.5, color:"var(--text-secondary)", lineHeight:1.4, margin:0, display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}>{e.value}</p>
                  {e.tags.length > 0 && <div style={{ display:"flex", gap:3, flexWrap:"wrap", marginTop:5 }}>{e.tags.slice(0,4).map(t=><Tag key={t} tag={t} />)}{e.tags.length>4&&<span style={{fontSize:10,color:"var(--text-muted)"}}>+{e.tags.length-4}</span>}</div>}
                </div>
              ))
            )}
          </div>

          <div style={{ padding:"10px 14px", borderTop:"1px solid var(--border)", fontSize:9, color:"var(--text-muted)", fontFamily:"var(--font-mono)", display:"flex", justifyContent:"space-between", letterSpacing:0.5 }}>
            <span>ASCEND VAULT</span><span>BIS_DEV</span>
          </div>
        </div>

        {/* RIGHT: CHAT + STRATEGY */}
        <div style={{ flex:1, display:"flex", flexDirection:"column", background:"var(--bg)" }}>
          <div style={{ padding:"12px 18px", borderBottom:"1px solid var(--border)", display:"flex", justifyContent:"space-between", alignItems:"center", background:"var(--surface)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:9 }}>
              <I.Bot />
              <span style={{ fontSize:14, fontWeight:700, fontFamily:"var(--font-display)" }}>Ace</span>
              <span style={{ fontSize:8, padding:"2px 7px", borderRadius:20, background:"var(--green-dim)", color:"var(--green)", fontWeight:700, letterSpacing:0.8, textTransform:"uppercase", fontFamily:"var(--font-mono)" }}>
                {entries.length > 0 ? `${entries.length} entries loaded` : "ready"}
              </span>
              {pinnedIds.length > 0 && (
                <span style={{ fontSize:8, padding:"2px 7px", borderRadius:20, background:"var(--accent-dim)", color:"var(--accent)", fontWeight:700, letterSpacing:0.8, textTransform:"uppercase", fontFamily:"var(--font-mono)" }}>
                  {pinnedIds.length} pinned
                </span>
              )}
            </div>
            <div style={{ display:"flex", gap:6 }}>
              {sessions.length > 0 && (
                <button onClick={()=>setShowSessions(!showSessions)} style={{...S.iconBtn, fontSize:10, padding:"4px 10px", fontFamily:"var(--font-display)", fontWeight:600, gap:4, display:"flex", alignItems:"center", color:showSessions?"var(--accent)":"var(--text-muted)"}}>
                  <I.Folder /> {sessions.length}
                </button>
              )}
              <button onClick={newSession} style={{...S.iconBtn, fontSize:10, padding:"4px 10px", fontFamily:"var(--font-display)", fontWeight:600, gap:4, display:"flex", alignItems:"center"}}>
                <I.Plus /> New
              </button>
              {messages.length > 0 && (
                <button onClick={clearChat} style={{...S.iconBtn, fontSize:10, padding:"4px 10px", fontFamily:"var(--font-display)", fontWeight:600, gap:4, display:"flex", alignItems:"center"}}>
                  <I.Trash /> Clear
                </button>
              )}
            </div>
          </div>

          {showSessions && sessions.length > 0 && (
            <SessionPicker sessions={sessions} activeId={sessionId} onSelect={switchSession} onNew={newSession} onDelete={deleteSession} />
          )}

          <div style={{ flex:1, overflow:"auto", padding:"16px 18px", display:"flex", flexDirection:"column", gap:10 }}>
            {messages.length === 0 && (
              <div style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:16, padding:30 }}>
                <div style={{ fontSize:11, color:"var(--text-muted)", textAlign:"center", lineHeight:2, fontFamily:"var(--font-display)" }}>
                  <div style={{ fontSize:32, marginBottom:4 }}>&#9670;</div>
                  <strong style={{ fontSize:14, color:"var(--text-secondary)" }}>Ascend Vault — Bis_Dev</strong><br />
                  <span style={{ fontSize:12 }}>Add entries to the vault, pin what matters, then strategize.</span><br />
                  <span style={{ fontSize:11 }}>Type <span style={{ fontFamily:"var(--font-mono)", color:"var(--accent)" }}>@</span> to reference an entry · Click <span style={{ fontFamily:"var(--font-mono)", color:"var(--accent)" }}>pin</span> to pin entries to agent context</span>
                </div>
                <QuickCommands onCommand={sendMessage} entryCount={entries.length} />
              </div>
            )}

            {messages.map((m, i) => (
              <div key={i} style={{ display:"flex", justifyContent:m.role==="user"?"flex-end":"flex-start", animation:"slideUp 0.2s ease" }}>
                <div style={{
                  maxWidth:"80%", padding:"11px 14px",
                  borderRadius:m.role==="user"?"14px 14px 4px 14px":"14px 14px 14px 4px",
                  background:m.role==="user"?"var(--accent)":"var(--surface)",
                  color:m.role==="user"?"#fff":"var(--text)",
                  fontSize:13, lineHeight:1.6,
                  border:m.role==="user"?"none":"1px solid var(--border)",
                  whiteSpace:"pre-wrap", wordBreak:"break-word",
                }}>
                  {m.role === "assistant" ? <MessageContent text={m.text} entries={entries} onEntryClick={setViewEntry} /> : m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display:"flex", gap:5, padding:"10px 14px", background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"14px 14px 14px 4px", width:"fit-content" }}>
                <span className="dot-p" /><span className="dot-p" style={{animationDelay:"0.15s"}} /><span className="dot-p" style={{animationDelay:"0.3s"}} />
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {messages.length > 0 && entries.length > 0 && (
            <div style={{ padding:"6px 18px", borderTop:"1px solid var(--border)" }}>
              <QuickCommands onCommand={sendMessage} entryCount={entries.length} />
            </div>
          )}

          <div style={{ padding:"10px 18px 14px" }}>
            <div style={{ position:"relative" }}>
              {mention?.active && <MentionDropdown entries={entries} filter={mention.filter} onSelect={insertMention} />}
              <div style={{ display:"flex", gap:8, alignItems:"flex-end", background:"var(--surface)", borderRadius:12, border:"1px solid var(--border)", padding:"8px 10px" }}>
                <button onClick={()=>handleInput(input+"@")} style={{...S.iconBtn, border:"none", padding:4, color:"var(--accent)"}} title="Reference entry"><I.At /></button>
                <textarea
                  ref={inputRef} value={input} onChange={e=>handleInput(e.target.value)}
                  onKeyDown={e=>{ if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();} if(e.key==="Escape")setMention(null); }}
                  placeholder="Ask Ace about vault content, strategize, or type @ to reference entries..."
                  rows={1}
                  style={{ flex:1, border:"none", outline:"none", resize:"none", background:"transparent", color:"var(--text)", fontFamily:"var(--font-body)", fontSize:13, lineHeight:1.5, maxHeight:100, overflow:"auto" }}
                />
                <button onClick={()=>sendMessage()} disabled={loading||!input.trim()} style={{...S.btnP, padding:"7px 12px", borderRadius:9}}><I.Send /></button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showAdd && <AddModal onClose={()=>setShowAdd(false)} onAdd={addEntry} />}
      {showUpload && <UploadModal onClose={()=>setShowUpload(false)} onUpload={(entry)=>setEntries(prev=>[entry,...prev])} />}
      {viewEntry && <EntryOverlay entry={viewEntry} onClose={()=>setViewEntry(null)} onDelete={deleteEntry} onPin={()=>togglePin(viewEntry.id)} isPinned={pinnedIds.includes(viewEntry.id)} onEdit={editEntry} onVersions={setViewVersions} />}
      {viewVersions && <VersionModal entry={viewVersions} onClose={()=>setViewVersions(null)} onRevert={(updated)=>{setEntries(prev=>prev.map(e=>e.id===updated.id?updated:e));}} />}
      {showGitHub && <GitHubModal
        onClose={() => setShowGitHub(false)}
        ghRepos={ghRepos}
        onAddRepo={(r) => setGhRepos(prev => [...prev, r])}
        onRemoveRepo={async (repoId) => {
          await api.github.disconnect(repoId);
          setGhRepos(prev => prev.filter(r => r.id !== repoId));
        }}
        onImport={(entry) => setEntries(prev => [entry, ...prev])}
        onSynced={() => api.entries.list().then(e => setEntries(e || []))}
      />}
    </>
  );
}
