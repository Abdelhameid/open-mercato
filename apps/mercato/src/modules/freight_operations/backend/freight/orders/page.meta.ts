export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.read'],
  pageTitle: 'Land Transportation orders',
  pageTitleKey: 'freight_operations.orders.page.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 210,
  icon: 'truck',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Orders', labelKey: 'freight_operations.orders.page.title' },
  ],
}
