import type { ModuleSetupConfig } from '@open-mercato/shared/modules/setup'

export const setup: ModuleSetupConfig = {
  defaultRoleFeatures: {
    superadmin: ['backup_restore.manage'],
    admin: ['backup_restore.manage'],
  },
}

export default setup
