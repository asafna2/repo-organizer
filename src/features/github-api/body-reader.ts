// Security review LOW-3 (round 3): the clients checked only the Content-Length header, but GitHub
// sends gzip and chunked bodies without one (a compare page carries up to 300 files with their
// patches). A body is read here as a stream and refused the moment it passes the cap, whether or
// not a length was declared, so no endpoint makes the worker hold more than the cap; the rest of
// the stream is cancelled and never read. Both clients (REST and GraphQL) read through it, their
// error bodies too.

async function cancelQuietly(stream: { readonly cancel: () => Promise<void> }): Promise<void> {
  try {
    await stream.cancel();
  } catch {
    // The stream failed on its own: nothing more is read either way.
  }
}

/**
 * The body of `response` as UTF-8 text, or null once it passes `maxBytes` (declared or read). A
 * stream that fails while it is read rejects, as `response.text()` does.
 */
export async function readCappedText(response: Response, maxBytes: number): Promise<string | null> {
  const body = response.body;
  if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
    if (body !== null) {
      await cancelQuietly(body);
    }
    return null;
  }
  if (body === null) {
    return '';
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) {
      return text + decoder.decode();
    }
    received += chunk.value.byteLength;
    if (received > maxBytes) {
      await cancelQuietly(reader);
      return null;
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
}
