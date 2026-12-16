export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.read'],
  pageTitle: 'Land Transportation trips',
  pageTitleKey: 'freight_operations.trips.page.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 270,
  icon: 'map',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Trips', labelKey: 'freight_operations.trips.page.title' },
  ],
}
