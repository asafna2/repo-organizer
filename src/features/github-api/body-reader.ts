// Security review LOW-3 (round 3): placeholder, implemented in the next commit.
export function readCappedText(response: Response, maxBytes: number): Promise<string | null> {
  return maxBytes < 0 ? Promise.resolve(null) : response.text();
}
