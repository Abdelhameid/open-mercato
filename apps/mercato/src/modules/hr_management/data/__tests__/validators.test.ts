/** @jest-environment node */
/**
 * Pins the Saudi national-ID rule: exactly ten digits, never letters or separators.
 *
 * The employee file and the driver-roster command are two doors into `hr_employees`,
 * so both schemas must reject the same malformed IDs.
 */
import { createDriverRosterSchema, createEmployeeSchema } from '../validators'

const EMPLOYEE = {
  employeeNumber: 'E-1',
  firstName: 'Ahmed',
  lastName: 'Ali',
  nationalId: '1234567890',
  jobTitle: 'Driver',
  hireDate: '2024-01-01',
}

const DRIVER = {
  fullName: 'Ahmed Ali',
  nationalId: '1234567890',
  licenseNumber: 'SA-1',
  licenseExpiry: '2026-12-31',
  phone: '0500000000',
}

describe('employee national ID validation', () => {
  it('accepts exactly ten digits', () => {
    expect(createEmployeeSchema.safeParse(EMPLOYEE).success).toBe(true)
    expect(createDriverRosterSchema.safeParse(DRIVER).success).toBe(true)
  })

  it.each([
    ['letters', 'ABCDEFGHIJ'],
    ['mixed letters and digits', '12345ABCDE'],
    ['a separator', '123-456789'],
    ['nine digits', '123456789'],
    ['eleven digits', '12345678901'],
    ['empty', ''],
  ])('rejects %s', (_label, nationalId) => {
    expect(createEmployeeSchema.safeParse({ ...EMPLOYEE, nationalId }).success).toBe(false)
    expect(createDriverRosterSchema.safeParse({ ...DRIVER, nationalId }).success).toBe(false)
  })
})
