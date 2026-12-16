export const metadata = {
  requireAuth: true,
  requireFeatures: ['freight.commissions.manage'],
  pageTitle: 'New commission rule',
  pageTitleKey: 'freight_operations.commission_rules.form.createTitle',
  pageGroup: 'Land Transportation',
  pageGroupKey: 'freight_operations.nav.group',
  pageOrder: 276,
  icon: 'percent',
  navHidden: true,
  breadcrumb: [
    { label: 'Land Transportation', labelKey: 'freight_operations.nav.group' },
    { label: 'Commission rules', labelKey: 'freight_operations.commission_rules.page.title', href: '/backend/freight/commission-rules' },
    { label: 'New rule', labelKey: 'freight_operations.commission_rules.form.createTitle' },
  ],
}
