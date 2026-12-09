<p align="center">
  <img src="icon.png" alt="ComfyUI AI Prompt Assistant" width="128" height="128" />
</p>

<div align="center">

# ComfyUI AI Prompt Assistant

**English** · [简体中文](README.md)

*An out-of-the-box AI prompt generation, rewriting, and LoRA trigger assistant for [ComfyUI](https://github.com/comfyanonymous/ComfyUI) — supporting both the Desktop Canvas and Mobile Web Frontend.*

</div>

---

## Overview

Built as an extension atop [ComfyUI Mobile Frontend](https://github.com/cosmicbuffalo/comfyui-mobile-frontend), this project preserves full mobile workflow capabilities while bringing an inline AI prompt assistant directly into the **ComfyUI Desktop Workbench**. Without leaving the node graph, click the mask icon in the top-left corner of any prompt widget (e.g., `CLIP Text Encode`) to translate natural-language ideas into structured diffusion prompts with live workflow LoRA context.

## Key Features

| Capability | Desktop Workbench (New) | Mobile Frontend (`/mobile`) |
| --- | --- | --- |
| AI Prompt Generation (NL idea → structured English prompt) | Mask button modal | ✨ button modal |
| AI Prompt Rewriting & Refinement | One-click inline rewrite | One-click inline rewrite |
| Direct Widget Write-Back | Writes directly to active node widget | Writes to positive/negative prompts |
| In-UI API Configuration (`base_url`, `api_key`, `model`) | ⚙ Settings modal (hot-reload, no restart) | `ai_config.json` |
| Live Model Discovery (`GET /models`) | 📋 Fetch, filter & select chat/vision models | Manual config |
| Workflow LoRA Context & Trigger Injection | Scans active graph LoRAs automatically | Auto-appends sibling `<model>.txt` triggers |

## Architecture & Engineering Highlights

- **Dual-Stack Design**: Python backend routes (`ai_assist.py`, `model_metadata.py`, `file_utils.py`) paired with a TypeScript/Vite frontend (`src/`, `desktop_web/`) compatible with both **Vue node** and **LiteGraph DOM** widget rendering modes.
- **Automated Testing**: Backed by `pytest` (Python backend & security checks) and `vitest` (TypeScript frontend).
- **Security Hardening**:
  - `ai_config.json` is excluded via `.gitignore` to prevent API key leakage;
  - Vision/image analysis endpoints strictly validate and confine paths to ComfyUI's `output/` and `input/` directories to prevent arbitrary file read.

## Installation & Configuration

1. Clone this repository into `ComfyUI/custom_nodes/`.
2. *(Optional frontend build)* Run `npm install && npm run build`.
3. Restart ComfyUI, click the mask icon on any prompt node, open **⚙ API Settings**, and enter any OpenAI-compatible endpoint (OpenAI, DeepSeek, SiliconFlow, local vLLM / Ollama, etc.).

## Acknowledgements & License

- **[comfyanonymous/ComfyUI](https://github.com/comfyanonymous/ComfyUI)** (GPL-3.0)
- **[cosmicbuffalo/comfyui-mobile-frontend](https://github.com/cosmicbuffalo/comfyui-mobile-frontend)** (MIT) — upstream foundation for the mobile frontend.
- This extension is released under the **MIT License** ([LICENSE](LICENSE)).
