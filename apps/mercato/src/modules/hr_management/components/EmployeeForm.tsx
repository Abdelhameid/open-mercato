"use client"

import * as React from 'react'
import { CrudForm, type CrudField, type CrudFormGroup } from '@open-mercato/ui/backend/CrudForm'
import { ErrorMessage, RecordNotFoundState } from '@open-mercato/ui/backend/detail'
import { createCrud, deleteCrud, fetchCrudList, updateCrud } from '@open-mercato/ui/backend/utils/crud'
import { withFlash } from '@open-mercato/ui/backend/utils/flash'
import { Input } from '@open-mercato/ui/primitives/input'
import { useT } from '@open-mercato/shared/lib/i18n/context'

import type { EmployeeStatus, EmploymentType, Gender, MaritalStatus, PayrollCycle } from '../data/entities'
import { employeeLabel, useDepartmentOptions, useEmployeeLabels } from './hrOptions'
import { loadActiveOrgUserOptions, resolveHrUserLabels } from './userOptions'
import type { EmployeeRow } from './EmployeesTable'

// Literal on purpose: this is a client component, so importing the command module
// (entities, ORM decorators) would drag server-only code into the browser bundle.
const ENTITY_ID = 'hr_management:hr_employee'
const LIST_HREF = '/backend/hr/employees'
const RESOURCE = 'hr_management/employees'
const COMPENSATION_RESOURCE = 'hr_management/compensations'

// Mirrors data/entities.ts; see the note in EmployeesTable.tsx.
const STATUS_VALUES: EmployeeStatus[] = ['active', 'on_leave', 'suspended', 'terminated']
const IDENTITY_VALUES: Array<'national_id' | 'iqama'> = ['national_id', 'iqama']
const EMPLOYMENT_VALUES: EmploymentType[] = ['full_time', 'part_time', 'contract', 'temporary']
const GENDER_VALUES: Gender[] = ['male', 'female']
const MARITAL_VALUES: MaritalStatus[] = ['single', 'married', 'divorced', 'widowed']
const PAYROLL_CYCLE_VALUES: PayrollCycle[] = ['monthly', 'semi_monthly', 'weekly']

const STATUS_FALLBACKS: Record<EmployeeStatus, string> = {
  active: 'Active',
  on_leave: 'On leave',
  suspended: 'Suspended',
  terminated: 'Terminated',
}

const GENDER_FALLBACKS: Record<Gender, string> = {
  male: 'Male',
  female: 'Female',
}

const MARITAL_FALLBACKS: Record<MaritalStatus, string> = {
  single: 'Single',
  married: 'Married',
  divorced: 'Divorced',
  widowed: 'Widowed',
}

const PAYROLL_CYCLE_FALLBACKS: Record<PayrollCycle, string> = {
  monthly: 'Monthly',
  semi_monthly: 'Semi-monthly',
  weekly: 'Weekly',
}

export type EmployeeFormValues = {
  id: string
  employeeNumber: string
  firstName: string
  lastName: string
  nameAr: string
  identityType: 'national_id' | 'iqama'
  nationalId: string
  nationalIdExpiry: string
  nationality: string
  dateOfBirth: string
  gender: Gender | ''
  maritalStatus: MaritalStatus | ''
  passportNumber: string
  passportExpiry: string
  gosiRegistrationNumber: string
  departmentId: string
  managerEmployeeId: string
  jobTitle: string
  employmentType: EmploymentType
  status: EmployeeStatus
  hireDate: string
  terminationDate: string
  probationEndDate: string
  contractEndDate: string
  email: string
  phone: string
  address: string
  bankName: string
  bankIban: string
  salaryNote: string
  payrollCycle: PayrollCycle
  basicSalary: string
  housingAllowance: string
  transportAllowance: string
  otherAllowance: string
  salaryCurrency: string
  userId: string
  // Carries the optimistic-lock version into `CrudForm`, which derives the
  // expected-version header from `initialValues.updatedAt` for update AND delete.
  updatedAt?: string | null
}

export type CompensationRow = {
  id: string
  employee_id: string
  effective_from?: string | null
  basic_salary?: string | null
  housing_allowance?: string | null
  transport_allowance?: string | null
  other_allowance?: string | null
  currency_code?: string | null
}

export type CompensationSnapshot = {
  basicSalary: string
  housingAllowance: string
  transportAllowance: string
  otherAllowance: string
  currencyCode: string
}

function toDateOnly(value: string | null | undefined): string {
  if (!value) return ''
  return value.length >= 10 ? value.slice(0, 10) : value
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function toAmountString(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value.trim() : String(value)
}

function normalizeAmount(value: unknown): string {
  const raw = toAmountString(value)
  if (raw.length === 0) return '0.0000'
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed.toFixed(4) : raw
}

function hasSalaryInput(values: EmployeeFormValues): boolean {
  return [values.basicSalary, values.housingAllowance, values.transportAllowance, values.otherAllowance]
    .some((value) => toAmountString(value).length > 0)
}

function compensationSnapshot(values: EmployeeFormValues): CompensationSnapshot {
  return {
    basicSalary: normalizeAmount(values.basicSalary),
    housingAllowance: normalizeAmount(values.housingAllowance),
    transportAllowance: normalizeAmount(values.transportAllowance),
    otherAllowance: normalizeAmount(values.otherAllowance),
    currencyCode: (toAmountString(values.salaryCurrency) || 'SAR').toUpperCase(),
  }
}

function compensationSnapshotFromRow(row: CompensationRow | null): CompensationSnapshot | null {
  if (!row) return null
  return {
    basicSalary: normalizeAmount(row.basic_salary),
    housingAllowance: normalizeAmount(row.housing_allowance),
    transportAllowance: normalizeAmount(row.transport_allowance),
    otherAllowance: normalizeAmount(row.other_allowance),
    currencyCode: (row.currency_code || 'SAR').toUpperCase(),
  }
}

function sameCompensationSnapshot(left: CompensationSnapshot, right: CompensationSnapshot): boolean {
  return left.basicSalary === right.basicSalary
    && left.housingAllowance === right.housingAllowance
    && left.transportAllowance === right.transportAllowance
    && left.otherAllowance === right.otherAllowance
    && left.currencyCode === right.currencyCode
}

export type CompensationWrite =
  | { action: 'skip' }
  | { action: 'update'; id: string; payload: CompensationSnapshot }
  | { action: 'create'; payload: CompensationSnapshot & { employeeId: string; effectiveFrom: string } }

/**
 * Decides what the salary fields should write through the effective-dated compensation entity.
 *
 * Nothing is written when the numbers are unchanged. A changed salary lands on today's
 * record when one already exists for today (so repeated saves do not pile up rows), and
 * otherwise opens a new record — which is what lets payroll recompute March without the
 * April raise rewriting it.
 */
export function planCompensationWrite(
  employeeId: string,
  values: EmployeeFormValues,
  currentRow: CompensationRow | null,
  effectiveFrom: string,
): CompensationWrite {
  const next = compensationSnapshot(values)
  const current = compensationSnapshotFromRow(currentRow)
  if (!currentRow && !hasSalaryInput(values)) return { action: 'skip' }
  if (current && sameCompensationSnapshot(current, next)) return { action: 'skip' }
  if (currentRow && toDateOnly(currentRow.effective_from) === todayIso()) {
    return { action: 'update', id: currentRow.id, payload: next }
  }
  return { action: 'create', payload: { employeeId, effectiveFrom, ...next } }
}

async function persistCompensation(
  employeeId: string,
  values: EmployeeFormValues,
  currentRow: CompensationRow | null,
  effectiveFrom: string,
): Promise<void> {
  const write = planCompensationWrite(employeeId, values, currentRow, effectiveFrom)
  if (write.action === 'skip') return
  if (write.action === 'update') {
    await updateCrud(COMPENSATION_RESOURCE, { id: write.id, ...write.payload })
    return
  }
  await createCrud(COMPENSATION_RESOURCE, write.payload)
}

/**
 * Maps a loaded employee row into the form's initial values.
 *
 * The list answers in snake_case (the query engine projects columns as stored) while
 * the create/update schemas speak camelCase, so both conversions live here. `updatedAt`
 * is threaded for the reason above: dropping it silently disables optimistic locking.
 */
export function toEmployeeFormValues(row: EmployeeRow): EmployeeFormValues {
  return {
    id: row.id,
    employeeNumber: row.employee_number ?? '',
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    nameAr: row.name_ar ?? '',
    identityType: row.identity_type ?? 'national_id',
    nationalId: row.national_id ?? '',
    nationalIdExpiry: toDateOnly(row.national_id_expiry),
    nationality: row.nationality ?? '',
    dateOfBirth: toDateOnly(row.date_of_birth),
    gender: row.gender ?? '',
    maritalStatus: row.marital_status ?? '',
    passportNumber: row.passport_number ?? '',
    passportExpiry: toDateOnly(row.passport_expiry),
    gosiRegistrationNumber: row.gosi_registration_number ?? '',
    departmentId: row.department_id ?? '',
    managerEmployeeId: row.manager_employee_id ?? '',
    jobTitle: row.job_title ?? '',
    employmentType: row.employment_type ?? 'full_time',
    status: row.status,
    hireDate: toDateOnly(row.hire_date),
    terminationDate: toDateOnly(row.termination_date),
    probationEndDate: toDateOnly(row.probation_end_date),
    contractEndDate: toDateOnly(row.contract_end_date),
    email: row.email ?? '',
    phone: row.phone ?? '',
    address: row.address ?? '',
    bankName: row.bank_name ?? '',
    bankIban: row.bank_iban ?? '',
    salaryNote: row.salary_note ?? '',
    payrollCycle: row.payroll_cycle ?? 'monthly',
    basicSalary: '',
    housingAllowance: '',
    transportAllowance: '',
    otherAllowance: '',
    salaryCurrency: 'SAR',
    userId: row.user_id ?? '',
    updatedAt: row.updatedAt ?? row.updated_at ?? null,
  }
}

export function buildEmployeeFormDefaults(id = ''): EmployeeFormValues {
  return {
    id,
    employeeNumber: '',
    firstName: '',
    lastName: '',
    nameAr: '',
    identityType: 'national_id',
    nationalId: '',
    nationalIdExpiry: '',
    nationality: '',
    dateOfBirth: '',
    gender: '',
    maritalStatus: '',
    passportNumber: '',
    passportExpiry: '',
    gosiRegistrationNumber: '',
    departmentId: '',
    managerEmployeeId: '',
    jobTitle: '',
    employmentType: 'full_time',
    status: 'active',
    hireDate: '',
    terminationDate: '',
    probationEndDate: '',
    contractEndDate: '',
    email: '',
    phone: '',
    address: '',
    bankName: '',
    bankIban: '',
    salaryNote: '',
    payrollCycle: 'monthly',
    basicSalary: '',
    housingAllowance: '',
    transportAllowance: '',
    otherAllowance: '',
    salaryCurrency: 'SAR',
    userId: '',
    updatedAt: null,
  }
}

function toAmountInput(value: string | null | undefined): string {
  if (!value) return ''
  const parsed = Number(value)
  return Number.isFinite(parsed) ? String(parsed) : value
}

function withCompensationValues(values: EmployeeFormValues, row: CompensationRow | null): EmployeeFormValues {
  return {
    ...values,
    basicSalary: toAmountInput(row?.basic_salary),
    housingAllowance: toAmountInput(row?.housing_allowance),
    transportAllowance: toAmountInput(row?.transport_allowance),
    otherAllowance: toAmountInput(row?.other_allowance),
    salaryCurrency: row?.currency_code ?? 'SAR',
  }
}

/**
 * Turns form values into the payload the schemas accept.
 *
 * Empty optional text becomes `null` rather than `''` so a value can be cleared on
 * update (`updateEmployeeSchema` is `partial().nullable()` for those fields), and the
 * required ones are always sent. The enums are never empty because the form offers no
 * empty option for the required ones and maps the clearable ones to `null`.
 * Salary fields are deliberately absent: they persist through `HrEmployeeCompensation`.
 */
export function toEmployeePayload(values: EmployeeFormValues): Record<string, unknown> {
  const optional = (value: string) => (value.trim().length > 0 ? value.trim() : null)
  return {
    employeeNumber: values.employeeNumber.trim(),
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    nameAr: optional(values.nameAr),
    identityType: values.identityType,
    nationalId: values.nationalId.trim(),
    nationalIdExpiry: optional(values.nationalIdExpiry),
    nationality: optional(values.nationality),
    dateOfBirth: optional(values.dateOfBirth),
    gender: values.gender ? values.gender : null,
    maritalStatus: values.maritalStatus ? values.maritalStatus : null,
    passportNumber: optional(values.passportNumber),
    passportExpiry: optional(values.passportExpiry),
    gosiRegistrationNumber: optional(values.gosiRegistrationNumber),
    departmentId: values.departmentId.length > 0 ? values.departmentId : null,
    managerEmployeeId: values.managerEmployeeId.length > 0 ? values.managerEmployeeId : null,
    jobTitle: values.jobTitle.trim(),
    employmentType: values.employmentType,
    status: values.status,
    hireDate: values.hireDate,
    terminationDate: optional(values.terminationDate),
    probationEndDate: optional(values.probationEndDate),
    contractEndDate: optional(values.contractEndDate),
    email: optional(values.email),
    phone: optional(values.phone),
    address: optional(values.address),
    bankName: optional(values.bankName),
    bankIban: optional(values.bankIban),
    salaryNote: optional(values.salaryNote),
    payrollCycle: values.payrollCycle,
    userId: optional(values.userId),
  }
}

type Translate = ReturnType<typeof useT>

async function resolveEmployeeUserLabel(value: string): Promise<string> {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const { options } = await resolveHrUserLabels([trimmed])
  return options[0]?.label ?? trimmed
}

function useEmployeeFields(
  t: Translate,
  departmentOptions: Array<{ value: string; label: string }>,
  managerOptions: Array<{ value: string; label: string }>,
): CrudField[] {
  return React.useMemo<CrudField[]>(() => [
    { id: 'employeeNumber', label: t('hr_management.employees.form.fields.employeeNumber', 'Employee number'), type: 'text', required: true },
    { id: 'firstName', label: t('hr_management.employees.form.fields.firstName', 'First name'), type: 'text', required: true },
    { id: 'lastName', label: t('hr_management.employees.form.fields.lastName', 'Last name'), type: 'text', required: true },
    { id: 'nameAr', label: t('hr_management.employees.form.fields.nameAr', 'Arabic name'), type: 'text' },
    {
      id: 'identityType',
      label: t('hr_management.employees.form.fields.identityType', 'Identity type'),
      type: 'select',
      required: true,
      options: IDENTITY_VALUES.map((value) => ({
        value,
        label: t(`hr_management.employees.identity.${value}`, value === 'iqama' ? 'Iqama' : 'National ID'),
      })),
    },
    {
      id: 'nationalId',
      label: t('hr_management.employees.form.fields.nationalId', 'Identity number'),
      type: 'custom',
      required: true,
      description: t(
        'hr_management.employees.form.fields.nationalIdHint',
        'Exactly 10 digits; letters and separators are not accepted.',
      ),
      component: ({ id, value, setValue, disabled, autoFocus }) => (
        <Input
          id={id}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => setValue(event.target.value.replace(/\D/g, '').slice(0, 10))}
          inputMode="numeric"
          maxLength={10}
          autoComplete="off"
          dir="ltr"
          disabled={disabled}
          autoFocus={autoFocus}
        />
      ),
    },
    { id: 'nationalIdExpiry', label: t('hr_management.employees.form.fields.nationalIdExpiry', 'Identity expiry'), type: 'date' },
    { id: 'nationality', label: t('hr_management.employees.form.fields.nationality', 'Nationality'), type: 'text' },
    { id: 'dateOfBirth', label: t('hr_management.employees.form.fields.dateOfBirth', 'Date of birth'), type: 'date' },
    {
      id: 'gender',
      label: t('hr_management.employees.form.fields.gender', 'Gender'),
      type: 'select',
      options: [
        { value: '', label: t('hr_management.employees.form.fields.genderNone', 'Not specified') },
        ...GENDER_VALUES.map((value) => ({
          value,
          label: t(`hr_management.employees.gender.${value}`, GENDER_FALLBACKS[value]),
        })),
      ],
    },
    {
      id: 'maritalStatus',
      label: t('hr_management.employees.form.fields.maritalStatus', 'Marital status'),
      type: 'select',
      options: [
        { value: '', label: t('hr_management.employees.form.fields.maritalStatusNone', 'Not specified') },
        ...MARITAL_VALUES.map((value) => ({
          value,
          label: t(`hr_management.employees.maritalStatus.${value}`, MARITAL_FALLBACKS[value]),
        })),
      ],
    },
    { id: 'passportNumber', label: t('hr_management.employees.form.fields.passportNumber', 'Passport number'), type: 'text' },
    { id: 'passportExpiry', label: t('hr_management.employees.form.fields.passportExpiry', 'Passport expiry'), type: 'date' },
    {
      id: 'departmentId',
      label: t('hr_management.employees.form.fields.department', 'Department'),
      type: 'select',
      options: departmentOptions,
    },
    {
      id: 'managerEmployeeId',
      label: t('hr_management.employees.form.fields.manager', 'Direct manager'),
      type: 'select',
      options: managerOptions,
    },
    { id: 'jobTitle', label: t('hr_management.employees.form.fields.jobTitle', 'Job title'), type: 'text', required: true },
    {
      id: 'employmentType',
      label: t('hr_management.employees.form.fields.employmentType', 'Employment type'),
      type: 'select',
      required: true,
      options: EMPLOYMENT_VALUES.map((value) => ({
        value,
        label: t(`hr_management.employees.employment.${value}`, value),
      })),
    },
    {
      id: 'status',
      label: t('hr_management.employees.form.fields.status', 'Status'),
      type: 'select',
      required: true,
      options: STATUS_VALUES.map((value) => ({
        value,
        label: t(`hr_management.employees.status.${value}`, STATUS_FALLBACKS[value]),
      })),
    },
    {
      id: 'gosiRegistrationNumber',
      label: t('hr_management.employees.form.fields.gosiRegistrationNumber', 'GOSI registration number'),
      type: 'text',
    },
    { id: 'hireDate', label: t('hr_management.employees.form.fields.hireDate', 'Hire date'), type: 'date', required: true },
    { id: 'terminationDate', label: t('hr_management.employees.form.fields.terminationDate', 'Termination date'), type: 'date' },
    { id: 'probationEndDate', label: t('hr_management.employees.form.fields.probationEndDate', 'Probation end date'), type: 'date' },
    { id: 'contractEndDate', label: t('hr_management.employees.form.fields.contractEndDate', 'Contract end date'), type: 'date' },
    { id: 'email', label: t('hr_management.employees.form.fields.email', 'Email'), type: 'text' },
    { id: 'phone', label: t('hr_management.employees.form.fields.phone', 'Phone'), type: 'text' },
    { id: 'address', label: t('hr_management.employees.form.fields.address', 'Address'), type: 'textarea', rows: 2 },
    { id: 'bankName', label: t('hr_management.employees.form.fields.bankName', 'Bank name'), type: 'text' },
    { id: 'bankIban', label: t('hr_management.employees.form.fields.bankIban', 'Bank IBAN'), type: 'text' },
    {
      id: 'basicSalary',
      label: t('hr_management.employees.form.fields.basicSalary', 'Basic salary'),
      type: 'number',
      description: t(
        'hr_management.employees.form.fields.basicSalaryHint',
        'Salary changes are stored as effective-dated compensation records so payroll history stays intact.',
      ),
    },
    { id: 'housingAllowance', label: t('hr_management.employees.form.fields.housingAllowance', 'Housing allowance'), type: 'number' },
    { id: 'transportAllowance', label: t('hr_management.employees.form.fields.transportAllowance', 'Transport allowance'), type: 'number' },
    { id: 'otherAllowance', label: t('hr_management.employees.form.fields.otherAllowance', 'Other allowances'), type: 'number' },
    { id: 'salaryCurrency', label: t('hr_management.employees.form.fields.salaryCurrency', 'Salary currency'), type: 'text' },
    {
      id: 'payrollCycle',
      label: t('hr_management.employees.form.fields.payrollCycle', 'Payroll cycle'),
      type: 'select',
      required: true,
      options: PAYROLL_CYCLE_VALUES.map((value) => ({
        value,
        label: t(`hr_management.employees.payrollCycle.${value}`, PAYROLL_CYCLE_FALLBACKS[value]),
      })),
    },
    { id: 'salaryNote', label: t('hr_management.employees.form.fields.salaryNote', 'Salary note'), type: 'textarea', rows: 2 },
    {
      id: 'userId',
      label: t('hr_management.employees.form.fields.userId', 'Staff user id'),
      type: 'combobox',
      loadOptions: loadActiveOrgUserOptions,
      resolveLabel: resolveEmployeeUserLabel,
      allowCustomValues: true,
      description: t(
        'hr_management.employees.form.fields.userIdHint',
        'Links this person to a staff login; time tracking and the planner match by this user.',
      ),
    },
  ], [t, departmentOptions, managerOptions])
}

function useEmployeeGroups(t: Translate): CrudFormGroup[] {
  return React.useMemo<CrudFormGroup[]>(() => [
    { id: 'name', title: t('hr_management.employees.form.groups.name'), column: 1, fields: ['employeeNumber', 'firstName', 'lastName', 'nameAr'] },
    {
      id: 'identity',
      title: t('hr_management.employees.form.groups.identity'),
      column: 2,
      fields: ['identityType', 'nationalId', 'nationalIdExpiry', 'nationality', 'dateOfBirth', 'gender', 'maritalStatus', 'passportNumber', 'passportExpiry'],
    },
    {
      id: 'employment',
      title: t('hr_management.employees.form.groups.employment'),
      column: 1,
      fields: ['departmentId', 'managerEmployeeId', 'jobTitle', 'employmentType', 'status', 'gosiRegistrationNumber'],
    },
    {
      id: 'dates',
      title: t('hr_management.employees.form.groups.dates'),
      column: 2,
      fields: ['hireDate', 'terminationDate', 'probationEndDate', 'contractEndDate'],
    },
    {
      id: 'contact',
      title: t('hr_management.employees.form.groups.contact'),
      column: 1,
      fields: ['email', 'phone', 'address', 'bankName', 'bankIban', 'userId'],
    },
    {
      id: 'salary',
      title: t('hr_management.employees.form.groups.salary'),
      column: 2,
      fields: ['basicSalary', 'housingAllowance', 'transportAllowance', 'otherAllowance', 'salaryCurrency', 'payrollCycle', 'salaryNote'],
    },
  ], [t])
}

/** Department options for the form, with an explicit empty entry so the field is clearable. */
function useSelectableDepartments(): Array<{ value: string; label: string }> {
  const t = useT()
  const { departments } = useDepartmentOptions()
  return React.useMemo(() => [
    { value: '', label: t('hr_management.employees.form.fields.departmentNone', 'Not assigned') },
    ...departments.map((department) => ({ value: department.id, label: department.name })),
  ], [departments, t])
}

function useSelectableManagers(currentEmployeeId: string): Array<{ value: string; label: string }> {
  const t = useT()
  const { employees } = useEmployeeLabels()
  return React.useMemo(() => [
    { value: '', label: t('hr_management.employees.form.fields.managerNone', 'No manager') },
    ...employees
      .filter((employee) => employee.id !== currentEmployeeId)
      .map((employee) => ({ value: employee.id, label: employeeLabel(employee) })),
  ], [employees, currentEmployeeId, t])
}

export function EmployeeCreateForm() {
  const t = useT()
  const departmentOptions = useSelectableDepartments()
  const managerOptions = useSelectableManagers('')
  const fields = useEmployeeFields(t, departmentOptions, managerOptions)
  const groups = useEmployeeGroups(t)
  const initialValues = React.useMemo(() => buildEmployeeFormDefaults(), [])
  const successRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('hr_management.employees.form.flash.saved', 'Employee saved.'), 'success'),
    [t],
  )

  return (
    <CrudForm<EmployeeFormValues>
      title={t('hr_management.employees.form.create.title', 'New employee')}
      titleHeadingLevel={1}
      backHref={LIST_HREF}
      entityId={ENTITY_ID}
      fields={fields}
      groups={groups}
      initialValues={initialValues}
      submitLabel={t('hr_management.employees.form.create.submit', 'Create employee')}
      cancelHref={LIST_HREF}
      successRedirect={successRedirect}
      onSubmit={async (values) => {
        const { result } = await createCrud<{ id?: string }>(RESOURCE, toEmployeePayload(values))
        if (result?.id) {
          await persistCompensation(result.id, values, null, values.hireDate.trim() || todayIso())
        }
      }}
    />
  )
}

export function EmployeeEditForm({ id }: { id: string }) {
  const t = useT()
  const departmentOptions = useSelectableDepartments()
  const managerOptions = useSelectableManagers(id)
  const fields = useEmployeeFields(t, departmentOptions, managerOptions)
  const groups = useEmployeeGroups(t)
  const [initial, setInitial] = React.useState<EmployeeFormValues | null>(null)
  const [initialCompensation, setInitialCompensation] = React.useState<CompensationRow | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [notFound, setNotFound] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      setNotFound(false)
      try {
        const [employees, compensations] = await Promise.all([
          fetchCrudList<EmployeeRow>(RESOURCE, { ids: String(id), pageSize: 1 }),
          fetchCrudList<CompensationRow>(COMPENSATION_RESOURCE, {
            employeeId: id,
            sortField: 'effectiveFrom',
            sortDir: 'desc',
            pageSize: 1,
          }),
        ])
        const item = employees?.items?.[0]
        if (!item) {
          if (!cancelled) setNotFound(true)
          return
        }
        const compensation = compensations?.items?.[0] ?? null
        if (!cancelled) {
          setInitialCompensation(compensation)
          setInitial(withCompensationValues(toEmployeeFormValues(item), compensation))
        }
      } catch (caught: unknown) {
        if (!cancelled) {
          if ((caught as { status?: number }).status === 404) {
            setNotFound(true)
          } else {
            setError(caught instanceof Error && caught.message ? caught.message : t('hr_management.employees.form.error.load', 'Could not load the employee.'))
          }
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [id, t])

  const successRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('hr_management.employees.form.flash.saved', 'Employee saved.'), 'success'),
    [t],
  )
  const deleteRedirect = React.useMemo(
    () => withFlash(LIST_HREF, t('hr_management.employees.form.flash.deleted', 'Employee deleted.'), 'success'),
    [t],
  )

  if (notFound) {
    return (
      <RecordNotFoundState
        label={t('hr_management.employees.form.error.notFound', 'Employee not found.')}
        backHref={LIST_HREF}
        backLabel={t('hr_management.employees.actions.backToList', 'Back to employees')}
      />
    )
  }

  if (error) return <ErrorMessage label={error} />

  return (
    <CrudForm<EmployeeFormValues>
      title={t('hr_management.employees.form.edit.title', 'Edit employee')}
      titleHeadingLevel={1}
      backHref={LIST_HREF}
      entityId={ENTITY_ID}
      fields={fields}
      groups={groups}
      initialValues={initial ?? buildEmployeeFormDefaults(id)}
      submitLabel={t('hr_management.employees.form.edit.submit', 'Save changes')}
      cancelHref={LIST_HREF}
      successRedirect={successRedirect}
      deleteRedirect={deleteRedirect}
      isLoading={loading}
      loadingMessage={t('hr_management.employees.form.loading', 'Loading employee…')}
      onSubmit={async (values) => {
        // `id` must be in the body: the route has no id segment and `updateEmployeeSchema` requires
        // it, so omitting it made every save fail validation with a 400 that the form reported as
        // "Could not save". The sibling forms already spread it in; this one did not.
        await updateCrud(RESOURCE, { id, ...toEmployeePayload(values) })
        await persistCompensation(id, values, initialCompensation, todayIso())
      }}
      onDelete={async () => {
        await deleteCrud(RESOURCE, id)
      }}
    />
  )
}
