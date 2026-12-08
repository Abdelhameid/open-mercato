import { asFunction, asValue } from 'awilix'
import type { AppContainer } from '@open-mercato/shared/lib/di/container'
import {
  FreightCarrier,
  FreightContainerType,
  FreightDocumentSequence,
  FreightOrder,
  FreightOrderContainer,
  FreightPayment,
  FreightPort,
} from './data/entities'
import { createFreightService } from './lib/freightService'

export function register(container: AppContainer) {
  container.register({
    FreightOrder: asValue(FreightOrder),
    FreightDocumentSequence: asValue(FreightDocumentSequence),
    FreightPayment: asValue(FreightPayment),
    FreightPort: asValue(FreightPort),
    FreightContainerType: asValue(FreightContainerType),
    FreightCarrier: asValue(FreightCarrier),
    FreightOrderContainer: asValue(FreightOrderContainer),
    freightService: asFunction(createFreightService).scoped(),
  })
}
