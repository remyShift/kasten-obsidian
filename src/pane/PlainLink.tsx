import type { LinkProps } from '@/features/projects/projects-host';

export function PlainLink(props: LinkProps) {
  const attributes = { ...props, scroll: undefined };
  return <a {...attributes} />;
}
