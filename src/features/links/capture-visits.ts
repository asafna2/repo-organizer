// Code review M-B: the capture marks this tab read (red stub).

export const CAPTURE_READ_KEY = 'capture.readMark';

type MarkStore = Pick<Storage, 'getItem' | 'setItem'>;

export function wasCaptureRead(visit: string | null, store: MarkStore | null = null): boolean {
  return visit === null && store !== null;
}

export function rememberCaptureRead(visit: string | null, store: MarkStore | null = null): void {
  if (visit === null || store === null) {
    return;
  }
}
