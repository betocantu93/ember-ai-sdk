/** Fictional notifications for the scripted mock model of the use-object / structured-object routes. */
const NAMES = ['Ava Thompson', 'Liam Chen', 'Sofia Martinez', 'Noah Patel', 'Emma Johansson'];

const FINALS = [
  'Anyone up for a late study session at the library tonight?',
  'Can someone send me the notes from the last lecture?',
  'The chemistry exam moved to Thursday morning.',
  'Coffee run before the calculus final, who is in?',
  'Two more exams and then we are free!',
];

/** `count` notifications about `context` (the text after "context:" in the prompt). */
export function mockNotifications(prompt: string, count: number) {
  const context = (/context:\s*([\s\S]*)$/.exec(prompt)?.[1] ?? prompt).trim().replace(/\.$/, '');
  const messages = /finals/i.test(context)
    ? FINALS
    : [
        `Have you seen the latest news about ${context}?`,
        `I cannot stop thinking about ${context}.`,
        `Quick question about ${context}, do you have a minute?`,
        `Sharing my notes on ${context} with the group.`,
        `Let us talk about ${context} tomorrow.`,
      ];
  return Array.from({ length: count }, (_, i) => ({
    name: NAMES[i % NAMES.length]!,
    message: messages[i % messages.length]!,
    minutesAgo: (i + 1) * 7,
  }));
}
