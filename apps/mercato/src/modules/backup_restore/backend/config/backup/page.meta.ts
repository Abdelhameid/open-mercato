import React from 'react'

const backupIcon = React.createElement(
  'svg',
  {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  React.createElement('path', { d: 'M12 3v12' }),
  React.createElement('path', { d: 'M7 10l5 5 5-5' }),
  React.createElement('path', { d: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2' }),
)

export const metadata = {
  requireAuth: true,
  requireFeatures: ['backup_restore.manage'],
  pageTitle: 'Backup & restore',
  pageTitleKey: 'backup_restore.page.title',
  pageGroup: 'System',
  pageGroupKey: 'settings.sections.system',
  pageOrder: 4,
  icon: backupIcon,
  pageContext: 'settings' as const,
  breadcrumb: [
    { label: 'Backup & restore', labelKey: 'backup_restore.page.title' },
  ],
} as const
