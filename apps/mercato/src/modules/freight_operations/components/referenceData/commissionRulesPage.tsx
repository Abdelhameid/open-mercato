"use client"

import * as React from 'react'
import { ReferenceDataTable } from './ReferenceDataTable'
import { ReferenceDataForm } from './ReferenceDataForm'
import {
  COMMISSION_RULES_ENTITY_ID,
  COMMISSION_RULES_HREF,
  COMMISSION_RULES_RESOURCE,
  COMMISSION_RULE_FORM_DEFAULTS,
  toCommissionRuleFormValues,
  toCommissionRulePayload,
  useCommissionRuleColumns,
  useCommissionRuleFields,
  useCommissionRuleGroups,
  type CommissionRuleFormValues,
} from './commissionRules'

export function CommissionRulesTable() {
  const columns = useCommissionRuleColumns()
  return (
    <ReferenceDataTable
      title="Commission rules"
      titleKey="freight_operations.commission_rules.page.title"
      resource={COMMISSION_RULES_RESOURCE}
      entityId={COMMISSION_RULES_ENTITY_ID}
      columns={columns}
      listHref={COMMISSION_RULES_HREF}
      createLabelKey="freight_operations.commission_rules.actions.create"
      createFallback="New commission rule"
      sortField="code"
    />
  )
}

export function CommissionRuleCreateForm() {
  const fields = useCommissionRuleFields()
  const groups = useCommissionRuleGroups()
  return (
    <ReferenceDataForm
      resource={COMMISSION_RULES_RESOURCE}
      entityId={COMMISSION_RULES_ENTITY_ID}
      listHref={COMMISSION_RULES_HREF}
      fields={fields}
      groups={groups}
      defaults={COMMISSION_RULE_FORM_DEFAULTS}
      toValues={() => ({ ...COMMISSION_RULE_FORM_DEFAULTS })}
      toPayload={(values) => toCommissionRulePayload(values as CommissionRuleFormValues)}
      title="Commission rule"
      createTitle="New commission rule"
      editTitle="Edit commission rule"
      createSubmit="Create rule"
      editSubmit="Save changes"
      loadingMessage="Loading commission rule…"
    />
  )
}

export function CommissionRuleEditForm({ id }: { id: string }) {
  const fields = useCommissionRuleFields()
  const groups = useCommissionRuleGroups()
  return (
    <ReferenceDataForm
      id={id}
      resource={COMMISSION_RULES_RESOURCE}
      entityId={COMMISSION_RULES_ENTITY_ID}
      listHref={COMMISSION_RULES_HREF}
      fields={fields}
      groups={groups}
      defaults={COMMISSION_RULE_FORM_DEFAULTS}
      toValues={(row) => toCommissionRuleFormValues(row)}
      toPayload={(values) => toCommissionRulePayload(values as CommissionRuleFormValues)}
      title="Commission rule"
      createTitle="New commission rule"
      editTitle="Edit commission rule"
      createSubmit="Create rule"
      editSubmit="Save changes"
      loadingMessage="Loading commission rule…"
    />
  )
}
