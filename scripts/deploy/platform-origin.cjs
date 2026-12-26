const defaultOrigin = 'https://platform.cartjoin.com';

function platformOrigin(override) {
  const url = new URL(override || process.env.PLATFORM_PUBLIC_ORIGIN || defaultOrigin);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PLATFORM_PUBLIC_ORIGIN must be an HTTP(S) origin without a path, credentials, query or fragment.');
  }
  return url.origin;
}

module.exports = { platformOrigin };
if (require.main === module) console.log(platformOrigin());
