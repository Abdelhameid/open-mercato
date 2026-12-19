import { buildOpeningBalanceImportTemplateCsv, parseOpeningBalanceImportRows } from '../openingBalanceImport'

describe('opening balance import parser', () => {
  it('parses balanced rows and totals', () => {
    const result = parseOpeningBalanceImportRows([
      { 'Account Code': '1000', 'Account Name': 'Cash', Debit: '50,000', Credit: '', Description: 'Opening cash' },
      { 'Account Code': '3000', 'Account Name': 'Capital', Debit: '', Credit: '50000.00', Description: 'Opening capital' },
    ])
    expect(result.missingRequiredHeaders).toEqual([])
    expect(result.rows.map((row) => row.errors)).toEqual([[], []])
    expect(result.rows[0].payload).toMatchObject({ accountCode: '1000', debitAmount: '50000' })
    expect(result.rows[1].payload).toMatchObject({ accountCode: '3000', creditAmount: '50000.00' })
    expect(result.totals).toEqual({ debit: '50000.00', credit: '50000.00', balanced: true })
  })

  it('flags negative, both-sided, non-numeric and missing account rows', () => {
    const result = parseOpeningBalanceImportRows([
      { accountCode: '1000', debitAmount: '-10', creditAmount: '' },
      { accountCode: '1001', debitAmount: '10', creditAmount: '5' },
      { accountCode: '1002', debitAmount: 'abc', creditAmount: '' },
      { accountCode: '', debitAmount: '10', creditAmount: '' },
    ])
    expect(result.rows[0].errors).toContain('debitAmount: must not be negative')
    expect(result.rows[1].errors.join(' | ')).toMatch(/not both/)
    expect(result.rows[2].errors.join(' | ')).toMatch(/debitAmount: not a number/)
    expect(result.rows[3].errors).toContain('accountCode: is required')
  })

  it('reports missing amount columns', () => {
    const result = parseOpeningBalanceImportRows([{ accountCode: '1000' }])
    expect(result.missingRequiredHeaders).toEqual(['debitAmount/creditAmount'])
  })

  it('builds a balanced template', () => {
    const csv = buildOpeningBalanceImportTemplateCsv()
    expect(csv).toContain('accountCode,accountName,debitAmount,creditAmount,description')
  })
})
