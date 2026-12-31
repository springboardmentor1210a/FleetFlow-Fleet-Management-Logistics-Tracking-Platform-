import { useEffect, useRef, useState } from 'react'

let mapsApiPromise
const routeColors = ['#42d9ff', '#a88bff', '#ffbd5b', '#64e8a4', '#ff7d9d']
const destinationPinSvg = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="32" viewBox="0 0 24 32"><path fill="#42d9ff" stroke="#06204a" stroke-width="1.5" d="M12 1C6.5 1 2 5.5 2 11c0 7.2 10 19 10 19s10-11.8 10-19C22 5.5 17.5 1 12 1z"/><circle cx="12" cy="11" r="3.5" fill="#06204a"/></svg>'
)

function loadGoogleMaps(apiKey) {
  if (window.google?.maps) return Promise.resolve(window.google.maps)
  if (mapsApiPromise) return mapsApiPromise

  mapsApiPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&libraries=geometry`
    script.async = true
    script.defer = true
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps)
      else reject(new Error('Google Maps did not initialize. Check the browser key and enabled APIs.'))
    }
    script.onerror = () => reject(new Error('Google Maps could not be loaded. Check your network and browser key.'))
    document.head.appendChild(script)
  }).catch(error => {
    mapsApiPromise = null
    throw error
  })

  return mapsApiPromise
}

export default function LiveShipmentMap({ shipments }) {
  const mapElement = useRef(null)
  const map = useRef(null)
  const markers = useRef(new Map())
  const routes = useRef(new Map())
  const infoWindow = useRef(null)
  const hasFittedBounds = useRef(false)
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState('')
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY

  useEffect(() => {
    if (!apiKey) return undefined

    let cancelled = false
    loadGoogleMaps(apiKey).then(maps => {
      if (cancelled || !mapElement.current) return
      map.current = new maps.Map(mapElement.current, {
        center: { lat: 20, lng: 0 },
        zoom: 2,
        mapTypeControl: false,
        streetViewControl: false,
        clickableIcons: false,
      })
      infoWindow.current = new maps.InfoWindow()
      setMapReady(true)
    }).catch(error => {
      if (!cancelled) setMapError(error.message)
    })

    return () => {
      cancelled = true
      markers.current.forEach(marker => marker.setMap(null))
      routes.current.forEach(route => route.setMap(null))
      markers.current.clear()
      routes.current.clear()
      infoWindow.current?.close()
      map.current = null
      setMapReady(false)
    }
  }, [apiKey])

  useEffect(() => {
    if (!mapReady || !map.current || !window.google?.maps) return

    const maps = window.google.maps
    const bounds = new maps.LatLngBounds()
    const markerIds = new Set()
    const routeIds = new Set()
    let hasBounds = false
    let routeChanged = false

    shipments.forEach((shipment, index) => {
      if (shipment.destination_latitude != null && shipment.destination_longitude != null) {
        markerIds.add(shipment.id)
        const position = { lat: shipment.destination_latitude, lng: shipment.destination_longitude }
        let marker = markers.current.get(shipment.id)
        if (!marker) {
          marker = new maps.Marker({
            map: map.current,
            title: `${shipment.tracking_number} · Destination: ${shipment.destination_name}`,
            icon: {
              url: `data:image/svg+xml;charset=UTF-8,${destinationPinSvg}`,
              scaledSize: new maps.Size(18, 24),
              anchor: new maps.Point(9, 24),
            },
          })
          marker.addListener('click', () => {
            const content = document.createElement('div')
            content.textContent = marker.getTitle()
            infoWindow.current.setContent(content)
            infoWindow.current.open({ map: map.current, anchor: marker })
          })
          markers.current.set(shipment.id, marker)
        }
        marker.setPosition(position)
        marker.setTitle(`${shipment.tracking_number} · ${shipment.destination_name} · ${shipment.status}`)
        bounds.extend(position)
        hasBounds = true
      }

      if (shipment.route_polyline && maps.geometry?.encoding) {
        routeIds.add(shipment.id)
        const color = routeColors[index % routeColors.length]
        const existing = routes.current.get(shipment.id)
        if (!existing || existing.encoded !== shipment.route_polyline) {
          routeChanged = true
          existing?.line.setMap(null)
          const path = maps.geometry.encoding.decodePath(shipment.route_polyline)
          const line = new maps.Polyline({
            path,
            geodesic: true,
            strokeColor: color,
            strokeOpacity: 0.85,
            strokeWeight: 4,
            map: map.current,
          })
          routes.current.set(shipment.id, { encoded: shipment.route_polyline, line })
          path.forEach(point => bounds.extend(point))
          if (path.length) hasBounds = true
        } else {
          existing.line.setOptions({ strokeColor: color })
        }
      }
    })

    markers.current.forEach((marker, id) => {
      if (!markerIds.has(id)) {
        marker.setMap(null)
        markers.current.delete(id)
      }
    })
    routes.current.forEach((route, id) => {
      if (!routeIds.has(id)) {
        route.line.setMap(null)
        routes.current.delete(id)
      }
    })

    if (hasBounds && (!hasFittedBounds.current || routeChanged)) {
      map.current.fitBounds(bounds, 48)
      hasFittedBounds.current = true
    }
  }, [mapReady, shipments])

  if (!apiKey) {
    return <div className="live-map-placeholder" role="status">
      <strong>Google Maps needs a browser API key</strong>
      <span>Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in the root environment file and enable Maps JavaScript API.</span>
    </div>
  }

  return <div className="live-map-frame">
    <div className="live-map-canvas" ref={mapElement} aria-label="Map of active shipment locations and optimized routes"/>
    {mapError && <div className="live-map-error" role="alert">{mapError}</div>}
    {mapReady && shipments.length > 0 && !shipments.some(shipment => shipment.destination_latitude != null || shipment.route_polyline) &&
      <div className="live-map-empty">No shipment destinations or optimized routes are available.</div>}
  </div>
}
