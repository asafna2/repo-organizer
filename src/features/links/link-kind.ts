// The kind of a link (D38): read from the hostname alone, with a fixed local table, and never
// stored. Nothing is fetched (no unfurl, no favicon; NFR-02), so a table update needs no
// migration and an import or the Gist cannot bring a wrong kind. A table domain matches itself
// and its subdomains (`www.youtube.com`, `team.notion.site`), never a lookalike such as
// `notgithub.com` or `github.com.example.com`.
import { linkHost } from './link-schema';

export const LINK_KINDS = [
  'drive',
  'claude',
  'chatgpt',
  'gemini',
  'perplexity',
  'github',
  'notion',
  'video',
  'site',
] as const;

export type LinkKind = (typeof LINK_KINDS)[number];

const HOST_KINDS: readonly (readonly [string, LinkKind])[] = [
  ['drive.google.com', 'drive'],
  ['docs.google.com', 'drive'],
  ['claude.ai', 'claude'],
  ['chatgpt.com', 'chatgpt'],
  ['chat.openai.com', 'chatgpt'],
  ['gemini.google.com', 'gemini'],
  ['perplexity.ai', 'perplexity'],
  ['github.com', 'github'],
  ['notion.so', 'notion'],
  ['notion.site', 'notion'],
  ['youtube.com', 'video'],
  ['youtu.be', 'video'],
  ['vimeo.com', 'video'],
  ['loom.com', 'video'],
];

function isWithin(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** The kind of a link from its hostname; `site` for every other host and for a bad URL. */
export function linkKind(url: string): LinkKind {
  const hostname = linkHost(url).toLowerCase();
  const match = HOST_KINDS.find(([domain]) => isWithin(hostname, domain));
  return match?.[1] ?? 'site';
}
