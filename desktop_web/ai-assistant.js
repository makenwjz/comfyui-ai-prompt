import { app } from "../../../scripts/app.js";
const API = {
  status: "/mobile/api/ai/status",
  generate: "/mobile/api/ai/generate",
  rewrite: "/mobile/api/ai/rewrite",
  configGet: "/mobile/api/ai/config",
  configSet: "/mobile/api/ai/config",
  models: "/mobile/api/ai/models",
};

const MASK_ICON = `
<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 2.5c-4.6 0-8 2.6-8 6.2 0 2.1 1.2 3.9 3 5.1v3.4c0 2 1.6 3.7 3.6 3.9.9.1 1.8-.2 2.4-.9.6.7 1.5 1 2.4.9 2-.2 3.6-1.9 3.6-3.9v-3.4c1.8-1.2 3-3 3-5.1 0-3.6-3.4-6.2-8-6.2z"/>
  <circle cx="9" cy="10.2" r="1.3" fill="currentColor" stroke="none"/>
  <circle cx="15" cy="10.2" r="1.3" fill="currentColor" stroke="none"/>
  <path d="M12 15.5c1.2 0 2.1.7 2.4 1.7-1.5.8-3.3.8-4.8 0 .3-1 1.2-1.7 2.4-1.7z" fill="currentColor" stroke="none"/>
</svg>`;

const NODE_NAME_RE = /text.*encode|encode.*text|prompt|positive|negative/i;
const WIDGET_NAME_RE = /^text$|^text_|^prompt$|^wildcard|^positive|^negative/i;

let activePanel = null;
let activeWidget = null;
const mountAttempts = new WeakMap();

function debugLog(...args) {
  try { console.log("[AiAssistant]", ...args); } catch (e) { /* noop */ }
}

async function apiCall(path, body) {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function collectLoraContext() {
  const names = [];
  const nodes = app.graph ? app.graph._nodes : [];
  for (const n of nodes) {
    if (!n || !n.type) continue;
    if (/lora/i.test(n.type)) {
      const w = (n.widgets || []).find((w) => /name/i.test(w.name));
      if (w && typeof w.value === "string" && w.value.trim()) {
        names.push(w.value.trim());
      }
    }
  }
  return names.length ? "工作流中的 LoRA：" + names.join("、") : "";
}

const LORA_NODE_RE = /lora/i;
const NEGATIVE_RE = /negative|负面|负向/i;

function findPositivePromptNode() {
  const nodes = app.graph ? app.graph._nodes : [];
  const candidates = nodes.filter((n) => n && n.type && NODE_NAME_RE.test(n.type));
  if (!candidates.length) return null;

  const linkMap = new Map();
  for (const l of app.graph?.links || []) linkMap.set(l.id, l);
  const nodeById = new Map();
  for (const n of nodes) nodeById.set(n.id, n);

  const classify = (node) => {
    for (const out of node.outputs || []) {
      for (const linkId of out.links || []) {
        const link = linkMap.get(linkId);
        if (!link) continue;
        const target = nodeById.get(link.target_id);
        if (!target) continue;
        const input = target.inputs ? target.inputs[link.target_slot] : null;
        const inName = String(input?.name || "").toLowerCase();
        if (inName.includes("negative")) return "negative";
        if (inName.includes("positive")) return "positive";
      }
    }
    return "unknown";
  };

  const positive = candidates.find((n) => classify(n) === "positive");
  if (positive) return positive;

  const fallback = candidates.find(
    (n) =>
      classify(n) !== "negative" &&
      !NEGATIVE_RE.test(String(n.title || "")) &&
      !NEGATIVE_RE.test(n.type)
  );
  return fallback || candidates[0] || null;
}

function getPromptWidget(node) {
  if (!node) return null;
  return (node.widgets || []).find((w) => WIDGET_NAME_RE.test(w.name));
}

function appendTextToPrompt(node, widget, text) {
  if (!node || !widget || !text) return;
  const current = typeof widget.value === "string" ? widget.value : "";
  if (current.trim() && current.includes(text)) return;
  const merged = current.trim() ? `${current.trim()}\n${text}` : text;
  setWidgetText(node, widget, merged);
  debugLog("LoRA trigger words appended to", node.type, node.id);
}

async function maybeAppendLoraDescription(loraName) {
  if (!loraName) return;
  try {
    const res = await fetch(
      `/mobile/api/lora-description?name=${encodeURIComponent(loraName)}`,
      { headers: { "Accept": "application/json" } }
    );
    const data = await res.json().catch(() => ({}));
    const text = typeof data.description === "string" ? data.description.trim() : "";
    if (!text) return;
    const node = findPositivePromptNode();
    const widget = getPromptWidget(node);
    appendTextToPrompt(node, widget, text);
  } catch (e) {
    debugLog("lora-description failed:", e.message);
  }
}

function hookLoraWidget(node) {
  const widget = (node.widgets || []).find((w) => /name/i.test(w.name));
  if (!widget || widget._mfLoraHooked) return;
  widget._mfLoraHooked = true;
  const origCallback = widget.callback;
  widget.callback = function (value) {
    const r = origCallback ? origCallback.apply(this, arguments) : undefined;
    if (typeof value === "string" && value.trim()) {
      void maybeAppendLoraDescription(value.trim());
    }
    return r;
  };
}

function setWidgetText(node, widget, text) {
  widget.value = text;
  if (widget.callback) {
    try { widget.callback(text); } catch (e) { /* noop */ }
  }
  if (widget.inputEl && widget.inputEl.value !== undefined) {
    widget.inputEl.value = text;
  }
  if (node && typeof node.setDirtyCanvas === "function") {
    node.setDirtyCanvas(true, true);
  }
  if (app.graph) {
    app.graph.setDirtyCanvas(true, true);
  }
}

function buildButton() {
  const btn = document.createElement("button");
  btn.title = "AI 提示词助手";
  btn.innerHTML = MASK_ICON;
  Object.assign(btn.style, {
    position: "absolute",
    top: "3px",
    left: "3px",
    width: "24px",
    height: "24px",
    padding: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid rgba(255,255,255,.25)",
    borderRadius: "4px",
    background: "rgba(255,255,255,.08)",
    color: "currentColor",
    cursor: "pointer",
    zIndex: "20",
    boxSizing: "border-box",
  });
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    activeWidget = {
      node: btn._mfNode,
      widget: btn._mfWidget,
      el: btn._mfEl,
    };
    openPanel();
  });
  btn.addEventListener("mousedown", (e) => e.stopPropagation());
  return btn;
}

function tryMount(node) {
  const widget = (node.widgets || []).find(
    (w) => WIDGET_NAME_RE.test(w.name) && w.type !== "hidden"
  );
  if (!widget) return false;

  let textarea = null;

  // Strategy 1: widget.inputEl / widget.element directly bound to a TEXTAREA
  for (const el of [widget.inputEl, widget.element]) {
    if (el && el.tagName === "TEXTAREA") {
      textarea = el;
      break;
    }
  }

  // Strategy 2: Vue node mode — locate the node DOM container and match textareas
  if (!textarea) {
    const nodeContainer = document.querySelector(`[data-node-id="${node.id}"]`);
    if (nodeContainer) {
      const all = Array.from(nodeContainer.querySelectorAll("textarea"));
      if (all.length === 1) {
        textarea = all[0];
      } else if (all.length > 1) {
        const prime = Array.from(nodeContainer.querySelectorAll("textarea.p-textarea"));
        const pool = prime.length > 0 ? prime : all;
        const targetIndex = (node.widgets || [])
          .filter((w) => w.type !== "hidden" && isTextareaWidget(w))
          .findIndex((w) => w === widget);
        if (targetIndex >= 0 && targetIndex < pool.length) {
          textarea = pool[targetIndex];
        } else {
          const name = (widget.name || "").toLowerCase().replace(/_/g, " ");
          textarea = all.find((ta) => {
            const p = (ta.getAttribute("placeholder") || "").toLowerCase();
            const a = (ta.getAttribute("aria-label") || "").toLowerCase();
            const l = (ta.closest("label")?.textContent || "").toLowerCase();
            return p.includes(name) || a.includes(name) || l.includes(name);
          }) || null;
        }
      }
    }
  }

  if (!textarea || textarea._mfMaskButton) return false;
  const container = textarea.closest(".p-floatlabel, [class*='float']") || textarea.parentElement;
  if (!container) return false;
  if (container._mfMaskButton) return true;

  const computed = window.getComputedStyle(container);
  if (computed.position === "static") {
    container.style.position = "relative";
  }
  const btn = buildButton();
  btn._mfWidget = widget;
  btn._mfNode = node;
  btn._mfEl = textarea;
  container.appendChild(btn);
  container._mfMaskButton = btn;
  textarea._mfMaskButton = btn;
  textarea.style.paddingLeft = "30px";
  return true;
}

function isTextareaWidget(w) {
  if (w.type === "customtext" || w.type === "string") return true;
  if (w.type === "STRING" && w.options?.multiline) return true;
  if (w.element && w.element.tagName === "TEXTAREA") return true;
  return false;
}

const mountedNodes = new WeakSet();

function scheduleMount(node) {
  if (!node || node.id === undefined || node.id === -1) return;
  if (mountedNodes.has(node)) {
    tryMount(node);
    return;
  }
  mountedNodes.add(node);
  let attempts = mountAttempts.get(node) || 0;
  const timer = setInterval(() => {
    attempts += 1;
    mountAttempts.set(node, attempts);
    const ok = tryMount(node);
    if (ok || attempts > 150) {
      clearInterval(timer);
      if (ok) debugLog("mounted node", node.type, node.id);
      else debugLog("give up node", node.type, node.id);
    }
  }, 100);
}

function scanExistingNodes() {
  const nodes = app.graph ? app.graph._nodes : [];
  for (const n of nodes) {
    if (!n || !n.type) continue;
    if (NODE_NAME_RE.test(n.type)) {
      scheduleMount(n);
    } else if (LORA_NODE_RE.test(n.type)) {
      hookLoraWidget(n);
    }
  }
}

function openPanel() {
  if (!activeWidget) return;
  closePanel();
  const overlay = document.createElement("div");
  overlay.id = "mf-ai-panel";
  const card = document.createElement("div");
  card.className = "mf-ai-card";

  const header = document.createElement("div");
  header.className = "mf-ai-header";
  const headerLeft = document.createElement("div");
  headerLeft.className = "mf-ai-header-left";
  headerLeft.innerHTML = `<span class="mf-ai-title">🎭 AI 提示词助手</span><span class="mf-ai-status">检测中…</span>`;
  const settingsBtn = document.createElement("button");
  settingsBtn.className = "mf-ai-btn mf-ai-btn-settings";
  settingsBtn.textContent = "⚙ API 设置";
  settingsBtn.title = "配置 AI 接口（base_url / api_key / model）";
  header.appendChild(headerLeft);
  header.appendChild(settingsBtn);

  const body = document.createElement("div");
  body.className = "mf-ai-body";

  const ideaLabel = document.createElement("div");
  ideaLabel.className = "mf-ai-label";
  ideaLabel.textContent = "想法（中文/英文）";
  const ideaInput = document.createElement("textarea");
  ideaInput.className = "mf-ai-input mf-ai-idea";
  ideaInput.placeholder = "例如：一个穿旗袍的女孩站在古镇街角，傍晚灯笼光";

  const genRow = document.createElement("div");
  genRow.className = "mf-ai-row";
  const genBtn = document.createElement("button");
  genBtn.className = "mf-ai-btn mf-ai-btn-primary";
  genBtn.textContent = "✨ AI 生成提示词";
  genBtn.disabled = true;
  genRow.appendChild(genBtn);

  const curLabel = document.createElement("div");
  curLabel.className = "mf-ai-label";
  curLabel.textContent = "当前提示词";
  const curInput = document.createElement("textarea");
  curInput.className = "mf-ai-input mf-ai-current";
  curInput.value = activeWidget.widget.value || "";
  curInput.spellcheck = false;

  const rewriteRow = document.createElement("div");
  rewriteRow.className = "mf-ai-row mf-ai-row-rewrite";
  const rewriteInput = document.createElement("input");
  rewriteInput.className = "mf-ai-input mf-ai-instruction";
  rewriteInput.placeholder = "改写要求（留空=自动优化）";
  const rewriteBtn = document.createElement("button");
  rewriteBtn.className = "mf-ai-btn";
  rewriteBtn.textContent = "🪄 AI 改写";
  rewriteBtn.disabled = true;
  rewriteRow.appendChild(rewriteInput);
  rewriteRow.appendChild(rewriteBtn);

  const resultLabel = document.createElement("div");
  resultLabel.className = "mf-ai-label";
  resultLabel.textContent = "结果";
  const resultInput = document.createElement("textarea");
  resultInput.className = "mf-ai-input mf-ai-result";
  resultInput.readOnly = true;

  const footer = document.createElement("div");
  footer.className = "mf-ai-footer";
  const applyBtn = document.createElement("button");
  applyBtn.className = "mf-ai-btn mf-ai-btn-apply";
  applyBtn.textContent = "📥 填入提示词";
  applyBtn.disabled = true;
  const closeBtn = document.createElement("button");
  closeBtn.className = "mf-ai-btn mf-ai-btn-close";
  closeBtn.textContent = "关闭";
  footer.appendChild(applyBtn);
  footer.appendChild(closeBtn);

  body.append(ideaLabel, ideaInput, genRow, curLabel, curInput, rewriteRow, resultLabel, resultInput);
  card.append(header, body, footer);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  const setBusy = (busy) => {
    genBtn.disabled = busy;
    rewriteBtn.disabled = busy;
    genBtn.textContent = busy ? "生成中…" : "✨ AI 生成提示词";
    rewriteBtn.textContent = busy ? "改写中…" : "🪄 AI 改写";
  };
  const showResult = (text) => {
    resultInput.value = text;
    applyBtn.disabled = !text.trim();
  };
  const setStatus = (text, ok) => {
    const s = header.querySelector(".mf-ai-status");
    s.textContent = text;
    s.style.color = ok ? "#6bd968" : "#ff7b7b";
  };

  apiCall(API.status).then((st) => {
    const ok = st && st.configured !== false;
    if (ok) {
      setStatus(`就绪 · ${st.model || "AI"}${st.vision_model ? " · 看图" : ""}`, true);
    } else {
      setStatus("未配置，点右上角 ⚙ 设置 API", false);
    }
    genBtn.disabled = !ok;
    rewriteBtn.disabled = !ok;
  }).catch((e) => {
    setStatus("状态获取失败: " + e.message, false);
    genBtn.disabled = false;
    rewriteBtn.disabled = false;
  });

  genBtn.addEventListener("click", async () => {
    const idea = ideaInput.value.trim();
    if (!idea) return;
    setBusy(true);
    showResult("");
    try {
      const data = await apiCall(API.generate, {
        idea,
        context: collectLoraContext(),
      });
      showResult(data.prompt || "");
    } catch (e) {
      showResult("");
      resultInput.placeholder = "";
      setStatus("生成失败: " + e.message, false);
    } finally {
      setBusy(false);
    }
  });

  rewriteBtn.addEventListener("click", async () => {
    const current = curInput.value;
    if (!current.trim()) return;
    setBusy(true);
    showResult("");
    try {
      const data = await apiCall(API.rewrite, {
        current_prompt: current,
        instruction: rewriteInput.value.trim() || "",
      });
      showResult(data.prompt || "");
    } catch (e) {
      showResult("");
      setStatus("改写失败: " + e.message, false);
    } finally {
      setBusy(false);
    }
  });

  applyBtn.addEventListener("click", () => {
    const text = resultInput.value;
    if (!text.trim()) return;
    setWidgetText(activeWidget.node, activeWidget.widget, text);
    setStatus("已填入 ✓", true);
  });

  settingsBtn.addEventListener("click", () => {
    openSettings();
  });

  closeBtn.addEventListener("click", closePanel);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closePanel();
  });
  document.addEventListener("keydown", onPanelKey);
  activePanel = overlay;
}

function onPanelKey(e) {
  if (e.key === "Escape") closePanel();
}

function openSettings() {
  closePanel();
  const overlay = document.createElement("div");
  overlay.id = "mf-ai-panel";
  const card = document.createElement("div");
  card.className = "mf-ai-card mf-ai-card-settings";

  const header = document.createElement("div");
  header.className = "mf-ai-header";
  const headerLeft = document.createElement("div");
  headerLeft.className = "mf-ai-header-left";
  headerLeft.innerHTML = `<span class="mf-ai-title">⚙ AI 接口设置</span><span class="mf-ai-status"></span>`;
  header.appendChild(headerLeft);

  const body = document.createElement("div");
  body.className = "mf-ai-body";

  const fields = [
    { key: "base_url", label: "接口地址 base_url", ph: "https://api.siliconflow.cn/v1", type: "text" },
    { key: "api_key", label: "API Key", ph: "sk-...", type: "password" },
    { key: "model", label: "对话模型", ph: "deepseek-ai/DeepSeek-V4-Flash", type: "text" },
    { key: "vision_model", label: "视觉模型（看图，可留空）", ph: "Qwen/Qwen3-VL-8B-Instruct", type: "text" },
  ];
  const inputs = {};
  for (const f of fields) {
    const label = document.createElement("div");
    label.className = "mf-ai-label";
    label.textContent = f.label;
    const input = document.createElement("input");
    input.className = "mf-ai-input mf-ai-config-input";
    input.type = f.type;
    input.placeholder = f.ph;
    input.spellcheck = false;
    inputs[f.key] = input;
    body.appendChild(label);
    body.appendChild(input);
  }

  const hint = document.createElement("div");
  hint.className = "mf-ai-hint";
  hint.textContent = "保存到 comfyui-mobile-frontend/ai_config.json，无需重启。兼容 DeepSeek、OpenAI、硅基流动、本地 vLLM/Ollama 等 OpenAI 格式接口。";
  body.appendChild(hint);

  const msg = document.createElement("div");
  msg.className = "mf-ai-settings-msg";
  body.appendChild(msg);

  const modelRow = document.createElement("div");
  modelRow.className = "mf-ai-row mf-ai-row-models";
  const listBtn = document.createElement("button");
  listBtn.className = "mf-ai-btn";
  listBtn.textContent = "📋 查看可用模型";
  const modelFilter = document.createElement("input");
  modelFilter.className = "mf-ai-input mf-ai-model-filter";
  modelFilter.placeholder = "筛选模型…";
  modelFilter.style.display = "none";
  modelRow.appendChild(listBtn);
  modelRow.appendChild(modelFilter);
  body.appendChild(modelRow);

  const modelListWrap = document.createElement("div");
  modelListWrap.className = "mf-ai-model-list-wrap";
  modelListWrap.style.display = "none";
  const modelList = document.createElement("div");
  modelList.className = "mf-ai-model-list";
  modelListWrap.appendChild(modelList);
  body.appendChild(modelListWrap);

  const footer = document.createElement("div");
  footer.className = "mf-ai-footer";
  const testBtn = document.createElement("button");
  testBtn.className = "mf-ai-btn";
  testBtn.textContent = "🧪 测试连接";
  const saveBtn = document.createElement("button");
  saveBtn.className = "mf-ai-btn mf-ai-btn-primary";
  saveBtn.textContent = "💾 保存";
  const cancelBtn = document.createElement("button");
  cancelBtn.className = "mf-ai-btn mf-ai-btn-close";
  cancelBtn.textContent = "关闭";
  footer.appendChild(testBtn);
  footer.appendChild(saveBtn);
  footer.appendChild(cancelBtn);
  card.append(header, body, footer);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  const setMsg = (text, ok) => {
    msg.textContent = text;
    msg.style.color = ok ? "#6bd968" : "#ff7b7b";
  };

  apiCall(API.configGet).then((cfg) => {
    if (!cfg) return;
    for (const [key, input] of Object.entries(inputs)) {
      if (cfg[key] != null && cfg[key] !== "") input.value = cfg[key];
    }
  }).catch((e) => setMsg("读取配置失败: " + e.message, false));

  testBtn.addEventListener("click", async () => {
    const patch = {};
    for (const [key, input] of Object.entries(inputs)) patch[key] = input.value.trim();
    setMsg("测试中…", true);
    testBtn.disabled = true;
    try {
      await apiCall(API.configSet, patch);
      const st = await apiCall(API.status);
      if (st && st.configured) {
        setMsg(`✅ 配置有效（${st.model}）`, true);
      } else {
        setMsg("配置已保存，但状态异常: " + (st?.reason || "未知"), false);
      }
    } catch (e) {
      setMsg("测试失败: " + e.message, false);
    } finally {
      testBtn.disabled = false;
    }
  });

  let allModels = [];

  const renderModels = () => {
    const q = modelFilter.value.trim().toLowerCase();
    const shown = q ? allModels.filter((m) => m.toLowerCase().includes(q)) : allModels;
    modelList.innerHTML = "";
    if (!shown.length) {
      const empty = document.createElement("div");
      empty.className = "mf-ai-model-empty";
      empty.textContent = q ? "无匹配模型" : "未获取到模型（部分本地服务 /models 为空）";
      modelList.appendChild(empty);
      return;
    }
    for (const m of shown) {
      const item = document.createElement("div");
      item.className = "mf-ai-model-item";
      const nameSpan = document.createElement("span");
      nameSpan.className = "mf-ai-model-name";
      nameSpan.textContent = m;
      nameSpan.title = m;
      const useBtn = document.createElement("button");
      useBtn.className = "mf-ai-btn mf-ai-model-use";
      useBtn.textContent = "用作对话";
      useBtn.title = "填入对话模型";
      useBtn.addEventListener("click", () => {
        inputs.model.value = m;
        setMsg(`已选用 ${m}`, true);
      });
      const useVisBtn = document.createElement("button");
      useVisBtn.className = "mf-ai-btn mf-ai-model-use";
      useVisBtn.textContent = "用作视觉";
      useVisBtn.title = "填入视觉模型（看图）";
      useVisBtn.addEventListener("click", () => {
        inputs.vision_model.value = m;
        setMsg(`已选用 ${m}`, true);
      });
      item.appendChild(nameSpan);
      item.appendChild(useVisBtn);
      item.appendChild(useBtn);
      modelList.appendChild(item);
    }
  };

  listBtn.addEventListener("click", async () => {
    listBtn.disabled = true;
    listBtn.textContent = "加载中…";
    try {
      const patch = {};
      for (const [key, input] of Object.entries(inputs)) patch[key] = input.value.trim();
      const data = await apiCall(API.models, patch);
      allModels = data.models || [];
      modelListWrap.style.display = "block";
      modelFilter.style.display = "flex";
      modelFilter.value = "";
      renderModels();
      setMsg(`共 ${allModels.length} 个模型`, true);
    } catch (e) {
      setMsg("获取模型失败: " + e.message, false);
    } finally {
      listBtn.disabled = false;
      listBtn.textContent = "📋 查看可用模型";
    }
  });

  modelFilter.addEventListener("input", renderModels);

  saveBtn.addEventListener("click", async () => {
    const patch = {};
    for (const [key, input] of Object.entries(inputs)) patch[key] = input.value.trim();
    setMsg("保存中…", true);
    saveBtn.disabled = true;
    try {
      await apiCall(API.configSet, patch);
      setMsg("✅ 已保存", true);
    } catch (e) {
      setMsg("保存失败: " + e.message, false);
    } finally {
      saveBtn.disabled = false;
    }
  });

  cancelBtn.addEventListener("click", () => overlay.remove());
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
}

function closePanel() {
  if (activePanel) {
    activePanel.remove();
    activePanel = null;
    document.removeEventListener("keydown", onPanelKey);
  }
}

function injectStyles() {
  if (document.getElementById("mf-ai-styles")) return;
  const style = document.createElement("style");
  style.id = "mf-ai-styles";
  style.textContent = `
#mf-ai-panel {
  position: fixed; inset: 0; z-index: 2147483000;
  background: rgba(0,0,0,.55);
  display: flex; align-items: center; justify-content: center;
  font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
}
.mf-ai-card {
  width: min(640px, 92vw); max-height: 86vh; overflow: hidden;
  background: #1e1e1e; color: #d4d4d4;
  border: 1px solid #3a3a3a; border-radius: 10px;
  box-shadow: 0 8px 40px rgba(0,0,0,.6);
  display: flex; flex-direction: column;
  font-size: 13px;
}
.mf-ai-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 14px; border-bottom: 1px solid #333;
  background: #252525; border-radius: 10px 10px 0 0;
}
.mf-ai-title { font-weight: 600; font-size: 14px; color: #e8e8e8; }
.mf-ai-header-left { display: flex; align-items: center; gap: 10px; }
.mf-ai-status { font-size: 12px; color: #9a9a9a; }
.mf-ai-btn-settings { font-size: 12px; padding: 5px 10px; }
.mf-ai-hint { font-size: 12px; color: #888; line-height: 1.6; margin-top: 6px; }
.mf-ai-settings-msg { font-size: 13px; margin-top: 8px; min-height: 18px; }
.mf-ai-config-input { margin-top: 2px; }
.mf-ai-row-models { margin-top: 10px; }
.mf-ai-model-filter { flex: 1; padding: 6px 10px; }
.mf-ai-model-list-wrap {
  max-height: 200px; overflow-y: auto;
  border: 1px solid #333; border-radius: 6px; background: #141414; padding: 4px;
}
.mf-ai-model-list { display: flex; flex-direction: column; gap: 2px; }
.mf-ai-model-item {
  display: flex; align-items: center; gap: 8px;
  padding: 5px 8px; border-radius: 4px;
}
.mf-ai-model-item:hover { background: #232323; }
.mf-ai-model-name {
  flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 12px; color: #cfcfcf; font-family: Consolas, monospace;
}
.mf-ai-model-use { font-size: 11px; padding: 3px 8px; white-space: nowrap; }
.mf-ai-model-empty { padding: 12px; text-align: center; color: #888; font-size: 12px; }
.mf-ai-body {
  padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;
}
.mf-ai-label { font-size: 12px; color: #9a9a9a; margin-top: 4px; }
.mf-ai-input {
  width: 100%; box-sizing: border-box;
  background: #141414; color: #e0e0e0;
  border: 1px solid #3a3a3a; border-radius: 6px;
  padding: 8px 10px; font-size: 13px; font-family: inherit;
  resize: vertical; outline: none;
}
.mf-ai-input:focus { border-color: #4f9cf9; }
.mf-ai-idea { min-height: 64px; }
.mf-ai-current { min-height: 72px; }
.mf-ai-result { min-height: 96px; }
.mf-ai-instruction { width: auto; flex: 1; }
.mf-ai-row { display: flex; align-items: center; gap: 8px; }
.mf-ai-row-rewrite { margin-top: 2px; }
.mf-ai-footer {
  display: flex; justify-content: flex-end; gap: 8px;
  padding: 10px 14px; border-top: 1px solid #333; background: #252525;
  border-radius: 0 0 10px 10px;
}
.mf-ai-btn {
  border: 1px solid #3a3a3a; background: #333; color: #ddd;
  border-radius: 6px; padding: 7px 14px; font-size: 13px; cursor: pointer;
}
.mf-ai-btn:hover:not(:disabled) { background: #3d3d3d; }
.mf-ai-btn:disabled { opacity: .45; cursor: not-allowed; }
.mf-ai-btn-primary { background: #1f6feb; border-color: #1f6feb; color: #fff; }
.mf-ai-btn-primary:hover:not(:disabled) { background: #2a7cf5; }
.mf-ai-btn-apply { background: #0e8a5f; border-color: #0e8a5f; color: #fff; }
.mf-ai-btn-apply:hover:not(:disabled) { background: #10a06f; }
`;
  document.head.appendChild(style);
}

app.registerExtension({
  name: "Comfy.MobileFrontend.AiAssistant",
  async setup() {
    debugLog("setup()");
    injectStyles();
    scanExistingNodes();
    setTimeout(scanExistingNodes, 1500);
  },
  beforeRegisterNodeDef(nodeType, nodeData) {
    const name = nodeData?.name || nodeType?.comfyClass || "";
    if (NODE_NAME_RE.test(name)) {
      debugLog("hook node type:", name);
      const orig = nodeType.prototype.onNodeCreated;
      nodeType.prototype.onNodeCreated = function () {
        const r = orig ? orig.apply(this, arguments) : undefined;
        scheduleMount(this);
        return r;
      };
    } else if (LORA_NODE_RE.test(name)) {
      const orig = nodeType.prototype.onNodeCreated;
      nodeType.prototype.onNodeCreated = function () {
        const r = orig ? orig.apply(this, arguments) : undefined;
        hookLoraWidget(this);
        return r;
      };
    }
  },
});
