// Security review M2 and L10: a page URL captured from the context menu or the popup can carry a
// sign-in secret (an OAuth `code`, an implicit-flow `#access_token=`, a magic-link token). Those
// parts leave before the URL is kept; everything else stays exactly as the page had it.
import { describe, expect, it } from 'vitest';
import { stripSecretParts } from './url-hygiene';

const LONG = 'AbCdEfGhIjKlMnOpQrSt';

describe('stripSecretParts', () => {
  it.each([
    [
      'an OAuth code and a long state',
      `https://app.example.test/callback?code=${LONG}&state=${LONG}&lang=en`,
      'https://app.example.test/callback?lang=en',
    ],
    [
      'an implicit-flow fragment',
      `https://app.example.test/#access_token=${LONG}&token_type=bearer`,
      'https://app.example.test/',
    ],
    [
      'credential names whatever their length',
      'https://app.example.test/x?id_token=a&refresh_token=b&client_secret=c&page=2',
      'https://app.example.test/x?page=2',
    ],
    [
      'any key that ends in _token',
      `https://chat.example.test/z?magic_token=${LONG}`,
      'https://chat.example.test/z',
    ],
    ['a long token', `https://example.test/a?token=${LONG}#top`, 'https://example.test/a#top'],
    ['keys in any case', `https://example.test/a?Access_Token=${LONG}`, 'https://example.test/a'],
  ])('takes out %s', (_label, input, expected) => {
    expect(stripSecretParts(input)).toEqual({ url: expected, stripped: true });
  });

  it.each([
    ['a short state of a search', 'https://github.com/o/r/issues?state=open&q=is%3Aopen'],
    ['a fragment that names a section', 'https://example.test/page#section-2'],
    ['a sharing link of a document', 'https://docs.example.test/d/1/edit?usp=sharing&rk=0-abc'],
    ['a short code', 'https://example.test/learn?code=py'],
    ['an empty credential', 'https://example.test/a?access_token='],
    ['a URL without query or fragment', 'https://example.test/a/b'],
  ])('keeps %s as it was', (_label, input) => {
    expect(stripSecretParts(input)).toEqual({ url: input, stripped: false });
  });

  it('keeps the spelling of the parameters it keeps', () => {
    expect(stripSecretParts(`https://example.test/s?q=a%20b+c&code=${LONG}&x=%E2%9C%93`).url).toBe(
      'https://example.test/s?q=a%20b+c&x=%E2%9C%93',
    );
  });

  it('leaves a value it cannot parse alone', () => {
    expect(stripSecretParts('not a url')).toEqual({ url: 'not a url', stripped: false });
  });
});
