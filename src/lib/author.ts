/** Public identity for the person behind RaisanWall. The site name comes from the handle. */
export const authorName = 'Rashen Anupama';
export const authorHandle = '4Raisan';
export const authorCredit = `${authorName} (@${authorHandle})`;
export const authorBio = 'Studying Cloud Computing at SLTC Research University in Sri Lanka, focused on cloud infrastructure, DevOps, and building useful tools. This wall is where I share those tools, offers worth a look, and thoughts along the way.';
export const authorGithub = 'https://github.com/4Raisan';
export const authorLinkedIn = 'https://www.linkedin.com/in/rashen-anupama/';
export const defaultTagline = `A little corner of the internet, curated by ${authorCredit}.`;

/** Seeded copy from before the author was named in full. Replaced on read and by migration. */
export const legacyAuthor = {
  author_name: 'Raisan',
  author_bio: 'Curious builder. Collector of useful things. Sharing what I discover along the way.',
  tagline: 'A little corner of the internet, curated by Raisan.',
} as const;

export interface ProfileLink {
  label: string;
  href: string;
  icon: string;
}

/** Links inside the author card on /about. */
export const profileLinks: ProfileLink[] = [
  { label: 'GitHub', href: authorGithub, icon: 'github' },
  { label: 'LinkedIn', href: authorLinkedIn, icon: 'linkedin' },
];
