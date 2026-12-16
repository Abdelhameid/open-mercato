export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.orders.manage'],
  pageTitle: 'Edit freight order',
  pageTitleKey: 'freight_operations.orders.form.edit.title',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 240,
  icon: 'truck',
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Orders', labelKey: 'freight_operations.orders.page.title', href: '/backend/freight/orders' },
    { label: 'Edit order', labelKey: 'freight_operations.orders.form.edit.title' },
  ],
}
