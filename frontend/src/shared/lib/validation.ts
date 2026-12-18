const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

/** Adds https:// when no scheme is given, as the server does. */
export function normalizeWebsite(value: string): string {
  const text = value.trim();
  if (!text) return "";
  return text.includes("://") ? text : `https://${text}`;
}

export function isValidWebsite(value: string): boolean {
  const text = normalizeWebsite(value);
  if (!text) return true;
  try {
    const url = new URL(text);
    const host = url.hostname;
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      !/\s/.test(text) &&
      (host.includes(".") || host === "localhost") &&
      !host.startsWith(".") &&
      !host.endsWith(".")
    );
  } catch {
    return false;
  }
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
