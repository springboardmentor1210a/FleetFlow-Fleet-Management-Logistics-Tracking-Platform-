import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function stopIcon(kind, label) {
  return L.divIcon({
    className: `route-stop-marker ${kind}`,
    html: `<span>${label}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function RouteComparisonMap({ trafficRoute = [], shortestRoute = [] }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const map = L.map(containerRef.current, { scrollWheelZoom: true }).setView([12.9, 77.5], 8);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
    }).addTo(map);
    const layers = L.layerGroup().addTo(map);
    mapRef.current = map;
    layersRef.current = layers;
    window.setTimeout(() => map.invalidateSize(), 0);
    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layersRef.current;
    if (!map || !layers) return;
    layers.clearLayers();

    const drawRoute = (route, color, dashArray) => {
      const points = route.map((point) => [point.latitude, point.longitude]);
      if (points.length > 1) L.polyline(points, { color, weight: 6, opacity: 0.88, dashArray, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
    };
    drawRoute(shortestRoute, '#4285c5', '9 7');
    drawRoute(trafficRoute, '#258b79', undefined);

    const markerPoints = new Map();
    [trafficRoute, shortestRoute].forEach((route) => route.forEach((point, index) => {
      const kind = index === 0 ? 'origin' : index === route.length - 1 ? 'destination' : 'waypoint';
      const key = `${point.node}:${kind}`;
      if (!markerPoints.has(key)) markerPoints.set(key, { ...point, kind, label: kind === 'origin' ? 'A' : kind === 'destination' ? 'B' : 'W' });
    }));
    markerPoints.forEach((point) => {
      L.marker([point.latitude, point.longitude], { icon: stopIcon(point.kind, point.label), zIndexOffset: point.kind === 'waypoint' ? 200 : 500 })
        .bindTooltip(`${point.kind === 'origin' ? 'Origin' : point.kind === 'destination' ? 'Destination' : 'Route waypoint'}: ${point.name}`)
        .addTo(layers);
    });
    const allPoints = [...trafficRoute, ...shortestRoute].map((point) => [point.latitude, point.longitude]);
    if (allPoints.length > 1) map.fitBounds(L.latLngBounds(allPoints).pad(0.12));
  }, [trafficRoute, shortestRoute]);

  return <div ref={containerRef} className="route-comparison-map" aria-label="Interactive map comparing both calculated routes" />;
}
