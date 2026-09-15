export function safeNextPath(value: string | null, origin: string): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  )
    return '/';
  try {
    const parsed = new URL(value, origin);
    if (
      parsed.origin !== origin ||
      parsed.pathname.startsWith('/auth/') ||
      parsed.pathname === '/login'
    )
      return '/';
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return '/';
  }
}
