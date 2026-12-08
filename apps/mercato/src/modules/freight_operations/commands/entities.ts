import type { CrudEventsConfig, CrudIndexerConfig } from '@open-mercato/shared/lib/crud/types'
import {
  FreightAdjustmentNote,
  FreightCarrier,
  FreightChecklistTemplate,
  FreightCommissionAccrual,
  FreightCommissionRule,
  FreightContainerType,
  FreightContract,
  FreightContractRoute,
  FreightDeliveryNote,
  FreightDocumentExtraction,
  FreightDocumentLink,
  FreightOrder,
  FreightOrderExpense,
  FreightOrderMovement,
  FreightPort,
  FreightTrip,
  FreightTripAbstract,
} from '../data/entities'

export function makeEvents<TEntity extends object>(entity: string): CrudEventsConfig<TEntity> {
  return {
    module: 'freight_operations',
    entity,
    persistent: true,
    buildPayload: ({ identifiers }) => ({
      id: identifiers.id,
      organizationId: identifiers.organizationId,
      tenantId: identifiers.tenantId,
    }),
  }
}

export function makeIndexer<TEntity extends object>(entityType: string): CrudIndexerConfig<TEntity> {
  return { entityType }
}

export const FREIGHT_ORDER_ENTITY_ID = 'freight_operations:freight_order' as const
export const FREIGHT_CONTRACT_ENTITY_ID = 'freight_operations:freight_contract' as const
export const FREIGHT_CONTRACT_ROUTE_ENTITY_ID = 'freight_operations:freight_contract_route' as const
export const FREIGHT_TRIP_ENTITY_ID = 'freight_operations:freight_trip' as const
export const FREIGHT_ABSTRACT_ENTITY_ID = 'freight_operations:freight_trip_abstract' as const
export const FREIGHT_PAYMENT_ENTITY_ID = 'freight_operations:freight_payment' as const
export const FREIGHT_DELIVERY_NOTE_ENTITY_ID = 'freight_operations:freight_delivery_note' as const
export const FREIGHT_ADJUSTMENT_NOTE_ENTITY_ID = 'freight_operations:freight_adjustment_note' as const
export const FREIGHT_CHECKLIST_TEMPLATE_ENTITY_ID = 'freight_operations:freight_checklist_template' as const
export const FREIGHT_CHECKLIST_RUN_ENTITY_ID = 'freight_operations:freight_checklist_run' as const
export const FREIGHT_PORT_ENTITY_ID = 'freight_operations:freight_port' as const
export const FREIGHT_CONTAINER_TYPE_ENTITY_ID = 'freight_operations:freight_container_type' as const
export const FREIGHT_CARRIER_ENTITY_ID = 'freight_operations:freight_carrier' as const
export const FREIGHT_ORDER_CONTAINER_ENTITY_ID = 'freight_operations:freight_order_container' as const
export const FREIGHT_ORDER_MOVEMENT_ENTITY_ID = 'freight_operations:freight_order_movement' as const
export const FREIGHT_ORDER_EXPENSE_ENTITY_ID = 'freight_operations:freight_order_expense' as const
export const FREIGHT_COMMISSION_RULE_ENTITY_ID = 'freight_operations:freight_commission_rule' as const
export const FREIGHT_COMMISSION_ACCRUAL_ENTITY_ID = 'freight_operations:freight_commission_accrual' as const
export const FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID = 'freight_operations:freight_document_extraction' as const
export const FREIGHT_DOCUMENT_LINK_ENTITY_ID = 'freight_operations:freight_document_link' as const

export const freightOrderEvents = makeEvents<FreightOrder>('order')
export const freightOrderIndexer = makeIndexer<FreightOrder>(FREIGHT_ORDER_ENTITY_ID)

export const freightContractEvents = makeEvents<FreightContract>('contract')
export const freightContractIndexer = makeIndexer<FreightContract>(FREIGHT_CONTRACT_ENTITY_ID)

export const freightContractRouteEvents = makeEvents<FreightContractRoute>('contract_route')
export const freightContractRouteIndexer = makeIndexer<FreightContractRoute>(FREIGHT_CONTRACT_ROUTE_ENTITY_ID)

export const freightTripEvents = makeEvents<FreightTrip>('trip')
export const freightTripIndexer = makeIndexer<FreightTrip>(FREIGHT_TRIP_ENTITY_ID)

export const freightAbstractEvents = makeEvents<FreightTripAbstract>('trip_abstract')
export const freightAbstractIndexer = makeIndexer<FreightTripAbstract>(FREIGHT_ABSTRACT_ENTITY_ID)

export const freightDeliveryNoteEvents = makeEvents<FreightDeliveryNote>('delivery_note')
export const freightDeliveryNoteIndexer = makeIndexer<FreightDeliveryNote>(FREIGHT_DELIVERY_NOTE_ENTITY_ID)

export const freightAdjustmentNoteEvents = makeEvents<FreightAdjustmentNote>('adjustment_note')
export const freightAdjustmentNoteIndexer = makeIndexer<FreightAdjustmentNote>(FREIGHT_ADJUSTMENT_NOTE_ENTITY_ID)

export const freightChecklistTemplateEvents = makeEvents<FreightChecklistTemplate>('checklist_template')
export const freightChecklistTemplateIndexer = makeIndexer<FreightChecklistTemplate>(FREIGHT_CHECKLIST_TEMPLATE_ENTITY_ID)

export const freightPortEvents = makeEvents<FreightPort>('port')
export const freightPortIndexer = makeIndexer<FreightPort>(FREIGHT_PORT_ENTITY_ID)

export const freightContainerTypeEvents = makeEvents<FreightContainerType>('container_type')
export const freightContainerTypeIndexer = makeIndexer<FreightContainerType>(FREIGHT_CONTAINER_TYPE_ENTITY_ID)

export const freightCarrierEvents = makeEvents<FreightCarrier>('carrier')
export const freightCarrierIndexer = makeIndexer<FreightCarrier>(FREIGHT_CARRIER_ENTITY_ID)

export const freightMovementEvents = makeEvents<FreightOrderMovement>('movement')
export const freightMovementIndexer = makeIndexer<FreightOrderMovement>(FREIGHT_ORDER_MOVEMENT_ENTITY_ID)

export const freightExpenseEvents = makeEvents<FreightOrderExpense>('expense')
export const freightExpenseIndexer = makeIndexer<FreightOrderExpense>(FREIGHT_ORDER_EXPENSE_ENTITY_ID)

export const freightCommissionRuleEvents = makeEvents<FreightCommissionRule>('commission_rule')
export const freightCommissionRuleIndexer = makeIndexer<FreightCommissionRule>(FREIGHT_COMMISSION_RULE_ENTITY_ID)

export const freightCommissionAccrualEvents = makeEvents<FreightCommissionAccrual>('commission')
export const freightCommissionAccrualIndexer = makeIndexer<FreightCommissionAccrual>(FREIGHT_COMMISSION_ACCRUAL_ENTITY_ID)

export const freightDocumentExtractionEvents = makeEvents<FreightDocumentExtraction>('document_extraction')
export const freightDocumentExtractionIndexer = makeIndexer<FreightDocumentExtraction>(FREIGHT_DOCUMENT_EXTRACTION_ENTITY_ID)

export const freightDocumentLinkEvents = makeEvents<FreightDocumentLink>('document_link')
export const freightDocumentLinkIndexer = makeIndexer<FreightDocumentLink>(FREIGHT_DOCUMENT_LINK_ENTITY_ID)
