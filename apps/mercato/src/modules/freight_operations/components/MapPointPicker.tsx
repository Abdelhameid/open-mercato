"use client"

import * as React from 'react'
import 'leaflet/dist/leaflet.css'
import type { CircleMarker, Map as LeafletMap } from 'leaflet'

const DEFAULT_CENTER: [number, number] = [24.7136, 46.6753]

export type MapPointPickerProps = {
  latitude: number | null
  longitude: number | null
  onPick: (latitude: number, longitude: number) => void
}

export default function MapPointPicker({ latitude, longitude, onPick }: MapPointPickerProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const mapRef = React.useRef<LeafletMap | null>(null)
  const markerRef = React.useRef<CircleMarker | null>(null)
  const onPickRef = React.useRef(onPick)
  const initialPositionRef = React.useRef<[number, number] | null>(
    typeof latitude === 'number' && typeof longitude === 'number' ? [latitude, longitude] : null,
  )
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    onPickRef.current = onPick
  }, [onPick])

  React.useEffect(() => {
    let cancelled = false
    async function initialize() {
      if (!containerRef.current || mapRef.current) return
      const L = await import('leaflet')
      if (cancelled || !containerRef.current) return
      const initial = initialPositionRef.current
      const map = L.map(containerRef.current, { zoomControl: true }).setView(initial ?? DEFAULT_CENTER, initial ? 12 : 6)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map)
      map.on('click', (event) => {
        onPickRef.current(event.latlng.lat, event.latlng.lng)
      })
      mapRef.current = map
      if (!cancelled) setReady(true)
    }
    void initialize()
    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [])

  React.useEffect(() => {
    if (!ready) return
    let cancelled = false
    async function refreshMarker() {
      const currentMap = mapRef.current
      if (!currentMap) return
      const L = await import('leaflet')
      if (cancelled || !mapRef.current) return
      if (markerRef.current) {
        mapRef.current.removeLayer(markerRef.current)
        markerRef.current = null
      }
      if (typeof latitude === 'number' && typeof longitude === 'number') {
        markerRef.current = L.circleMarker([latitude, longitude], { radius: 8, weight: 2 }).addTo(mapRef.current)
        mapRef.current.setView([latitude, longitude], Math.max(mapRef.current.getZoom(), 10))
      }
    }
    void refreshMarker()
    return () => { cancelled = true }
  }, [latitude, longitude, ready])

  return <div ref={containerRef} className="h-64 w-full rounded-lg border border-border bg-muted/30" />
}
