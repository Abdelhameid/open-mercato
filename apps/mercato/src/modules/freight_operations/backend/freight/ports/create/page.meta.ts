export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.ports.manage'],
  pageTitle: 'New port',
  pageTitleKey: 'freight_operations.ports.form.createTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 261,
  icon: 'map-pin',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Ports', labelKey: 'freight_operations.ports.page.title', href: '/backend/freight/ports' },
    { label: 'New port', labelKey: 'freight_operations.ports.form.createTitle' },
  ],
}
