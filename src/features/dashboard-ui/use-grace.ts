export function useGrace(key: string | null, ms: number): boolean {
  return key === null && ms < 0;
}
