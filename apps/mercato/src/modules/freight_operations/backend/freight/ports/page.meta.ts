export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.ports.manage'],
  pageTitle: 'Ports',
  pageTitleKey: 'freight_operations.ports.page.title',
  pageGroup: 'Freight',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 260,
  icon: 'map-pin',
  breadcrumb: [
    { label: 'Freight', labelKey: 'freight_operations.nav.group' },
    { label: 'Ports', labelKey: 'freight_operations.ports.page.title' },
  ],
}
