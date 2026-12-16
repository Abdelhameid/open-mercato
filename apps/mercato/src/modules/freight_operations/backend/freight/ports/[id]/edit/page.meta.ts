export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.ports.manage'],
  pageTitle: 'Edit port',
  pageTitleKey: 'freight_operations.ports.form.editTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 262,
  icon: 'map-pin',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Ports', labelKey: 'freight_operations.ports.page.title', href: '/backend/freight/ports' },
    { label: 'Edit port', labelKey: 'freight_operations.ports.form.editTitle' },
  ],
}
