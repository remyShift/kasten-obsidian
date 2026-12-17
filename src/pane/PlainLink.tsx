import type { LinkProps } from '@/features/projects/projects-host';

/** A link as the pages ask for it; `scroll` is the site's, and no attribute of an `<a>`. */
export function PlainLink(props: LinkProps) {
  const attributes = { ...props, scroll: undefined };
  return <a {...attributes} />;
}
