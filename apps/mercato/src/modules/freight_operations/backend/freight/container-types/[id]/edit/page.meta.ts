export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.container_types.manage'],
  pageTitle: 'Edit container type',
  pageTitleKey: 'freight_operations.container_types.form.editTitle',
  pageGroup: 'Freight',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 267,
  icon: 'package',
  navHidden: true,
  breadcrumb: [
    { label: 'Freight', labelKey: 'freight_operations.nav.group' },
    { label: 'Container types', labelKey: 'freight_operations.container_types.page.title', href: '/backend/freight/container-types' },
    { label: 'Edit container type', labelKey: 'freight_operations.container_types.form.editTitle' },
  ],
}
