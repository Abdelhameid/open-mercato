export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.container_types.manage'],
  pageTitle: 'Container types',
  pageTitleKey: 'freight_operations.container_types.page.title',
  pageGroup: 'Freight',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 265,
  icon: 'package',
  breadcrumb: [
    { label: 'Freight', labelKey: 'freight_operations.nav.group' },
    { label: 'Container types', labelKey: 'freight_operations.container_types.page.title' },
  ],
}
