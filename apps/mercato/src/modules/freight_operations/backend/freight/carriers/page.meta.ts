export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.carriers.manage'],
  pageTitle: 'Carriers',
  pageTitleKey: 'freight_operations.carriers.page.title',
  pageGroup: 'Freight',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 270,
  icon: 'truck',
  breadcrumb: [
    { label: 'Freight', labelKey: 'freight_operations.nav.group' },
    { label: 'Carriers', labelKey: 'freight_operations.carriers.page.title' },
  ],
}
