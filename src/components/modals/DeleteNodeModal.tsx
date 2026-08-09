import { createPortal } from 'react-dom';
import { Dialog } from './Dialog';

interface DeleteNodeModalProps {
  nodeId: number;
  displayName: string;
  hasConnections: boolean;
  onCancel: () => void;
  onDelete: (reconnect: boolean) => void;
}

export function DeleteNodeModal({
  nodeId,
  displayName,
  hasConnections,
  onCancel,
  onDelete
}: DeleteNodeModalProps) {
  type ActionItem = {
    label: string;
    onClick: () => void;
    className?: string;
    variant?: 'secondary' | 'danger' | 'primary';
  };
  const actions: ActionItem[] = [];
  if (hasConnections) {
    actions.push({
      label: '删除并重连',
      onClick: () => onDelete(true),
      variant: 'danger'
    });
  }
  actions.push(
    {
      label: hasConnections ? 'Delete & Disconnect' : '删除',
      onClick: () => onDelete(false),
      variant: 'danger',
      className: hasConnections ? 'bg-red-500/15 text-red-300 hover:bg-red-500/20' : undefined
    },
    {
      label: '取消',
      onClick: onCancel,
      variant: 'secondary',
      className: 'w-full'
    }
  );

  return createPortal(
    <Dialog
      onClose={onCancel}
      title="删除节点"
      description={
        <>
          Delete <span className="font-medium text-slate-100">{displayName}</span> (#{nodeId})?
        </>
      }
      actionsLayout="stack"
      actions={actions}
    />,
    document.body
  );
}
