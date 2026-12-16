import { buildAdminNav } from '../utils/nav'
import { cloneSidebarGroups } from '../sidebar/customization-helpers'

describe('expanded sidebar navigation items', () => {
  const modules = [
    {
      id: 'freight_operations',
      backendRoutes: [
        {
          pattern: '/backend/freight',
          title: 'Overview',
          group: 'Land Transportation',
          groupKey: 'freight_operations.nav.group',
          order: 200,
          navExpanded: true,
        },
        {
          pattern: '/backend/freight/orders',
          title: 'Orders',
          group: 'Land Transportation',
          groupKey: 'freight_operations.nav.group',
          order: 210,
        },
      ],
    },
    {
      id: 'other_module',
      backendRoutes: [
        { pattern: '/backend/other', title: 'Overview', group: 'Other', order: 10 },
        { pattern: '/backend/other/items', title: 'Items', group: 'Other', order: 20 },
      ],
    },
  ]

  it('marks routes declaring navExpanded and leaves other parents untouched', async () => {
    const entries = await buildAdminNav(modules, { auth: { roles: [] } })
    const freight = entries.find((entry) => entry.href === '/backend/freight')
    expect(freight?.expanded).toBe(true)
    expect(freight?.children?.map((child) => child.href)).toEqual(['/backend/freight/orders'])

    const other = entries.find((entry) => entry.href === '/backend/other')
    expect(other).toBeDefined()
    expect(Object.prototype.hasOwnProperty.call(other, 'expanded')).toBe(false)
    expect(other?.children?.map((child) => child.href)).toEqual(['/backend/other/items'])
  })

  it('preserves the expanded flag when cloning sidebar groups', async () => {
    const entries = await buildAdminNav(modules, { auth: { roles: [] } })
    const freight = entries.find((entry) => entry.href === '/backend/freight')
    const groups = cloneSidebarGroups([
      {
        id: 'freight_operations.nav.group',
        name: 'Land Transportation',
        items: [{ href: freight!.href, title: freight!.title, expanded: freight!.expanded, children: freight!.children?.map((child) => ({ href: child.href, title: child.title })) }],
      },
    ])
    expect(groups[0].items[0].expanded).toBe(true)
    expect(groups[0].items[0].children?.[0].href).toBe('/backend/freight/orders')
  })
})
