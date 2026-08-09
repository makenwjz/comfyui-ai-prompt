import { useEffect, useState } from 'react';
import { Dialog } from '../modals/Dialog';
import {
  aiAnalyzeImage,
  aiGenerate,
  aiRewritePrompt,
  fetchAiStatus,
  type AiStatus,
} from '@/api/aiClient';
import { SparklesIcon } from '@/components/icons';

export interface AiPromptDialogProps {
  open: boolean;
  /** Current value of the prompt widget the dialog is editing. */
  currentPrompt: string;
  /** Workflow context (models / LoRA names / txt descriptions) for the AI. */
  context?: string;
  /** Absolute path of a reference image to analyze first (optional). */
  referenceImagePath?: string;
  onClose: () => void;
  onApply: (newPrompt: string) => void;
}

/**
 * Modal that lets the user type a Chinese idea, optionally analyze a reference
 * image, and get a finished English prompt (or a rewrite of the current one)
 * that can be applied straight into the positive prompt widget.
 */
export function AiPromptDialog({
  open,
  currentPrompt,
  context,
  referenceImagePath,
  onClose,
  onApply,
}: AiPromptDialogProps) {
  const [idea, setIdea] = useState('');
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [mode, setMode] = useState<'generate' | 'rewrite'>('generate');

  useEffect(() => {
    if (!open) return;
    setStatus(null);
    setResult('');
    setError('');
    setAnalysis('');
    setIdea('');
    setMode('generate');
    void fetchAiStatus().then(setStatus).catch(() => setStatus({ configured: false }));
  }, [open]);

  const handleAnalyzeImage = async () => {
    if (!referenceImagePath || analyzing) return;
    setAnalyzing(true);
    setError('');
    try {
      const text = await aiAnalyzeImage(referenceImagePath);
      setAnalysis(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片分析失败');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerate = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const prompt = await aiGenerate(idea, context);
      setResult(prompt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 生成失败');
    } finally {
      setBusy(false);
    }
  };

  const handleRewrite = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const prompt = await aiRewritePrompt(currentPrompt, analysis, idea);
      setResult(prompt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 改写失败');
    } finally {
      setBusy(false);
    }
  };

  const unconfigured = Boolean(status && !status.configured);

  return (
    <Dialog
      onClose={onClose}
      title="AI 提示词助手"
      size="lg"
      actions={
        unconfigured
          ? [{ label: '关闭', onClick: onClose, variant: 'secondary' }]
          : [
              { label: '关闭', onClick: onClose, variant: 'secondary' },
              {
                label: '填入提示词',
                onClick: () => {
                  if (!result) return;
                  onApply(result);
                  onClose();
                },
                variant: 'primary',
                disabled: !result || busy,
              },
            ]
      }
      description={
        <div className="space-y-3">
          {unconfigured && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-200">
              AI 尚未配置：请在服务器上
              <code className="mx-1 text-amber-100">comfyui-mobile-frontend/ai_config.json</code>
              填写 base_url / api_key / model。
            </div>
          )}
          {status?.configured && status.model && (
            <div className="text-xs text-slate-400">
              模型：{status.model}
              {status.vision_available ? '（支持图片分析）' : ''}
            </div>
          )}

          {referenceImagePath && (
            <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="truncate text-xs text-slate-400">
                  参考图：{referenceImagePath.split(/[\\/]/).pop()}
                </span>
                <button
                  type="button"
                  onClick={handleAnalyzeImage}
                  disabled={analyzing || Boolean(analysis)}
                  className="shrink-0 rounded-md bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 disabled:opacity-50"
                >
                  {analyzing ? '分析中…' : analysis ? '已分析' : '分析图片'}
                </button>
              </div>
              {analysis && (
                <div className="whitespace-pre-wrap break-words rounded bg-slate-950/60 p-2 text-xs text-slate-200">
                  {analysis}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-1.5">
            {[
              { key: 'generate', label: '生成提示词' },
              { key: 'rewrite', label: '改写真 · 优化' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setMode(item.key as 'generate' | 'rewrite')}
                className={
                  'flex-1 rounded-lg py-2 text-sm font-medium transition-colors ' +
                  (mode === item.key
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10')
                }
              >
                {item.label}
              </button>
            ))}
          </div>

          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder={
              mode === 'generate'
                ? '用中文描述你想生成的图片，例如：一个穿红色连衣裙的女孩站在樱花树下，黄昏，电影感'
                : '可选：说明你想怎么改（如“加个猫耳”“换成夜景”）。留空则让 AI 自主优化。'
            }
            className="min-h-[96px] w-full resize-none rounded-lg border border-white/10 bg-slate-950/60 p-3 text-sm text-slate-100 placeholder:text-slate-500"
            disabled={busy}
          />

          <button
            type="button"
            onClick={mode === 'generate' ? handleGenerate : handleRewrite}
            disabled={busy || unconfigured}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-50"
          >
            <SparklesIcon className="h-4 w-4" />
            {busy ? 'AI 思考中…' : mode === 'generate' ? '开始生成' : '开始改写'}
          </button>

          {error && (
            <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2.5">
              <div className="mb-1 text-xs font-semibold text-emerald-300">生成结果</div>
              <div className="whitespace-pre-wrap break-words text-sm text-slate-100">
                {result}
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
