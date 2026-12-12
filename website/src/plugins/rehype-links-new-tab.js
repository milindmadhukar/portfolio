/**
 * Rehype plugin: every link in rendered markdown opens in a new tab.
 *
 * In-page anchors (`#heading`, footnote refs) are left alone. Opening the
 * table of contents in a new tab would be absurd. `noopener noreferrer`
 * stops the opened page from reaching back through `window.opener`.
 */
export function rehypeLinksNewTab() {
  const walk = (node) => {
    if (node.type === 'element' && node.tagName === 'a') {
      const href = node.properties?.href;
      if (typeof href === 'string' && href && !href.startsWith('#')) {
        node.properties.target = '_blank';
        node.properties.rel = ['noopener', 'noreferrer'];
      }
    }
    if (node.children) node.children.forEach(walk);
  };
  return (tree) => walk(tree);
}
