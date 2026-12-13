/** @jest-environment node */
/**
 * Pins the employee file mapping, its Saudi fields, and the salary write plan.
 *
 * Two failures matter here. Dropping `updatedAt` disables optimistic locking for the whole
 * edit surface. For salary, the effective-dated contract is the point: an unchanged save must
 * not open a compensation row, a change today must not pile up rows, and a change on a later
 * day must open a new record instead of rewriting payroll history.
 */
import {
  buildEmployeeFormDefaults,
  planCompensationWrite,
  toEmployeeFormValues,
  toEmployeePayload,
} from '../EmployeeForm'
import type { EmployeeRow } from '../EmployeesTable'

const UPDATED_AT = '2026-09-27T06:00:00.000Z'
const EMPLOYEE_ID = '00000000-0000-4000-8000-000000000001'
const TODAY = new Date().toISOString().slice(0, 10)

function employeeRow(overrides: Partial<EmployeeRow> = {}): EmployeeRow {
  return {
    id: EMPLOYEE_ID,
    employee_number: 'E-1',
    first_name: 'Ahmed',
    last_name: 'Ali',
    name_ar: 'أحمد علي',
    identity_type: 'iqama',
    national_id: '1234567890',
    national_id_expiry: '2027-01-01T00:00:00.000Z',
    nationality: 'Egyptian',
    date_of_birth: '1990-05-01T00:00:00.000Z',
    gender: 'male',
    marital_status: 'married',
    passport_number: 'A1234567',
    passport_expiry: '2028-01-01T00:00:00.000Z',
    gosi_registration_number: 'GOSI-1',
    department_id: null,
    manager_employee_id: null,
    job_title: 'Driver',
    employment_type: 'full_time',
    status: 'active',
    hire_date: '2024-01-01T00:00:00.000Z',
    termination_date: null,
    probation_end_date: '2024-04-01T00:00:00.000Z',
    contract_end_date: '2026-01-01T00:00:00.000Z',
    email: 'a@example.com',
    phone: '0500000000',
    address: 'Riyadh',
    bank_name: 'SNB',
    bank_iban: 'SA0000000000000000000000',
    salary_note: 'Paid on the 1st',
    payroll_cycle: 'monthly',
    user_id: null,
    updated_at: UPDATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  }
}

function compensationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '00000000-0000-4000-8000-000000000010',
    employee_id: EMPLOYEE_ID,
    effective_from: '2025-01-01',
    basic_salary: '5000.0000',
    housing_allowance: '1000.0000',
    transport_allowance: '500.0000',
    other_allowance: '0.0000',
    currency_code: 'SAR',
    ...overrides,
  }
}

describe('employee form initial values', () => {
  it('maps the Saudi employee-file fields and threads the record version', () => {
    const values = toEmployeeFormValues(employeeRow())

    expect(values.nameAr).toBe('أحمد علي')
    expect(values.nationality).toBe('Egyptian')
    expect(values.dateOfBirth).toBe('1990-05-01')
    expect(values.gender).toBe('male')
    expect(values.maritalStatus).toBe('married')
    expect(values.passportNumber).toBe('A1234567')
    expect(values.passportExpiry).toBe('2028-01-01')
    expect(values.gosiRegistrationNumber).toBe('GOSI-1')
    expect(values.probationEndDate).toBe('2024-04-01')
    expect(values.contractEndDate).toBe('2026-01-01')
    expect(values.address).toBe('Riyadh')
    expect(values.bankName).toBe('SNB')
    expect(values.salaryNote).toBe('Paid on the 1st')
    expect(values.payrollCycle).toBe('monthly')
    expect(values.updatedAt).toBe(UPDATED_AT)
  })

  it('leaves salary blank until the compensation record is loaded', () => {
    const values = toEmployeeFormValues(employeeRow())

    expect(values.basicSalary).toBe('')
    expect(values.housingAllowance).toBe('')
    expect(values.salaryCurrency).toBe('SAR')
  })
})

describe('employee payload', () => {
  it('sends the Saudi fields, maps cleared text to null, and omits salary', () => {
    const payload = toEmployeePayload({
      ...buildEmployeeFormDefaults(),
      employeeNumber: ' E-1 ',
      firstName: ' Ahmed ',
      lastName: ' Ali ',
      nationalId: ' 1234567890 ',
      jobTitle: ' Driver ',
      hireDate: '2024-01-01',
      nameAr: '   ',
      nationality: ' Egyptian ',
      gender: 'male',
      maritalStatus: '',
      payrollCycle: 'weekly',
      salaryNote: '   ',
      basicSalary: '5000',
    })

    expect(payload.employeeNumber).toBe('E-1')
    expect(payload.nationality).toBe('Egyptian')
    expect(payload.gender).toBe('male')
    expect(payload.maritalStatus).toBeNull()
    expect(payload.payrollCycle).toBe('weekly')
    expect(payload.nameAr).toBeNull()
    expect(payload.salaryNote).toBeNull()
    expect(payload).not.toHaveProperty('basicSalary')
    expect(payload).not.toHaveProperty('salaryCurrency')
  })
})

describe('salary compensation write plan', () => {
  it('skips when there is no compensation and the salary fields were left empty', () => {
    expect(planCompensationWrite(EMPLOYEE_ID, buildEmployeeFormDefaults(), null, TODAY)).toEqual({ action: 'skip' })
  })

  it('creates the first compensation with the employee and effective date', () => {
    const plan = planCompensationWrite(
      EMPLOYEE_ID,
      { ...buildEmployeeFormDefaults(), basicSalary: '5000' },
      null,
      TODAY,
    )

    expect(plan).toEqual({
      action: 'create',
      payload: {
        employeeId: EMPLOYEE_ID,
        effectiveFrom: TODAY,
        basicSalary: '5000.0000',
        housingAllowance: '0.0000',
        transportAllowance: '0.0000',
        otherAllowance: '0.0000',
        currencyCode: 'SAR',
      },
    })
  })

  it('skips an unchanged salary so repeated saves do not open new records', () => {
    const plan = planCompensationWrite(
      EMPLOYEE_ID,
      {
        ...buildEmployeeFormDefaults(),
        basicSalary: '5000',
        housingAllowance: '1000',
        transportAllowance: '500',
        otherAllowance: '0',
        salaryCurrency: 'SAR',
      },
      compensationRow(),
      TODAY,
    )

    expect(plan).toEqual({ action: 'skip' })
  })

  it('updates the record already effective today instead of stacking rows', () => {
    const plan = planCompensationWrite(
      EMPLOYEE_ID,
      { ...buildEmployeeFormDefaults(), basicSalary: '6000' },
      compensationRow({ id: 'comp-today', effective_from: TODAY }),
      TODAY,
    )

    expect(plan.action).toBe('update')
    if (plan.action === 'update') {
      expect(plan.id).toBe('comp-today')
      expect(plan.payload.basicSalary).toBe('6000.0000')
    }
  })

  it('opens a new effective-dated record when the salary changes on a later day', () => {
    const plan = planCompensationWrite(
      EMPLOYEE_ID,
      { ...buildEmployeeFormDefaults(), basicSalary: '6000' },
      compensationRow({ effective_from: '2025-01-01' }),
      TODAY,
    )

    expect(plan.action).toBe('create')
    if (plan.action === 'create') {
      expect(plan.payload.effectiveFrom).toBe(TODAY)
      expect(plan.payload.basicSalary).toBe('6000.0000')
    }
  })
})
