export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.commissions.manage'],
  pageTitle: 'Edit commission rule',
  pageTitleKey: 'freight_operations.commission_rules.form.editTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 277,
  icon: 'percent',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Commission rules', labelKey: 'freight_operations.commission_rules.page.title', href: '/backend/freight/commission-rules' },
    { label: 'Edit rule', labelKey: 'freight_operations.commission_rules.form.editTitle' },
  ],
}
