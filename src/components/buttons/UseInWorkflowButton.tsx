import { ThickArrowRightIcon } from '@/components/icons';
import { OverlayCircleButton } from './OverlayCircleButton';

interface UseInWorkflowButtonProps {
  onClick: () => void;
}

export function UseInWorkflowButton({ onClick }: UseInWorkflowButtonProps) {
  return (
    <OverlayCircleButton
      onClick={onClick}
      ariaLabel="在工作流中使用"
      className="text-white"
      icon={<ThickArrowRightIcon className="w-5 h-5" />}
    />
  );
}
