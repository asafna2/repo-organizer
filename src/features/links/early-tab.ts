import type { EarlyAnswer } from '@/shared/messaging/early-request';

export function askTabEarly(): Promise<EarlyAnswer> {
  return Promise.resolve({ delivered: false });
}
