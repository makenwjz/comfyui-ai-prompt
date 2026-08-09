export interface AiStatus {
  configured: boolean;
  reason?: string;
  model?: string;
  base_url?: string;
  vision_model?: string;
  vision_available?: boolean;
}

export async function fetchAiStatus(): Promise<AiStatus> {
  const response = await fetch(`/mobile/api/ai/status`);
  if (!response.ok) return { configured: false };
  return response.json();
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
