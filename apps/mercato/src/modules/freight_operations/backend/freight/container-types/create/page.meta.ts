export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.container_types.manage'],
  pageTitle: 'New container type',
  pageTitleKey: 'freight_operations.container_types.form.createTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 266,
  icon: 'package',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Container types', labelKey: 'freight_operations.container_types.page.title', href: '/backend/freight/container-types' },
    { label: 'New container type', labelKey: 'freight_operations.container_types.form.createTitle' },
  ],
}
