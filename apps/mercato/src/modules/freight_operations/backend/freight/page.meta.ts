export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.read'],
  pageTitle: 'Land Transportation overview',
  pageTitleKey: 'freight_operations.dashboard.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 200,
  icon: 'gauge',
  navExpanded: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Overview', labelKey: 'freight_operations.dashboard.title' },
  ],
}
