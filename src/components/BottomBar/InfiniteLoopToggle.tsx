import { useWorkflowStore } from '@/hooks/useWorkflow';
import { InfiniteLoopIcon } from '@/components/icons';
import { appChromeIconButtonActiveClassName, appChromeIconButtonClassName, chromeBarButtonClassName } from '@/components/chromeStyles';

export function InfiniteLoopToggle() {
  const infiniteLoop = useWorkflowStore((s) => s.infiniteLoop);
  const setInfiniteLoop = useWorkflowStore((s) => s.setInfiniteLoop);

  return (
    <button
      onClick={() => setInfiniteLoop(!infiniteLoop)}
      title={infiniteLoop ? '关闭无限循环' : '开启无限循环'}
      className={
        `${chromeBarButtonClassName} `
        + (infiniteLoop
          ? appChromeIconButtonActiveClassName
          : appChromeIconButtonClassName)
      }
      aria-label={infiniteLoop ? '关闭无限循环' : '开启无限循环'}
    >
      <InfiniteLoopIcon className="w-7 h-7" />
    </button>
  );
}
