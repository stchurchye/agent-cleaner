import type { AnalysisStatus } from '../types/project';

type Props = {
  status: AnalysisStatus;
};

const statusLabels: Record<AnalysisStatus, string> = {
  pending: '待分析',
  running: '分析中',
  ready: '已就绪',
  failed: '失败',
  stale: '需更新',
};

export function AnalysisStatusBadge({ status }: Props) {
  return (
    <span className={`status-badge status-${status}`} title={`AI 分析状态：${statusLabels[status]}`}>
      <span className="status-dot" aria-hidden="true" />
      {statusLabels[status]}
    </span>
  );
}
