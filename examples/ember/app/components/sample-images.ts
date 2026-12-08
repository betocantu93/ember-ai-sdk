// Two small bundled images for the attachment examples' "send with a sample image" prompts.
import type { FileUIPart } from 'ai';

function svg(body: string): string {
  return `data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${body}</svg>`,
  )}`;
}

export const SAMPLE_IMAGES: FileUIPart[] = [
  {
    type: 'file',
    mediaType: 'image/svg+xml',
    filename: 'sunset.svg',
    url: svg(
      '<defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#ff9a5a"/><stop offset="1" stop-color="#e04e39"/></linearGradient></defs>' +
        '<rect width="120" height="120" fill="url(#s)"/><circle cx="60" cy="74" r="26" fill="#ffd36b"/>' +
        '<rect y="80" width="120" height="40" fill="#2b3a67"/><path d="M0 92h120M14 102h92M34 112h52" stroke="#ffd36b" stroke-width="3" opacity=".6"/>',
    ),
  },
  {
    type: 'file',
    mediaType: 'image/svg+xml',
    filename: 'mountains.svg',
    url: svg(
      '<rect width="120" height="120" fill="#bfe3ff"/><circle cx="92" cy="28" r="12" fill="#fff4b8"/>' +
        '<path d="M0 104 38 44l24 34 16-20 42 46z" fill="#4a6fa5"/><path d="M38 44l9 14-9-4-8 6z" fill="#fff"/><rect y="104" width="120" height="16" fill="#5aa469"/>',
    ),
  },
];
