/**
 * The secrets of an address are not written down.
 *
 * The token of the caller travels in the address of a stream — the
 * browser cannot name itself in a header of an `EventSource`. So the
 * address of every stream carried the token of the caller.
 *
 * And that address was written to the access log of the server — so the
 * log held the session of every caller that ever opened a stream. And
 * the log is the place a secret ends up in most often: it is copied,
 * it is shipped, and it is read by people who should not see it.
 *
 * So the value of a secret in an address is replaced by the word that
 * says there was one — so the log still says that a stream carried a
 * token, and does not carry the token.
 */

/** The names of the query parameters that hold a secret. */
const SECRET_PARAMETERS = ['access_token', 'token', 'refresh_token', 'id_token', 'code'];

/**
 * The address, without the secrets it carries.
 *
 * The value of a secret is replaced by the word REDACTED — so the log
 * says that there was a secret, and not what it was.
 */
export function redactSecretsInUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  const questionMark = rawUrl.indexOf('?');
  if (questionMark === -1) return rawUrl;

  const path = rawUrl.slice(0, questionMark);
  const query = rawUrl.slice(questionMark + 1);

  const redacted = query
    .split('&')
    .map((pair) => {
      const equals = pair.indexOf('=');
      if (equals === -1) return pair;
      const name = pair.slice(0, equals);
      if (!SECRET_PARAMETERS.includes(name)) return pair;
      return `${name}=REDACTED`;
    })
    .join('&');

  return `${path}?${redacted}`;
}
