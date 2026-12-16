export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.carriers.manage'],
  pageTitle: 'Edit carrier',
  pageTitleKey: 'freight_operations.carriers.form.editTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 272,
  icon: 'truck',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Carriers', labelKey: 'freight_operations.carriers.page.title', href: '/backend/freight/carriers' },
    { label: 'Edit carrier', labelKey: 'freight_operations.carriers.form.editTitle' },
  ],
}
