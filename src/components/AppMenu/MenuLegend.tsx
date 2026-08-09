import { MenuSubPageHeader } from './MenuSubPageHeader';
import { LegendItem, type LegendItemProps } from './LegendItem';
import {
  ArrowToDownRightIcon,
  CaretDownIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  NodeConnectionsLegendIcon,
  PinIconSvg,
  PinOutlineIcon,
  QueueStackIcon
} from '@/components/icons';

interface MenuLegendProps {
  onBack: () => void;
}

function getLegendItems(): LegendItemProps[] {
  return [
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center bg-cyan-500 text-slate-950 rounded-lg font-bold text-xs shadow-sm">
          Run
        </div>
      ),
      title: '运行',
      description: 'Execute current workflow'
    },
    {
      icon: (
        <div className="w-10 h-10 flex items-center justify-center bg-slate-900/95 border border-white/10 rounded-lg text-slate-200 shadow-sm overflow-hidden">
          <QueueStackIcon className="w-5 h-5" />
        </div>
      ),
      title: 'Queue / Follow',
      description: 'View queue & follow execution'
    },
    {
      icon: (
        <div className="w-10 h-10 flex items-center justify-center bg-amber-500 text-white rounded-lg shadow-sm">
          <PinIconSvg className="w-5 h-5" />
        </div>
      ),
      title: 'Pinned Widget',
      description: 'Quick access to pinned parameter'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center bg-slate-900/95 rounded-full border border-white/10 text-slate-200 font-bold">
          ←
        </div>
      ),
      title: 'Input',
      description: 'Node input connection point'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center bg-slate-900/95 rounded-full border border-white/10 text-slate-200 font-bold">
          →
        </div>
      ),
      title: 'Output',
      description: 'Node output connection point'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-200">
          <NodeConnectionsLegendIcon className="w-6 h-6 overflow-visible" />
        </div>
      ),
      title: 'Trace Connections',
      description: '高亮连接的节点'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-400">
          <CaretDownIcon className="w-6 h-6" />
        </div>
      ),
      title: '折叠 / 展开',
      description: '折叠或展开节点卡片'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-200">
          <CloseIcon className="w-5 h-5" />
        </div>
      ),
      title: '旁路',
      description: '跳过节点执行'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-200">
          <EyeOffIcon className="w-5 h-5" />
        </div>
      ),
      title: '隐藏',
      description: '从视图中隐藏节点'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-200">
          <EyeIcon className="w-5 h-5" />
        </div>
      ),
      title: '显示',
      description: '让节点重新可见'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-200">
          <PinOutlineIcon className="w-5 h-5" />
        </div>
      ),
      title: '置顶控件',
      description: '置顶控件到底部栏'
    },
    {
      icon: (
        <div className="w-8 h-8 flex items-center justify-center text-slate-300">
          <span className="inline-flex items-center gap-0.5">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-3.5 w-3.5">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0.5 6.5" />
            </svg>
            <ArrowToDownRightIcon className="w-4 h-4 rotate-90" />
          </span>
        </div>
      ),
      title: '弹出控件',
      description: '将控件值移入其连接的输入节点'
    }
  ];
}

export function MenuLegend({ onBack }: MenuLegendProps) {
  const items = getLegendItems();

  return (
    <div className="flex flex-col h-full">
      <MenuSubPageHeader title="图标图例" onBack={onBack} />

      <div className="space-y-3 overflow-y-auto flex-1 pb-4">
        {items.map((item) => (
          <LegendItem
            key={item.title}
            icon={item.icon}
            title={item.title}
            description={item.description}
          />
        ))}
      </div>
    </div>
  );
}
