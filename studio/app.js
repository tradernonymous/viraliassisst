/* AVS Studio - single-page configurator. Vanilla ESM, no build step, no framework. */

const TOKEN = document.body.dataset.token;
const LAST_KEY = "avs.lastConfig.v1";

const state = {
  meta: null,
  values: {},
  sources: [],
  prompt: "",
  lastPlan: null
};

const $ = (sel) => document.querySelector(sel);
const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
};

async function api(path, body) {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-avs-token": TOKEN },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, ok: res.ok, data };
}

function status(text, tone = "") {
  const node = $("#status");
  node.textContent = text;
  node.dataset.tone = tone;
}

function showErrors(errors = []) {
  const list = $("#errors");
  list.replaceChildren();
  for (const e of errors) {
    const field = typeof e === "string" ? "" : e.field;
    const msg = typeof e === "string" ? e : e.message;
    list.append(el("li", {}, field ? el("b", {}, field + ": ") : null, msg));
  }
  for (const node of document.querySelectorAll(".picker.invalid")) node.classList.remove("invalid");
  for (const e of errors) if (e.field) document.querySelector(`.picker[data-id="${CSS.escape(e.field)}"]`)?.classList.add("invalid");
}

/* ------------------------------ rendering ------------------------------ */

function pickerField(picker) {
  const wrap = el("div", { class: "picker", dataset: { id: picker.id, type: picker.type } });
  const label = el("label", { for: "f-" + picker.id }, picker.label);

  if (picker.id === "sources") {
    wrap.append(el("div", { class: "label-row" }, el("span", { class: "fake-label" }, picker.label), el("span", { class: "hint" }, "Files, folders or supported URLs. Local paths only reach your machine.")));
    const row = el("div", { class: "source-row" });
    const input = el("input", { id: "source-path", placeholder: "/path/to/video.mp4 or https://…", autocomplete: "off" });
    const role = el("select", { id: "source-role", "aria-label": "Source role" },
      ...["primary", "supplemental-audio", "supplemental-image", "broll"].map(r => el("option", { value: r }, r)));
    const add = el("button", { type: "button", class: "secondary", onclick: () => addSource(input.value, role.value) }, "Add");
    input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); addSource(input.value, role.value); } });
    row.append(input, role, add);
    wrap.append(row, el("ul", { class: "source-list", id: "source-list" }));
    return wrap;
  }

  if (picker.type === "select") {
    const select = el("select", { id: "f-" + picker.id });
    for (const opt of picker.options) select.append(el("option", { value: opt.id, title: opt.hint || "" }, opt.label));
    select.value = state.values[picker.id];
    select.addEventListener("change", () => { state.values[picker.id] = select.value; changed(); });
    wrap.append(label, select);
    if (picker.options.some(o => o.hint)) wrap.append(el("p", { class: "hint" }, "Options with hints describe their behaviour on hover."));
    return wrap;
  }

  if (picker.type === "number") {
    const input = el("input", { id: "f-" + picker.id, type: "number", min: picker.min, max: picker.max, value: state.values[picker.id] });
    input.addEventListener("input", () => { state.values[picker.id] = Number(input.value); changed(); });
    wrap.append(label, input);
    return wrap;
  }

  if (picker.type === "textarea") {
    const area = el("textarea", { id: "f-" + picker.id, rows: 3, placeholder: "Optional direction for the agent…" });
    area.value = state.values[picker.id] || "";
    area.addEventListener("input", () => { state.values[picker.id] = area.value; changed(); });
    wrap.append(label, area);
    return wrap;
  }

  if (picker.type === "path" || picker.type === "file") {
    const input = el("input", { id: "f-" + picker.id, placeholder: picker.accepts || "path", value: state.values[picker.id] || "", autocomplete: "off" });
    input.addEventListener("input", () => { state.values[picker.id] = input.value; changed(); });
    const check = el("button", { type: "button", class: "ghost small", onclick: () => checkPath(picker.id, input.value) }, "Check");
    const msg = el("span", { class: "hint", id: "check-" + picker.id });
    wrap.append(label, el("div", { class: "path-row" }, input, check), msg);
    return wrap;
  }

  const input = el("input", { id: "f-" + picker.id, type: "text", value: state.values[picker.id] || "", autocomplete: "off" });
  input.addEventListener("input", () => { state.values[picker.id] = input.value; changed(); });
  wrap.append(label, input);
  return wrap;
}

function renderGroups() {
  const container = $("#groups");
  container.replaceChildren();
  for (const group of state.meta.options.groups) {
    const fs = el("fieldset", { class: "group" }, el("legend", {}, group.label));
    for (const picker of group.pickers) fs.append(pickerField(picker));
    container.append(fs);
  }
  renderSources();
  refreshVisibility();
}

function renderSources() {
  const list = $("#source-list");
  if (!list) return;
  list.replaceChildren();
  state.sources.forEach((s, i) => {
    list.append(el("li", {},
      el("span", { class: "src-role" }, s.role),
      el("span", { class: "src-path" }, s.path),
      el("button", { type: "button", class: "ghost small", "aria-label": "Remove " + s.path, onclick: () => { state.sources.splice(i, 1); renderSources(); changed(); } }, "Remove")
    ));
  });
}

function addSource(path, role) {
  const value = String(path || "").trim();
  if (!value) return;
  state.sources.push({ path: value, role });
  const input = $("#source-path");
  if (input) input.value = "";
  renderSources();
  changed();
}

function refreshVisibility() {
  for (const picker of document.querySelectorAll(".picker[data-id]")) {
    const meta = allPickers().find(p => p.id === picker.dataset.id);
    if (!meta?.when) continue;
    const visible = Object.entries(meta.when).every(([k, allowed]) => allowed.includes(state.values[k]));
    picker.hidden = !visible;
  }
}

function allPickers() {
  return state.meta.options.groups.flatMap(g => g.pickers);
}

function changed() {
  refreshVisibility();
  updateSummary();
}

/* ------------------------------ summary ------------------------------ */

function updateSummary() {
  const list = $("#summary-list");
  list.replaceChildren();
  const entries = state.lastPlan ? state.lastPlan.resolved : state.values;
  const keys = ["mode", "platform", "aspect", "duration", "count", "template", "captions", "reframing", "grading", "brandSource", "resources"];
  for (const key of keys) {
    const picker = allPickers().find(p => p.id === key);
    if (!picker || entries[key] === undefined) continue;
    const opt = picker.options?.find(o => o.id === entries[key]);
    list.append(el("dt", {}, picker.label), el("dd", {}, opt?.label || String(entries[key])));
  }
  const reasons = $("#reasons");
  reasons.replaceChildren();
  if (state.lastPlan?.reasons && Object.keys(state.lastPlan.reasons).length) {
    reasons.append(el("h3", {}, "Auto decisions"));
    const ul = el("ul");
    for (const [k, v] of Object.entries(state.lastPlan.reasons)) ul.append(el("li", {}, el("b", {}, k + ": "), v));
    reasons.append(ul);
  }
  if (state.lastPlan?.digest) {
    reasons.append(el("p", { class: "hint" }, "Handoff digest: " + state.lastPlan.digest));
  }
}

/* ------------------------------ actions ------------------------------ */

async function checkPath(id, value) {
  const msg = $("#check-" + id);
  if (msg) msg.textContent = "checking…";
  const probe = await api("/api/probe", { path: value });
  if (probe.ok) {
    const media = probe.data.probe;
    if (msg) msg.textContent = `${media.kind} · ${media.durationSec.toFixed(1)}s · ${media.streams.map(s => s.kind).join(", ")}`;
    return;
  }
  const scan = await api("/api/scan", { dir: value });
  if (scan.ok) {
    if (msg) msg.textContent = `directory · ${scan.data.files.length} media file(s)`;
  } else if (msg) {
    msg.textContent = probe.data.error || "not accessible";
  }
}

function slug() {
  return $("#slug").value.trim();
}

async function loadProjectState() {
  const s = slug();
  const node = $("#project-state");
  if (!s) { node.textContent = ""; return; }
  const res = await api("/api/project/" + encodeURIComponent(s));
  if (res.ok) node.textContent = res.data.project.preset ? "exists · preset saved" : "exists";
  else node.textContent = "new project";
}

async function validate() {
  const res = await api("/api/validate", { values: state.values });
  if (res.ok && res.data.ok) { showErrors([]); status("Configuration valid.", "ok"); return true; }
  showErrors(res.data.errors || [{ field: "", message: res.data.error || "invalid" }]);
  status("Fix the highlighted fields.", "error");
  return false;
}

async function previewPlan() {
  if (!(await validate())) return;
  if (!slug()) { status("Enter a project name first.", "error"); return; }
  status("Resolving…");
  const res = await api("/api/plan", { slug: slug(), values: { ...state.values, sources: state.sources } });
  if (!res.ok || !res.data.ok) {
    showErrors(res.data.errors || [{ field: "", message: res.data.error || "plan failed" }]);
    status("Plan failed.", "error");
    return;
  }
  state.lastPlan = res.data;
  updateSummary();
  status("Plan resolved.", "ok");
}

async function exportHandoff() {
  if (!(await validate())) return;
  if (!slug()) { status("Enter a project name first.", "error"); return; }
  status("Compiling handoff…");
  const res = await api("/api/handoff", { slug: slug(), values: { ...state.values, sources: state.sources } });
  if (!res.ok || !res.data.ok) {
    showErrors(res.data.errors || [{ field: "", message: res.data.error || "handoff failed" }]);
    status("Handoff failed - nothing was generated.", "error");
    return;
  }
  state.prompt = res.data.prompt;
  state.lastPlan = { resolved: res.data.summary, digest: res.data.digest, reasons: {} };
  updateSummary();
  $("#btn-copy").disabled = false;
  const files = $("#handoff-files");
  files.replaceChildren(el("h3", {}, "Handoff"), el("p", { class: "hint" }, res.data.dir + "/"),
    el("ul", {}, ...res.data.files.map(f => el("li", {}, f))));
  status("Handoff exported.", "ok");
}

async function copyPrompt() {
  if (!state.prompt) return;
  try { await navigator.clipboard.writeText(state.prompt); status("Agent prompt copied.", "ok"); }
  catch { status("Clipboard blocked; select the prompt from the handoff folder.", "error"); }
}

async function savePreset() {
  if (!slug()) { status("Enter a project name first.", "error"); return; }
  localStorage.setItem(LAST_KEY, JSON.stringify({ values: state.values, sources: state.sources }));
  const res = await api("/api/preset", { slug: slug(), values: state.values });
  status(res.ok ? "Preset saved locally and in the project." : "Preset saved locally only.", res.ok ? "ok" : "error");
}

function restoreLast() {
  const raw = localStorage.getItem(LAST_KEY);
  if (!raw) { status("No saved configuration yet.", "error"); return; }
  const saved = JSON.parse(raw);
  state.values = { ...state.meta.defaults, ...saved.values };
  state.sources = saved.sources || [];
  rerenderValues();
  status("Last configuration restored.", "ok");
}

function reset() {
  state.values = structuredClone(state.meta.defaults);
  state.sources = [];
  state.lastPlan = null;
  state.prompt = "";
  $("#btn-copy").disabled = true;
  $("#handoff-files").replaceChildren();
  rerenderValues();
  status("Reset to defaults.");
}

function rerenderValues() {
  for (const picker of allPickers()) {
    if (picker.id === "sources") continue;
    const input = document.getElementById("f-" + picker.id);
    if (input) input.value = state.values[picker.id] ?? "";
  }
  renderSources();
  changed();
}

/* ------------------------------ boot ------------------------------ */

async function boot() {
  const res = await api("/api/options");
  if (!res.ok) { status("Studio server unavailable.", "error"); return; }
  state.meta = res.data;
  state.values = structuredClone(res.data.defaults);
  renderGroups();
  updateSummary();

  $("#slug").addEventListener("change", loadProjectState);
  $("#btn-validate").addEventListener("click", validate);
  $("#btn-plan").addEventListener("click", previewPlan);
  $("#btn-handoff").addEventListener("click", exportHandoff);
  $("#btn-copy").addEventListener("click", copyPrompt);
  $("#btn-save").addEventListener("click", savePreset);
  $("#btn-restore").addEventListener("click", restoreLast);
  $("#btn-reset").addEventListener("click", reset);
}

boot();
