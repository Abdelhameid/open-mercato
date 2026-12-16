export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.carriers.manage'],
  pageTitle: 'New carrier',
  pageTitleKey: 'freight_operations.carriers.form.createTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 271,
  icon: 'truck',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Carriers', labelKey: 'freight_operations.carriers.page.title', href: '/backend/freight/carriers' },
    { label: 'New carrier', labelKey: 'freight_operations.carriers.form.createTitle' },
  ],
}
