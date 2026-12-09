<p align="center">
  <img src="icon.png" alt="" width="128" height="128" />
</p>

# ComfyUI AI Prompt Assistant

[**简体中文**](README.md) · [**English**](README.en.md)

AI 提示词助手 —— 为 [ComfyUI](https://github.com/comfyanonymous/ComfyUI) 提供开箱即用的 AI 提示词生成、改写与 LoRA 触发词辅助功能。

本项目基于 [ComfyUI Mobile Frontend](https://github.com/cosmicbuffalo/comfyui-mobile-frontend) 扩展而来，在保留移动端能力的同时，将 AI 助手直接带进了**桌面版工作台**：不用离开画布，点一下文本框左上角的面具图标，即可调用大模型帮你把中文想法变成英文提示词。

## ✨ 功能一览

| 功能 | 桌面版（桌面工作台） | 移动端（/mobile） |
| --- | --- | --- |
| AI 提示词生成（中文想法 → 英文提示词） | ✅ 面具按钮弹窗 | ✅ ✨ 按钮弹窗 |
| AI 改写 / 优化现有提示词 | ✅ 弹窗内一键改写 | ✅ 弹窗内一键改写 |
| 结果一键填入提示词文本框 | ✅ 直接写回当前节点 widget | ✅ 写回正/负向提示词 |
| API 配置界面（base_url / api_key / model） | ✅ ⚙ API 设置弹窗 | 手动编辑 ai_config.json |
| 查看可用模型列表（OpenAI 兼容 /models） | ✅ 📋 一键拉取 + 筛选 + 选用 | 手动编辑 ai_config.json |
| LoRA 触发词自动追加 | ✅（图形扫描工作流 LoRA 作上下文） | ✅ 同名 <model>.txt 自动填充 |
| 自动收集工作流 LoRA 上下文 | ✅ 传参与生成 | ✅ 传参与生成 |

## 🎭 桌面版（本次新增）

在桌面版 ComfyUI 的 **CLIP Text Encode** 等提示词节点的文本框**左上角**出现一个**面具图标按钮**，点击打开 AI 助手面板：

- **✨ AI 生成提示词**：输入中文/英文想法，AI 返回结构化英文提示词（自动附带当前工作流中的 LoRA 名单作为上下文）
- **🪄 AI 改写**：基于当前提示词改写、补全或精简，可选改写要求
- **📥 填入提示词**：结果一键写回节点文本框，立即生效
- **⚙ API 设置**：在界面里直接配置接口地址、Key、对话模型、视觉模型，无需重启
- **📋 查看可用模型**：调用接口的 `/models` 拉取全部可用模型，支持筛选，一键选用为对话模型或视觉模型

兼容桌面端两种节点渲染模式（Vue 节点 / litegraph DOM 组件），无需改任何工作流。

## 📱 移动端（继承自上游）

- 移动端 Web 界面（`/mobile`）中的 AI 对话框（✨ 入口）
- LoRA 同名 `.txt` 描述文件的触发词自动追加到正向提示词

## 🔧 安装

1. 将本项目放入 `ComfyUI/custom_nodes/` 目录
2. （可选，构建前端）`npm install && npm run build`
3. 重启 ComfyUI

## ⚙️ 配置

打开桌面版任意提示词节点的面具图标 → **⚙ API 设置**，填写：

- **base_url**：任意 OpenAI 兼容接口地址（DeepSeek、OpenAI、硅基流动、本地 vLLM / Ollama 等），如 `https://api.siliconflow.cn/v1`
- **api_key**：你的 API Key
- **model**：对话模型，如 `deepseek-ai/DeepSeek-V4-Flash`
- **vision_model**：（可选）视觉模型，用于图片分析，如 `Qwen/Qwen3-VL-8B-Instruct`

配置保存到 `custom_nodes/comfyui-mobile-frontend/ai_config.json`（已加入 .gitignore，不会提交），**无需重启**即可生效。也可以通过 **📋 查看可用模型** 直接挑选。

## 🛡️ 安全

- `ai_config.json` 已加入 `.gitignore`，API Key 不会进入版本库
- 图片分析接口仅允许访问 ComfyUI 的 output / input 目录，杜绝任意文件读取

## 🙏 鸣谢

- **[comfyanonymous](https://github.com/comfyanonymous/ComfyUI)** —— 感谢 ComfyUI 的制作者，让 AI 图像生成如此强大且可自由扩展
- **[cosmicbuffalo / Nick deLannoy](https://github.com/cosmicbuffalo/comfyui-mobile-frontend)** —— 感谢 ComfyUI Mobile Frontend 的制作者，本项目基于其移动端前端扩展而来

## 📄 License

- 本项目：MIT（与上游一致）
- 上游项目 [ComfyUI Mobile Frontend](https://github.com/cosmicbuffalo/comfyui-mobile-frontend)：MIT
- [ComfyUI](https://github.com/comfyanonymous/ComfyUI)：GPL-3.0
