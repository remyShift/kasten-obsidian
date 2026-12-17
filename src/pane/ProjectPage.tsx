import { useMessages } from '@/shared/i18n/I18nProvider';
import { pageHref } from './links';
import { PROJECTS, type ProjectPlace } from './pages';
import { PlainLink } from './PlainLink';

/** A project by its name alone, until Kasten's board and timeline are drawn here. */
export function ProjectPage({ project }: { project: ProjectPlace }) {
  const copy = useMessages().projects;
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <PlainLink href={pageHref(PROJECTS)} className="text-14">
        {copy.allProjects}
      </PlainLink>
      <h1 className="mt-2 font-grotesk text-32 font-bold tracking-tight">{project.name}</h1>
    </main>
  );
}
