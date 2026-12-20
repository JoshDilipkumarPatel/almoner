// the sitemap. Edit it as pages are added or removed.
// This list is a convenience, not module registration.

export type NavGroup = 'primary' | 'secondary' | 'footer';

export interface NavItem {
  /** Visible link text. */
  label: string;
  /** App route, e.g. '/' or '/dashboard'. */
  href: string;
  /** Where it renders: top-nav 'primary'/'secondary', or 'footer'. */
  group: NavGroup;
  /** Group `primary` items into a dropdown: items sharing a `menu` value collapse
   *  into one "<menu> ⌄" top-bar slot (e.g. `menu: 'Resources'` on Blog/Docs/
   *  Changelog). Keeps the bar short. Ignored for 'secondary'/'footer'. */
  menu?: string;
  /** When true, render only if a session exists (see site-nav.tsx). */
  requiresAuth?: boolean;
  /** Sort key within a group (ascending); unordered items fall to the end. */
  order?: number;
}

// Keep the bar short: ~3-5 primary slots, group the tail with `menu`, push the
// rest to 'footer' (SiteNav overflows extras into a "More" dropdown). Example:
//   { label: 'Blog',    href: '/blog',    group: 'primary', menu: 'Resources' },
//   { label: 'Docs',    href: '/docs',    group: 'primary', menu: 'Resources' },
//   { label: 'Sign in', href: '/login',   group: 'secondary' },
export const navItems: NavItem[] = [
  // === PRIMARY (top bar) ================================================
  // The brand already links '/' (site-nav.tsx), so Home is included for the
  // sitemap/footer discoverability backstop and is filtered out of rendering.
  { label: 'Home', href: '/', group: 'primary', order: 0 },
  // Authenticated workspace — the quick-link target from the /dashboard overview
  // cards. requiresAuth keeps it out of the bar for signed-out visitors.
  // Inline links — one slot each.
  // Docs dropdown — collapses /docs + quickstart + reference into one slot.
  { label: 'Docs', href: '/docs', group: 'primary', menu: 'Docs', order: 4 },
  {
    label: 'Quickstart',
    href: '/docs/quickstart',
    group: 'primary',
    menu: 'Docs',
    order: 5,
  },
  {
    label: 'Reference',
    href: '/docs/reference',
    group: 'primary',
    menu: 'Docs',
    order: 6,
  },
  { label: 'Sim', href: '/sim', group: 'primary', order: 7 },
  // Explore dropdown — collapses secondary destinations into one slot so the
  // top bar stays at 5 inline slots (Pricing, Allow-list, Docs, Sim, Explore).
  { label: 'Blog', href: '/blog', group: 'primary', menu: 'Explore', order: 8 },
  { label: 'Changelog', href: '/changelog', group: 'primary', menu: 'Explore', order: 9 },
  { label: 'FAQ', href: '/faq', group: 'primary', menu: 'Explore', order: 10 },
  { label: 'Compare', href: '/compare', group: 'primary', menu: 'Explore', order: 11 },
  { label: 'MCP', href: '/mcp', group: 'primary', menu: 'Explore', order: 12 },
  { label: 'Why Almoner', href: '/why-almoner', group: 'primary', menu: 'Explore', order: 13 },

  // === SECONDARY (right cluster) ========================================
  { label: 'Workspace', href: '/dashboard', group: 'secondary', requiresAuth: true, order: 1 },
  {
    label: 'Get early access',
    href: '/#waitlist',
    group: 'secondary',
    order: 0,
  },

  // === FOOTER (discoverability backstop — every shipped page reachable here) ==
  {
    label: 'Early access',
    href: '/#waitlist',
    group: 'footer',
    order: 0,
  },
  { label: 'Docs', href: '/docs', group: 'footer', order: 1 },
  { label: 'Quickstart', href: '/docs/quickstart', group: 'footer', order: 2 },
  { label: 'Reference', href: '/docs/reference', group: 'footer', order: 3 },
  { label: 'FAQ', href: '/faq', group: 'footer', order: 5 },
  { label: 'Changelog', href: '/changelog', group: 'footer', order: 6 },
  { label: 'Blog', href: '/blog', group: 'footer', order: 7 },
  { label: 'Compare', href: '/compare', group: 'footer', order: 8 },
  { label: 'MCP', href: '/mcp', group: 'footer', order: 9 },
  { label: 'Log', href: '/log', group: 'footer', order: 10 },
  { label: 'Sim', href: '/sim', group: 'footer', order: 12 },
  { label: 'Thanks', href: '/thanks', group: 'footer', order: 13 },
  { label: 'Why Almoner', href: '/why-almoner', group: 'footer', order: 14 },
];
