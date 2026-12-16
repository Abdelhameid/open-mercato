export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.carriers.manage'],
  pageTitle: 'Carriers',
  pageTitleKey: 'freight_operations.carriers.page.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 270,
  icon: 'truck',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Carriers', labelKey: 'freight_operations.carriers.page.title' },
  ],
}
