import type { Workflow, WorkflowNode, NodeTypes } from '@/api/types';
import { fetchLoraDescription } from '@/api/client';

// Match a node that carries prompt text (CLIPTextEncode and friends).
const PROMPT_NODE_RE = /clip.*text.*encode|text.*encode|prompt/i;
const PROMPT_FIELD_RE = /^(text|prompt|wildcard_text|positive|negative|text_g|text_l)$/i;
const NEGATIVE_RE = /negative|负面|负向/i;

interface AppendOptions {
  workflow: Workflow | null;
  nodeTypes: NodeTypes | null;
  loraName: string;
  updateNodeWidget: (
    itemKey: string,
    widgetIndex: number,
    value: unknown,
    widgetName?: string,
  ) => void;
}

function widgetIndexForPromptText(node: WorkflowNode): number | null {
  const values = node.widgets_values;
  if (Array.isArray(values)) {
    for (let i = 0; i < values.length; i++) {
      if (typeof values[i] === 'string') {
        return i;
      }
    }
  }
  return null;
}

/**
 * Classify a prompt node by what it feeds: if its output connects to a
 * KSampler "negative" input it is the negative prompt; "positive" otherwise.
 */
function classifyPromptNode(workflow: Workflow, node: WorkflowNode): 'positive' | 'negative' | 'unknown' {
  const links = workflow.links ?? [];
  const nodesById = new Map((workflow.nodes ?? []).map((n) => [n.id, n]));
  for (const out of node.outputs ?? []) {
    for (const linkId of out.links ?? []) {
      const link = links.find((l) => l[0] === linkId);
      if (!link) continue;
      const [, , , targetId, targetSlot] = link;
      const target = nodesById.get(targetId);
      if (!target) continue;
      const input = (target.inputs ?? [])[targetSlot];
      const inName = String(input?.name ?? '').toLowerCase();
      if (inName.includes('negative')) return 'negative';
      if (inName.includes('positive')) return 'positive';
    }
  }
  return 'unknown';
}

/**
 * Find the "positive prompt" node in a workflow: the prompt-text-bearing node
 * that feeds a sampler's positive input, falling back to the first non-negative
 * prompt node (by graph order) when no explicit positive connection exists.
 */
function findPositivePromptNode(workflow: Workflow): WorkflowNode | null {
  const ordered = [...(workflow.nodes ?? [])].sort((a, b) => a.order - b.order);
  const promptNodes = ordered.filter(
    (node) => PROMPT_NODE_RE.test(node.type) && widgetIndexForPromptText(node) !== null,
  );
  const positive = promptNodes.find((node) => classifyPromptNode(workflow, node) === 'positive');
  if (positive) return positive;
  const fallback = promptNodes.find(
    (node) =>
      classifyPromptNode(workflow, node) !== 'negative' &&
      !NEGATIVE_RE.test(String(node.title ?? '')) &&
      !NEGATIVE_RE.test(node.type),
  );
  return fallback ?? promptNodes[0] ?? null;
}

/**
 * Append a LoRA's sibling <model>.txt description to the workflow's positive
 * prompt, when one exists. No-op when there is no .txt, no prompt node, or the
 * text is already present. Fire-and-forget from the UI.
 */
export async function appendLoraDescriptionToPositivePrompt({
  workflow,
  nodeTypes,
  loraName,
  updateNodeWidget,
}: AppendOptions): Promise<boolean> {
  if (!workflow || !loraName) return false;
  let description: string | null = null;
  try {
    description = await fetchLoraDescription(loraName);
  } catch (err) {
    console.warn('Failed to load LoRA description:', err);
    return false;
  }
  const text = description?.trim();
  if (!text) return false;

  const node = findPositivePromptNode(workflow);
  console.debug('[loraAppend] lora=', loraName, 'descLen=', text.length, 'targetNode=', node?.type, node?.title);
  if (!node?.itemKey) return false;
  const values = node.widgets_values;
  if (!Array.isArray(values)) return false;

  let textIndex = widgetIndexForPromptText(node);
  if (textIndex === null) {
    // No non-empty string widget yet — fall back to the first string widget.
    for (let i = 0; i < values.length; i++) {
      if (typeof values[i] === 'string') {
        textIndex = i;
        break;
      }
    }
  }
  if (textIndex === null) return false;

  const current = typeof values[textIndex] === 'string' ? (values[textIndex] as string) : '';
  if (current.trim() && current.includes(text)) return false;

  const merged = current.trim() ? `${current.trim()}\n${text}` : text;
  updateNodeWidget(node.itemKey, textIndex, merged, 'text');
  return true;
}
