"use client"

import * as React from 'react'
import { Button } from '@open-mercato/ui/primitives/button'
import { ComboboxInput } from '@open-mercato/ui/backend/inputs/ComboboxInput'
import { useT } from '@open-mercato/shared/lib/i18n/context'

const MapPointPicker = React.lazy(() => import('./MapPointPicker'))

export type OrderLocationFieldProps = {
  id: string
  value: string
  onChange: (next: string) => void
  latitude: string
  longitude: string
  onCoordinatesChange: (latitude: string, longitude: string) => void
  suggestions: string[]
  placeholder?: string
  disabled?: boolean
}

function toCoordinate(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function OrderLocationField({
  id,
  value,
  onChange,
  latitude,
  longitude,
  onCoordinatesChange,
  suggestions,
  placeholder,
  disabled,
}: OrderLocationFieldProps) {
  const t = useT()
  const [mapOpen, setMapOpen] = React.useState(false)
  const latitudeNumber = toCoordinate(latitude)
  const longitudeNumber = toCoordinate(longitude)
  const hasPin = latitudeNumber !== null && longitudeNumber !== null

  return (
    <div id={id} className="space-y-2">
      <ComboboxInput
        value={value}
        onChange={onChange}
        suggestions={suggestions}
        placeholder={placeholder}
        disabled={disabled}
        allowCustomValues
        clearable={false}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMapOpen((open) => !open)}
          disabled={disabled}
          aria-expanded={mapOpen}
        >
          {mapOpen
            ? t('freight_operations.orders.form.fields.hideMap', 'Hide map')
            : t('freight_operations.orders.form.fields.pickOnMap', 'Pick on map')}
        </Button>
        {hasPin ? (
          <>
            <span className="text-xs text-muted-foreground">
              {t('freight_operations.orders.form.fields.pinSelected', 'Pinned at {lat}, {lng}', {
                lat: latitudeNumber.toFixed(5),
                lng: longitudeNumber.toFixed(5),
              })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onCoordinatesChange('', '')}
              disabled={disabled}
            >
              {t('freight_operations.orders.form.fields.clearPin', 'Clear pin')}
            </Button>
          </>
        ) : null}
      </div>
      {mapOpen ? (
        <div className="space-y-1">
          <React.Suspense fallback={<div className="h-64 w-full rounded-lg border border-border bg-muted/30" />}>
            <MapPointPicker
              latitude={latitudeNumber}
              longitude={longitudeNumber}
              onPick={(pickedLatitude, pickedLongitude) => {
                onCoordinatesChange(pickedLatitude.toFixed(6), pickedLongitude.toFixed(6))
                if (!value.trim()) {
                  onChange(`${pickedLatitude.toFixed(5)}, ${pickedLongitude.toFixed(5)}`)
                }
              }}
            />
          </React.Suspense>
          <p className="text-xs text-muted-foreground">
            {t('freight_operations.orders.form.fields.mapHint', 'Click the map to pin the exact location.')}
          </p>
        </div>
      ) : null}
    </div>
  )
}
