/** @jest-environment node */
/**
 * Pins the driver form's mapping and payload.
 *
 * The failures this file exists to catch are the quiet ones: dropping `updatedAt` disables optimistic
 * locking for the whole edit surface (the list answers in snake_case, so the camelCase key is not
 * even guaranteed to be present), and mapping the row into the payload wrongly discards field values
 * on save instead of failing. The experience count has its own trap — an empty input must become
 * `null`, not `NaN`, or the schema rejects a save the operator cannot explain.
 */
import { buildDriverFormDefaults, toDriverFormValues, toDriverPayload } from '../DriverForm'
import type { DriverRow } from '../DriversTable'

const UPDATED_AT = '2026-09-27T06:00:00.000Z'
const EMPLOYEE_ID = '00000000-0000-4000-8000-000000000001'

function driver(overrides: Partial<DriverRow> = {}): DriverRow {
  return {
    id: '00000000-0000-4000-8000-000000000002',
    employee_id: EMPLOYEE_ID,
    license_number: 'SA-1234567',
    license_type: 'public',
    license_issue_date: '2024-01-15T00:00:00.000Z',
    license_expiry: '2026-12-31T00:00:00.000Z',
    medical_check_expiry: '2027-03-01T00:00:00.000Z',
    operation_card_number: 'OP-998877',
    operation_card_issue_date: '2025-02-01T00:00:00.000Z',
    operation_card_expiry: '2027-01-31T00:00:00.000Z',
    years_of_experience: 8,
    notes: 'Night shifts only',
    updated_at: UPDATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  }
}

describe('driver form initial values', () => {
  it('threads the record version into initialValues so CrudForm can derive the lock header', () => {
    expect(toDriverFormValues(driver()).updatedAt).toBe(UPDATED_AT)
  })

  it('falls back to the snake_case version the list API actually returns', () => {
    expect(toDriverFormValues(driver({ updatedAt: undefined, updated_at: UPDATED_AT })).updatedAt).toBe(UPDATED_AT)
  })

  it('degrades to null rather than undefined when the API omits the version', () => {
    expect(toDriverFormValues(driver({ updatedAt: undefined, updated_at: undefined })).updatedAt).toBeNull()
  })

  it('reduces date fields to the date part a date input accepts', () => {
    const values = toDriverFormValues(driver())
    expect(values.licenseIssueDate).toBe('2024-01-15')
    expect(values.licenseExpiry).toBe('2026-12-31')
    expect(values.medicalCheckExpiry).toBe('2027-03-01')
    expect(values.operationCardIssueDate).toBe('2025-02-01')
    expect(values.operationCardExpiry).toBe('2027-01-31')
  })

  it('converts the snake_case row into camelCase form values', () => {
    const values = toDriverFormValues(driver())

    expect(values).toMatchObject({
      employeeId: EMPLOYEE_ID,
      licenseNumber: 'SA-1234567',
      licenseType: 'public',
      operationCardNumber: 'OP-998877',
      yearsOfExperience: '8',
      notes: 'Night shifts only',
    })
    expect(values).not.toHaveProperty('license_number')
  })

  it('renders absent optional values as empty strings', () => {
    const values = toDriverFormValues(driver({
      license_type: null,
      medical_check_expiry: null,
      operation_card_number: null,
      operation_card_issue_date: null,
      operation_card_expiry: null,
      years_of_experience: null,
      notes: null,
    }))

    expect(values.licenseType).toBe('')
    expect(values.medicalCheckExpiry).toBe('')
    expect(values.operationCardNumber).toBe('')
    expect(values.operationCardIssueDate).toBe('')
    expect(values.operationCardExpiry).toBe('')
    expect(values.yearsOfExperience).toBe('')
    expect(values.notes).toBe('')
  })

  it('starts a new profile on defaults that satisfy the create schema', () => {
    expect(buildDriverFormDefaults()).toMatchObject({
      employeeId: '',
      licenseNumber: '',
      licenseIssueDate: '',
      licenseExpiry: '',
      medicalCheckExpiry: '',
      operationCardNumber: '',
      operationCardIssueDate: '',
      operationCardExpiry: '',
      yearsOfExperience: '',
      updatedAt: null,
    })
  })
})

describe('driver form payload', () => {
  it('sends the dates and the parsed experience count', () => {
    const payload = toDriverPayload({
      ...buildDriverFormDefaults(EMPLOYEE_ID),
      employeeId: EMPLOYEE_ID,
      licenseNumber: '  SA-1234567  ',
      licenseType: 'public',
      licenseIssueDate: '2024-01-15',
      licenseExpiry: '2026-12-31',
      medicalCheckExpiry: '2027-03-01',
      operationCardNumber: '  OP-998877  ',
      operationCardIssueDate: '2025-02-01',
      operationCardExpiry: '2027-01-31',
      yearsOfExperience: '8',
    })

    expect(payload).toEqual({
      employeeId: EMPLOYEE_ID,
      licenseNumber: 'SA-1234567',
      licenseType: 'public',
      licenseIssueDate: '2024-01-15',
      licenseExpiry: '2026-12-31',
      medicalCheckExpiry: '2027-03-01',
      operationCardNumber: 'OP-998877',
      operationCardIssueDate: '2025-02-01',
      operationCardExpiry: '2027-01-31',
      yearsOfExperience: 8,
      notes: null,
    })
  })

  it('accepts a numeric experience value from the form number field', () => {
    const payload = toDriverPayload({
      ...buildDriverFormDefaults(),
      licenseExpiry: '2026-12-31',
      yearsOfExperience: 5 as unknown as string,
    })
    expect(payload.yearsOfExperience).toBe(5)
  })

  it('turns an empty experience field into null rather than NaN', () => {
    const payload = toDriverPayload({ ...buildDriverFormDefaults(), licenseExpiry: '2026-12-31' })
    expect(payload.yearsOfExperience).toBeNull()
  })

  it('turns an unparseable experience field into null', () => {
    const payload = toDriverPayload({
      ...buildDriverFormDefaults(),
      licenseExpiry: '2026-12-31',
      yearsOfExperience: 'eight',
    })
    expect(payload.yearsOfExperience).toBeNull()
  })

  it('clears an optional field with null so an update can empty it', () => {
    const payload = toDriverPayload({
      ...buildDriverFormDefaults(),
      employeeId: EMPLOYEE_ID,
      licenseNumber: 'SA-1234567',
      licenseExpiry: '2026-12-31',
      medicalCheckExpiry: '',
      operationCardNumber: '   ',
      operationCardIssueDate: '',
      operationCardExpiry: '',
      notes: '   ',
    })
    expect(payload.medicalCheckExpiry).toBeNull()
    expect(payload.operationCardNumber).toBeNull()
    expect(payload.operationCardIssueDate).toBeNull()
    expect(payload.operationCardExpiry).toBeNull()
    expect(payload.notes).toBeNull()
  })

  it('never sends the record id, which belongs to the URL-bearing update call', () => {
    const payload = toDriverPayload(buildDriverFormDefaults('00000000-0000-4000-8000-000000000002'))
    expect(payload).not.toHaveProperty('id')
  })
})
