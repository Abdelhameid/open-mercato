export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.read'],
  pageTitle: 'Trip abstracts',
  pageTitleKey: 'freight_operations.abstracts.page.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 280,
  icon: 'clipboard-list',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Abstracts', labelKey: 'freight_operations.abstracts.page.title' },
  ],
}
