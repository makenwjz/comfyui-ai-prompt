export function getQueueCardHeaderLabel({
  isGenerating,
  isCompleting,
  isPending,
  isStopped,
  isErrored,
  preferredOutputFilename,
}: {
  isGenerating: boolean;
  isCompleting: boolean;
  isPending: boolean;
  // A run the user interrupted / that otherwise didn't finish without erroring.
  isStopped: boolean;
  // A run that ended on an execution error.
  isErrored: boolean;
  preferredOutputFilename: string | null;
}): string | null {
  if (isGenerating) return '生成中';
  if (isCompleting) return preferredOutputFilename ?? '加载中…';
  if (isPending) return '排队中';
  if (isStopped) return '已停止';
  if (isErrored) return '出错';
  return preferredOutputFilename;
}

export function getQueueCardHeaderGridClass(isDone: boolean): string {
  return isDone
    ? 'grid-cols-[2rem_minmax(0,1fr)_2rem]'
    : 'grid-cols-[minmax(4.5rem,1fr)_minmax(0,12rem)_minmax(4.5rem,1fr)]';
}
