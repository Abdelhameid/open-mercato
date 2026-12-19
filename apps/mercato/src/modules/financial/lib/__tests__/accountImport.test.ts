import { buildAccountImportTemplateCsv, parseAccountImportRows } from '../accountImport'

describe('financial account import parser', () => {
  it('parses aliases, enum aliases, booleans and defaults currency to SAR', () => {
    const result = parseAccountImportRows([
      {
        'Account Code': '1000',
        'Account Name': 'Cash on hand',
        Class: 'Assets',
        'Normal Balance': 'Dr',
        Active: 'yes',
        Reconciliation: 'no',
        'Parent Code': '',
        Country: 'sa',
      },
    ])
    expect(result.missingRequiredHeaders).toEqual([])
    expect(result.rows).toHaveLength(1)
    expect(result.rows[0].errors).toEqual([])
    expect(result.rows[0].payload).toMatchObject({
      code: '1000',
      name: 'Cash on hand',
      accountClass: 'asset',
      normalBalance: 'debit',
      currencyCode: 'SAR',
      isActive: true,
      isReconciliationRequired: false,
      countryCode: 'SA',
    })
  })

  it('reports invalid enum, country and missing fields', () => {
    const result = parseAccountImportRows([
      { code: '1000', name: '', accountClass: 'income', normalBalance: 'sideways', countryCode: 'SAU' },
    ])
    expect(result.missingRequiredHeaders).toEqual([])
    expect(result.rows[0].errors.join(' | ')).toMatch(/expected one of asset/)
    expect(result.rows[0].errors.join(' | ')).toMatch(/expected debit or credit/)
    expect(result.rows[0].errors.join(' | ')).toMatch(/two-letter country code/)
    expect(result.rows[0].errors.join(' | ')).toMatch(/name: is required/)
  })

  it('builds a template with the expected columns', () => {
    const csv = buildAccountImportTemplateCsv()
    const [header] = csv.split('\n')
    expect(header).toBe('code,name,accountClass,normalBalance,currencyCode,accountType,parentCode,description,isActive,isReconciliationRequired,countryCode')
  })
})
