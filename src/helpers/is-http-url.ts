/** True when the whole value is a single http(s) link. */
export const isHttpUrl = (value: string): boolean => {
  const trimmed = value.trim();

  // The URL parser drops newlines and encodes spaces, so without this a
  // recipe that merely starts with a link would count as one
  if (/\s/.test(trimmed)) {
    return false;
  }

  try {
    const { protocol } = new URL(trimmed);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};
