"""AI prompt assistant for the mobile frontend.

Calls any OpenAI-compatible chat-completions endpoint to turn a user's Chinese
idea into an English prompt (plus optional LoRA context). Configuration lives
in ``ai_config.json`` next to this module (never committed):

    {
      "base_url": "https://api.deepseek.com/v1",
      "api_key": "sk-...",
      "model": "deepseek-chat",
      "vision_model": "glm-4v-flash",
      "max_tokens": 1024,
      "temperature": 0.8
    }

base_url may point at DeepSeek, OpenAI, Zhipu, Moonshot, a local vLLM/Ollama
(OpenAI-compatible), etc. The endpoint is appended with "/chat/completions".
``vision_model`` is optional but required for image analysis — it must be a
vision-capable model on the same base_url (e.g. ``glm-4v-flash`` on Zhipu,
``gpt-4o`` on OpenAI, ``qwen-vl-plus`` on DashScope-compatible gateways).
All network calls run off the event loop; failures degrade to a plain error
message rather than crashing the server.
"""

import base64
import json
import logging
import os
import urllib.request

logger = logging.getLogger("mobile_frontend.ai_assist")

CONFIG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ai_config.json")

_SYSTEM_PROMPT = (
    "You are an expert Stable Diffusion / ComfyUI prompt engineer. "
    "The user writes a Chinese description of the image they want. "
    "Produce ONLY a high-quality English prompt (tags, comma-separated, "
    "no explanations, no markdown). Order: subject, appearance, clothing, "
    "pose, background, lighting, style, quality tags. "
    "Use the provided model/LoRA context when given. "
    "If the user only lists LoRA names, output their recommended trigger "
    "words and style tags. Do not wrap the answer in quotes."
)

_VISION_SYSTEM_PROMPT = (
    "You are an image analyst for Stable Diffusion / ComfyUI. "
    "Look at the image and describe it in detail in English, as a prompt: "
    "subject, appearance, clothing, pose, background, lighting, style, "
    "composition, camera angle. Output ONLY the comma-separated English tags, "
    "no explanations, no markdown."
)

_REWRITE_SYSTEM_PROMPT = (
    "You are an expert Stable Diffusion / ComfyUI prompt engineer. "
    "The user gives you an existing English prompt, optionally an analysis of "
    "a reference image, and a Chinese instruction (may be empty — then just "
    "improve the existing prompt). "
    "Produce ONLY the revised English prompt (comma-separated tags, no "
    "explanations, no markdown). Keep the prompt's core subject, add or fix "
    "details per the instruction and reference-image analysis, and keep "
    "quality/lighting tags. Do not wrap the answer in quotes."
)

_config_cache = None


def _reload_config():
    """Drop the cached config so the next read picks up file changes."""
    global _config_cache
    _config_cache = None


def _load_config():
    """Return the parsed config dict (cached) or None when absent/invalid."""
    global _config_cache
    if _config_cache is not None:
        return _config_cache
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        _config_cache = False
        return None
    base_url = str(data.get("base_url", "")).strip().rstrip("/")
    api_key = str(data.get("api_key", "")).strip()
    model = str(data.get("model", "")).strip()
    if not base_url or not api_key or not model:
        _config_cache = False
        return None
    _config_cache = data
    return data


def load_config_for_edit():
    """Return a copy of the current config for the settings editor (keys intact)."""
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        data = {}
    result = {
        "base_url": str(data.get("base_url", "")),
        "api_key": str(data.get("api_key", "")),
        "model": str(data.get("model", "")),
        "vision_model": str(data.get("vision_model", "")),
        "max_tokens": data.get("max_tokens", 2048),
        "temperature": data.get("temperature", 0.8),
        "timeout": data.get("timeout", 120),
    }
    return result


def save_config(patch):
    """Merge ``patch`` into ai_config.json and invalidate the cache."""
    if not isinstance(patch, dict):
        return None, "请求格式错误"
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    allowed = {
        "base_url": str,
        "api_key": str,
        "model": str,
        "vision_model": str,
        "max_tokens": int,
        "temperature": (int, float),
        "timeout": int,
    }
    for key, value in patch.items():
        if key not in allowed:
            continue
        if value is None or value == "":
            data.pop(key, None)
            continue
        if isinstance(value, str):
            data[key] = value.strip()
        else:
            data[key] = value
    base_url = str(data.get("base_url", "")).strip()
    api_key = str(data.get("api_key", "")).strip()
    model = str(data.get("model", "")).strip()
    if not base_url or not api_key or not model:
        return None, "base_url、api_key、model 都不能为空"
    try:
        with open(CONFIG_PATH, "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False, indent=2)
    except OSError as exc:
        return None, "保存配置失败：{}".format(exc)
    _reload_config()
    return data, None


def is_configured():
    return _load_config() is not None


def get_status():
    config = _load_config()
    if not config:
        return {
            "configured": False,
            "reason": "缺少配置：请在 comfyui-mobile-frontend/ai_config.json 填写 base_url/api_key/model",
        }
    return {
        "configured": True,
        "model": config.get("model", ""),
        "base_url": config.get("base_url", ""),
        "vision_model": config.get("vision_model", ""),
        "vision_available": bool(config.get("vision_model", "").strip()),
    }


def _chat(messages, model=None, max_tokens=None, temperature=None):
    """Blocking call to the configured endpoint. Returns (content, error)."""
    config = _load_config()
    if not config:
        return None, "AI 未配置"
    base_url = str(config["base_url"]).rstrip("/")
    url = base_url + "/chat/completions"
    payload = json.dumps({
        "model": model or config.get("model", ""),
        "messages": messages,
        "max_tokens": int(max_tokens or config.get("max_tokens", 1024)),
        "temperature": float(temperature if temperature is not None else config.get("temperature", 0.8)),
    }).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + config.get("api_key", ""),
    }
    request = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    timeout = float(config.get("timeout", 90))
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        logger.warning("AI request failed: %s", exc)
        return None, "AI 请求失败：{}".format(exc)
    try:
        content = body["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError, AttributeError):
        return None, "AI 返回格式异常"
    return content, None


def list_models(base_url="", api_key=""):
    """Query the OpenAI-compatible /models endpoint.

    Falls back to the saved config for any missing credential. Returns
    (sorted_model_ids, error) — the list may legitimately be empty on some
    gateways (e.g. local Ollama) that return no models or an empty list.
    """
    config = _load_config()
    if not config and not (base_url or api_key):
        return None, "AI 未配置，请先保存 base_url/api_key"
    url = (base_url or config.get("base_url", "")).strip().rstrip("/") + "/models"
    key = api_key or config.get("api_key", "")
    headers = {"Content-Type": "application/json"}
    if key:
        headers["Authorization"] = "Bearer " + key
    request = urllib.request.Request(url, headers=headers, method="GET")
    timeout = float(config.get("timeout", 90)) if config else 90.0
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            body = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        logger.warning("list_models failed: %s", exc)
        return None, "获取模型失败：{}".format(exc)
    if isinstance(body, list):
        items = body
    elif isinstance(body, dict) and isinstance(body.get("data"), list):
        items = body["data"]
    else:
        return None, "接口返回格式异常"
    models = []
    for item in items:
        if isinstance(item, str):
            models.append(item)
        elif isinstance(item, dict):
            mid = item.get("id")
            if isinstance(mid, str) and mid:
                models.append(mid)
    return sorted(set(models)), None


def generate_prompt(idea, context_text=""):
    """Turn a Chinese idea into an English prompt. Returns (prompt, error)."""
    if not idea or not idea.strip():
        return None, "想法为空"
    messages = [{"role": "system", "content": _SYSTEM_PROMPT}]
    if context_text.strip():
        messages.append({
            "role": "user",
            "content": (
                "Current workflow context (models / LoRA / existing prompt):\n"
                + context_text.strip()
            ),
        })
    messages.append({"role": "user", "content": idea})
    return _chat(messages)


def analyze_image(image_path):
    """Analyze an image on disk (vision model). Returns (analysis, error)."""
    config = _load_config()
    if not config:
        return None, "AI 未配置"
    vision_model = str(config.get("vision_model", "")).strip()
    if not vision_model:
        return None, "未配置 vision_model，无法分析图片"
    try:
        with open(image_path, "rb") as handle:
            encoded = base64.b64encode(handle.read()).decode("ascii")
    except OSError as exc:
        return None, "读取图片失败：{}".format(exc)
    messages = [
        {"role": "system", "content": _VISION_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "Analyze this image and return a prompt."},
                {
                    "type": "image_url",
                    "image_url": {"url": "data:image/png;base64," + encoded},
                },
            ],
        },
    ]
    return _chat(messages, model=vision_model)


def rewrite_prompt(current_prompt, analysis="", instruction=""):
    """Revise an existing prompt. Returns (new_prompt, error)."""
    messages = [{"role": "system", "content": _REWRITE_SYSTEM_PROMPT}]
    user_parts = ["Existing prompt:\n" + (current_prompt or "")]
    if analysis.strip():
        user_parts.append("Reference-image analysis:\n" + analysis.strip())
    user_parts.append(
        "Chinese instruction: " + (instruction.strip() if instruction.strip() else "（无特殊要求，优化即可）")
    )
    messages.append({"role": "user", "content": "\n\n".join(user_parts)})
    return _chat(messages)
