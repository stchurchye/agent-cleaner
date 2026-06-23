import type { ProjectCardData } from '../types/project';
import type { ActivityLine } from '../types/activity';
import { EmptyState } from '../components/EmptyState';
import { ProjectCard } from '../components/ProjectCard';

type Props = {
  projects: ProjectCardData[];
  selectedProjectId: string;
  activityByProjectId: Record<string, ActivityLine[]>;
  onSelectProject: (projectId: string) => void;
  onOpenProject: (project: ProjectCardData, mode: 'claude' | 'codex') => void;
  onOpenFolder: (project: ProjectCardData) => void;
  onRemoveProject: (project: ProjectCardData) => void;
};

export function ProjectLibraryPage({
  projects,
  selectedProjectId,
  activityByProjectId,
  onSelectProject,
  onOpenProject,
  onOpenFolder,
  onRemoveProject,
}: Props) {
  if (projects.length === 0) {
    return <EmptyState title="暂无项目" description="添加本地项目、拉取 GitHub 仓库或新建文件夹后，管理台会自动分析并生成项目卡片。" />;
  }

  return (
    <div className="project-list">
      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          selected={project.id === selectedProjectId}
          activityLines={activityByProjectId[project.id]}
          onSelect={() => onSelectProject(project.id)}
          onOpenProject={(mode) => onOpenProject(project, mode)}
          onOpenFolder={() => onOpenFolder(project)}
          onRemove={() => onRemoveProject(project)}
        />
      ))}
    </div>
  );
}
