// The page a content script message came from (PRD 3.2): per-repo messages (`annotations/get`,
// `links/*`, `saved/*`) must name the repository of the sender's page, and owner messages the
// owner of the page. The router has already checked that the sender is the top frame of
// github.com; this compares names as a consistency check, not as an authorization boundary.
import type { SenderInfo } from '@/shared/messaging/protocol';
import { ownerOfPageUrl, repoOfPageUrl, sameFullName } from './page-detect';

/** Whether the sender's page is the repository page of `fullName` (compared without case). */
export function isSenderRepoPage(sender: SenderInfo, fullName: string): boolean {
  const repo = repoOfPageUrl(sender.url);
  return repo !== null && sameFullName(repo.fullName, fullName);
}

/** Whether the sender's page is an owner page of `login`, other than the viewer's own. */
export function isSenderOwnerPage(
  sender: SenderInfo,
  login: string,
  viewerLogin: string | null,
): boolean {
  const owner = ownerOfPageUrl(sender.url, viewerLogin);
  return owner !== null && owner.toLowerCase() === login.toLowerCase();
}
