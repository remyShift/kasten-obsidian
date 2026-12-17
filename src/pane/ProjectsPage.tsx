import { useEffect, useState } from 'react';
import { projectsOverview, type ProjectsOverview, type ProjectsSource } from '@/features/projects/projects-data';
import { ProjectsView } from '@/features/projects/ProjectsView';
import type { FilledIndex, LiveIndex } from '../live-index/live-index';
import type { LinkTargets } from './links';
import { PluginProjectsHost } from './PluginProjectsHost';

export interface ProjectsPageProps extends Pick<ProjectsSource, 'vault' | 'hasFile'>, Pick<LinkTargets, 'openPage'> {
  index: FilledIndex;
  liveIndex: Pick<LiveIndex, 'getSnapshot' | 'catchUp'>;
}

/** The list of the projects, where a new one is created. */
export function ProjectsPage({ index, liveIndex, vault, hasFile, openPage }: ProjectsPageProps) {
  const overview = useOverview({ index, vault, hasFile });
  return (
    <PluginProjectsHost liveIndex={liveIndex} vault={vault} openPage={openPage}>
      {overview && <ProjectsView overview={overview} />}
    </PluginProjectsHost>
  );
}

/** Null until it is first worked out: the templates are read from the vault, which takes a moment. */
function useOverview({ index, vault, hasFile }: Pick<ProjectsPageProps, 'index' | 'vault' | 'hasFile'>) {
  const [overview, setOverview] = useState<ProjectsOverview | null>(null);
  useEffect(() => {
    let isCurrent = true;
    const { db, settings } = index;
    void projectsOverview({ db, settings, vault, hasFile }).then((workedOut) => {
      if (isCurrent) setOverview(workedOut);
    });
    return () => {
      isCurrent = false;
    };
  }, [index, vault, hasFile]);
  return overview;
}
