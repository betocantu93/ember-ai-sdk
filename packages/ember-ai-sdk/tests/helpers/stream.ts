import type { UIMessage, UIMessageChunk } from 'ai';

export function formatChunk(part: UIMessageChunk): string {
  return `data: ${JSON.stringify(part)}\n\n`;
}

/** A conversation of `count` alternating user/assistant messages with one text part each. */
export function conversation(count: number): UIMessage[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `m${index}`,
    role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
    parts: [
      {
        type: 'text' as const,
        text: `message ${index}`,
        state: 'done' as const,
      },
    ],
  }));
}

/** Counts how often each named template expression is evaluated. */
export class Probes {
  counts = new Map<string, number>();
  probe = <T>(name: string, value: T): T => {
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
    return value;
  };
  get(name: string): number {
    return this.counts.get(name) ?? 0;
  }
  reset(): void {
    this.counts.clear();
  }
}
