export const NOTIFICATION_TEXT_COLORS = [
  { label: 'Black', value: '#111827', className: 'notification-color-black' },
  { label: 'Blue', value: '#2563eb', className: 'notification-color-blue' },
  { label: 'Red', value: '#dc2626', className: 'notification-color-red' },
  { label: 'Green', value: '#15803d', className: 'notification-color-green' },
  { label: 'Gray', value: '#475569', className: 'notification-color-gray' }
] as const;

export const NOTIFICATION_HIGHLIGHT_COLORS = [
  { label: 'Yellow', value: '#fde68a', className: 'notification-highlight-yellow' },
  { label: 'Cyan', value: '#bae6fd', className: 'notification-highlight-cyan' },
  { label: 'Pink', value: '#fecdd3', className: 'notification-highlight-pink' },
  { label: 'Mint', value: '#bbf7d0', className: 'notification-highlight-mint' }
] as const;

function colorHex(value: string): string {
  const color = value.toLowerCase().trim();
  if (/^#[0-9a-f]{6}$/.test(color)) return color;
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(color);
  if (!rgb) return '';
  const channels = rgb.slice(1).map(Number);
  if (channels.some((channel) => channel > 255)) return '';
  return '#' + channels.map((channel) => channel.toString(16).padStart(2, '0')).join('');
}

export function notificationHtmlWithColors(html: string): string {
  if (!html || !/style\s*=/i.test(html)) return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  for (const element of template.content.querySelectorAll<HTMLElement>('[style]')) {
    const color = colorHex(element.style.color);
    const match = NOTIFICATION_TEXT_COLORS.find((option) => option.value === color);
    if (match) element.classList.add(match.className);
    const background = colorHex(element.style.backgroundColor);
    const highlight = NOTIFICATION_HIGHLIGHT_COLORS.find((option) => option.value === background);
    if (highlight) element.classList.add(highlight.className);
  }
  return template.innerHTML;
}
