import type { ModuleInfo } from '@open-mercato/shared/modules/registry'

export const metadata: ModuleInfo = {
  name: 'backup_restore',
  title: 'Backup & Restore',
  version: '0.1.0',
  description: 'Organization-scoped backup and restore of database records.',
  author: 'Open Mercato Team',
  license: 'MIT',
  ejectable: true,
}

export { features } from './acl'
