export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.container_types.manage'],
  pageTitle: 'Container types',
  pageTitleKey: 'freight_operations.container_types.page.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 265,
  icon: 'package',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Container types', labelKey: 'freight_operations.container_types.page.title' },
  ],
}
