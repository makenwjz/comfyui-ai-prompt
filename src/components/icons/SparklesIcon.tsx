import type { IconProps } from './types';

export function SparklesIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 2.5l1.85 5.65 5.65 1.85-5.65 1.85L12 17.5l-1.85-5.65L4.5 10l5.65-1.85L12 2.5zM19 14l.93 2.82 2.82.93-2.82.93L19 21.5l-.93-2.82-2.82-.93 2.82-.93L19 14zM5 3l.6 1.9L7.5 5.5l-1.9.6L5 8l-.6-1.9-1.9-.6 1.9-.6L5 3z" />
    </svg>
  );
}
