import { noteFileName } from '@/authoring/note-name';
import { readTemplate, renderTemplate, withTemplate } from '@/authoring/templates';
import { InvalidNotePathError, type VaultAccess } from '@/authoring/vault-access';
import type { VaultSettings } from '@/settings/settings';

export interface Card {
  title: string;
  text: string;
}

export interface CardFiling {
  vault: Pick<VaultAccess, 'readNote' | 'createNote'>;
  settings: Pick<VaultSettings, 'captureTemplate' | 'templateFormats' | 'locale'>;
  /** The folder a new note of this name goes in, `/` for the top of the vault. */
  folderFor: (fileName: string) => string;
  now: Date;
}

/**
 * Makes a note of a card, from the capture template when there is one, as the site does; gives its path. Never over
 * another note (docs/adr/0010).
 */
export async function fileCard(
  { title, text }: Card,
  { vault, settings, folderFor, now }: CardFiling,
): Promise<string> {
  const fileName = noteFileName(title);
  if (!fileName) throw new InvalidNotePathError(title);
  const template = await readTemplate(vault, settings.captureTemplate);
  const { locale, templateFormats: formats } = settings;
  const name = fileName.replace(/\.md$/, '');
  const rendered = template === null ? null : renderTemplate(template, { title: name, now, locale, formats });
  const folder = folderFor(fileName).replaceAll(/^\/+|\/+$/g, '');
  return vault.createNote(folder ? `${folder}/${fileName}` : fileName, withTemplate(rendered, text));
}
