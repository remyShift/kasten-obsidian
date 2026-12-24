import { useCallback } from 'react';
import { projectsOverview, type ProjectsSource } from '@/features/projects/projects-data';
import { ProjectsView } from '@/features/projects/ProjectsView';
import type { FilledIndex } from '../live-index/live-index';
import { PluginProjectsHost, type PluginProjectsHostProps } from './PluginProjectsHost';
import { useWorkedOut } from './use-worked-out';

export interface ProjectsPageProps
  extends Pick<ProjectsSource, 'hasFile'>, Omit<PluginProjectsHostProps, 'redraw' | 'children'> {
  index: FilledIndex;
}

/** The list of the projects, where a new one is created. */
export function ProjectsPage({ index, hasFile, ...given }: ProjectsPageProps) {
  const { vault } = given;
  const workOut = useCallback(() => {
    const { db, settings } = index;
    return projectsOverview({ db, settings, vault, hasFile });
  }, [index, vault, hasFile]);
  const { shown, redraw } = useWorkedOut(workOut);
  return (
    <PluginProjectsHost {...given} index={index} redraw={redraw}>
      {shown && <ProjectsView overview={shown.result} />}
    </PluginProjectsHost>
  );
}
