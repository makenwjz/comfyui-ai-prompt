export interface AiStatus {
  configured: boolean;
  reason?: string;
  model?: string;
  base_url?: string;
  vision_model?: string;
  vision_available?: boolean;
}

export interface AiConfig {
  base_url: string;
  api_key: string;
  model: string;
  vision_model: string;
  max_tokens: number;
  temperature: number;
  timeout: number;
}

export async function fetchAiStatus(): Promise<AiStatus> {
  const response = await fetch(`/mobile/api/ai/status`);
  if (!response.ok) return { configured: false };
  return response.json();
}

export async function fetchAiConfig(): Promise<AiConfig> {
  const response = await fetch(`/mobile/api/ai/config`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || '读取配置失败');
  return data as AiConfig;
}

export async function saveAiConfig(
  patch: Partial<AiConfig>,
): Promise<AiConfig> {
  const response = await fetch(`/mobile/api/ai/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || '保存配置失败');
  return (data.config as AiConfig) ?? (data as AiConfig);
}

export async function fetchAiModels(
  baseUrl?: string,
  apiKey?: string,
): Promise<string[]> {
  const response = await fetch(`/mobile/api/ai/models`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base_url: baseUrl ?? '', api_key: apiKey ?? '' }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || '获取模型失败');
  return Array.isArray(data.models) ? (data.models as string[]) : [];
}

export async function aiGenerate(
  idea: string,
  context?: string,
): Promise<string> {
  const response = await fetch(`/mobile/api/ai/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idea, context: context ?? '' }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'AI 生成失败');
  if (typeof data.prompt !== 'string') throw new Error('AI 返回格式异常');
  return data.prompt;
}

export async function aiAnalyzeImage(path: string): Promise<string> {
  const response = await fetch(`/mobile/api/ai/analyze-image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || '图片分析失败');
  if (typeof data.analysis !== 'string') throw new Error('图片分析返回格式异常');
  return data.analysis;
}

export async function aiRewritePrompt(
  currentPrompt: string,
  analysis?: string,
  instruction?: string,
): Promise<string> {
  const response = await fetch(`/mobile/api/ai/rewrite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      current_prompt: currentPrompt,
      analysis: analysis ?? '',
      instruction: instruction ?? '',
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'AI 改写失败');
  if (typeof data.prompt !== 'string') throw new Error('AI 返回格式异常');
  return data.prompt;
}
