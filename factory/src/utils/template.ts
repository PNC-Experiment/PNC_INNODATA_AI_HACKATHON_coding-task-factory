/** Minimal `{{TOKEN}}` renderer. Unknown tokens are left in place so mistakes are visible. */
export function renderTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, token: string) =>
    Object.prototype.hasOwnProperty.call(values, token) ? values[token] : match
  );
}

export function renderList(items: string[], marker = '- '): string {
  return items.map((item) => `${marker}${item}`).join('\n');
}

export function renderNumbered(items: string[]): string {
  return items.map((item, index) => `${index + 1}. ${item}`).join('\n');
}
