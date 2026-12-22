import { PlainLink } from './PlainLink';

interface MissingPageProps {
  name: string;
  message: string;
  instead: { href: string; label: string };
}

/** Obsidian gives a tab back where it was, whatever left the vault since. */
export function MissingPage({ name, message, instead }: MissingPageProps) {
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <PlainLink href={instead.href} className="text-14">
        {instead.label}
      </PlainLink>
      <h1 className="mt-2 font-grotesk text-32 font-bold tracking-tight">{name}</h1>
      <p role="alert" className="kraft mt-5 px-3.5 py-2.5 text-14">
        {message}
      </p>
    </main>
  );
}
