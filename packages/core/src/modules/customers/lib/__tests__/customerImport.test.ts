import {
  buildCustomerImportTemplateCsv,
  parseCustomerImportRows,
} from '../customerImport'

describe('customers import parser', () => {
  it('parses people including a derived name from full name', () => {
    const result = parseCustomerImportRows('person', [
      { 'Full Name': 'Ahmed Alharbi', Email: 'ahmed@example.com', Phone: '+966500000000', Title: 'Manager' },
    ])
    expect(result.missingRequiredHeaders).toEqual([])
    expect(result.rows[0].errors).toEqual([])
    expect(result.rows[0].payload).toMatchObject({
      firstName: 'Ahmed',
      lastName: 'Alharbi',
      primaryEmail: 'ahmed@example.com',
      jobTitle: 'Manager',
    })
    expect(result.rows[0].payload).not.toHaveProperty('fullName')
    const direct = parseCustomerImportRows('person', [{ firstName: 'Sara', lastName: 'Ali', primaryEmail: 'sara@example.com' }])
    expect(direct.rows[0].payload).toMatchObject({ firstName: 'Sara', lastName: 'Ali' })
  })

  it('requires first and last name when no full name column exists', () => {
    const result = parseCustomerImportRows('person', [{ firstName: 'Ahmed' }])
    expect(result.missingRequiredHeaders).toContain('lastName')
    expect(result.rows[0].errors).toContain('lastName: is required')
  })

  it('parses companies and coerces numeric revenue strings', () => {
    const result = parseCustomerImportRows('company', [
      { 'Company Name': 'Example Logistics', 'Annual Revenue': '1,250,000.50', Industry: 'Transport' },
    ])
    expect(result.missingRequiredHeaders).toEqual([])
    expect(result.rows[0].errors).toEqual([])
    expect(result.rows[0].payload).toMatchObject({
      displayName: 'Example Logistics',
      annualRevenue: '1250000.50',
      industry: 'Transport',
    })
  })

  it('reports unknown headers and builds templates', () => {
    const result = parseCustomerImportRows('company', [{ 'Company Name': 'Acme', Foo: 'bar' }])
    expect(result.unknownHeaders).toEqual(['Foo'])
    expect(buildCustomerImportTemplateCsv('person').startsWith('firstName,lastName')).toBe(true)
    expect(buildCustomerImportTemplateCsv('company').startsWith('displayName,primaryEmail')).toBe(true)
  })
})
