import { useCallback } from 'react';
import { projectsOverview, type ProjectsSource } from '@/features/projects/projects-data';
import { ProjectsView } from '@/features/projects/ProjectsView';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import type { LinkTargets } from './links';
import { PluginProjectsHost } from './PluginProjectsHost';
import { useWorkedOut } from './use-worked-out';

export interface ProjectsPageProps extends Pick<ProjectsSource, 'vault' | 'hasFile'>, Pick<LinkTargets, 'openPage'> {
  index: FilledIndex;
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
}

/** The list of the projects, where a new one is created. */
export function ProjectsPage({ index, liveIndex, vault, hasFile, openPage }: ProjectsPageProps) {
  const workOut = useCallback(() => {
    const { db, settings } = index;
    return projectsOverview({ db, settings, vault, hasFile });
  }, [index, vault, hasFile]);
  const { shown, redraw } = useWorkedOut(workOut);
  return (
    <PluginProjectsHost liveIndex={liveIndex} vault={vault} openPage={openPage} redraw={redraw}>
      {shown && <ProjectsView overview={shown.result} />}
    </PluginProjectsHost>
  );
}
