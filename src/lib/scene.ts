/** Only the six main sections and the homepage open under the navigation. */
export function hasOpening(path: string) {
  return ['/', '/talks', '/blog', '/projects', '/book', '/about', '/media'].includes(path.replace(/\/$/, '') || '/');
}
