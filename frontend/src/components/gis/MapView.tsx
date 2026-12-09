
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";

export type GeoPoint = {
  id: string;
  label: string;
  address?: string;
  kind?: string;
  lat: number;
  lng: number;
  status?: string;
  date?: string;
  distance?: number;
  link?: string;
  plantCount?: number;
};

export type Coordinate = {
  lat: number;
  lng: number;
};

export type MapRoute = {
  coordinates: Coordinate[];
  distance: number;
  duration: number;
};

export default function MapView({
  points = [],
  value,
  onSelect,
  route,
  height = 360,
}: {
  points?: GeoPoint[];
  value?: Coordinate | null;
  onSelect?: (point: Coordinate) => void;
  route?: MapRoute | null;
  height?: number;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layers = useRef<LayerGroup | null>(null);
  const selection = useRef<LayerGroup | null>(null);
  const routeLayer = useRef<LayerGroup | null>(null);
  const callback = useRef(onSelect);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    callback.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    let active = true;
    let resize: ResizeObserver | undefined;

    void import("leaflet")
      .then((L) => {
        if (!active || !element.current) return;

        const instance = L.map(element.current, {
          scrollWheelZoom: false,
          zoomAnimation: false,
          fadeAnimation: false,
          markerZoomAnimation: false,
        }).setView([10.7769, 106.7009], 12);

        map.current = instance;

        L.tileLayer(
          process.env.NEXT_PUBLIC_MAP_TILE_URL ||
            "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
            attribution:
              process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
              '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
          },
        )
          .on("tileerror", () => {
            if (active) {
              setError(
                "Chưa tải được nền bản đồ. Bạn vẫn có thể nhập tọa độ và xem các điểm đã lưu.",
              );
            }
          })
          .on("tileload", () => {
            if (active) {
              setError("");
            }
          })
          .addTo(instance);

        layers.current = L.layerGroup().addTo(instance);
        selection.current = L.layerGroup().addTo(instance);
        routeLayer.current = L.layerGroup().addTo(instance);

        instance.on("click", (event) =>
          callback.current?.({
            lat: Number(event.latlng.lat.toFixed(6)),
            lng: Number(event.latlng.lng.toFixed(6)),
          }),
        );

        resize = new ResizeObserver(() => {
          if (active) {
            instance.invalidateSize({ animate: false });
          }
        });

        resize.observe(element.current);
        setReady(true);
      })
      .catch(() => {
        if (active) {
          setError("Không khởi tạo được bản đồ. Vui lòng nhập tọa độ.");
        }
      });

    return () => {
      active = false;
      resize?.disconnect();
      map.current?.stop();
      map.current?.remove();
      map.current = null;
      layers.current = null;
      selection.current = null;
      routeLayer.current = null;
    };
  }, []);

  const pointKey = JSON.stringify(points);

  useEffect(() => {
    if (!ready || !map.current || !layers.current) return;

    let active = true;

    void import("leaflet").then((L) => {
      if (!active || !map.current || !layers.current) return;

      layers.current.clearLayers();

      const valid = (JSON.parse(pointKey) as GeoPoint[]).filter(
        (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng),
      );

      for (const p of valid) {
        const popup = document.createElement("div");
        const title = document.createElement("strong");
        const description = document.createElement("p");

        title.textContent = p.label;
        description.textContent = [p.kind, p.address, p.status]
          .filter(Boolean)
          .join(" · ");

        popup.append(title, description);

        L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: "gis-pin",
            html: "<span></span>",
            iconSize: [20, 26],
            iconAnchor: [10, 26],
          }),
        })
          .bindPopup(popup)
          .addTo(layers.current);
      }

      if (valid.length && !route?.coordinates.length) {
        map.current.fitBounds(
          L.latLngBounds(
            valid.map((p) => [p.lat, p.lng] as [number, number]),
          ),
          {
            padding: [35, 35],
            maxZoom: 15,
            animate: false,
          },
        );
      }
    });

    return () => {
      active = false;
    };
  }, [ready, pointKey, route?.coordinates.length]);

  const lat = value?.lat;
  const lng = value?.lng;

  useEffect(() => {
    if (!ready) return;

    if (lat === undefined || lng === undefined) {
      selection.current?.clearLayers();
      return;
    }

    let active = true;

    void import("leaflet").then((L) => {
      if (!active || !map.current || !selection.current) return;

      selection.current.clearLayers();

      const marker = L.marker([lat, lng], {
        draggable: !!callback.current,
        icon: L.divIcon({
          className: "gis-pin selected",
          html: "<span></span>",
          iconSize: [20, 26],
          iconAnchor: [10, 26],
        }),
      }).addTo(selection.current);

      marker.on("dragend", () => {
        const p = marker.getLatLng();

        callback.current?.({
          lat: Number(p.lat.toFixed(6)),
          lng: Number(p.lng.toFixed(6)),
        });
      });

      if (!map.current.getBounds().contains([lat, lng])) {
        map.current.setView([lat, lng], 15, {
          animate: false,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [ready, lat, lng]);

  const routeKey = JSON.stringify(route ?? null);

  useEffect(() => {
    if (!ready || !map.current || !routeLayer.current) return;

    let active = true;

    void import("leaflet").then((L) => {
      if (!active || !map.current || !routeLayer.current) return;

      routeLayer.current.clearLayers();

      const currentRoute = JSON.parse(routeKey) as MapRoute | null;

      if (!currentRoute || currentRoute.coordinates.length < 2) return;

      const positions = currentRoute.coordinates
        .filter(
          (point) =>
            Number.isFinite(point.lat) &&
            Number.isFinite(point.lng),
        )
        .map(
          (point) =>
            [point.lat, point.lng] as [number, number],
        );

      if (positions.length < 2) return;

      L.polyline(positions, {
        color: "#1976d2",
        weight: 6,
        opacity: 0.85,
      }).addTo(routeLayer.current);

      L.circleMarker(positions[0], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#1976d2",
        fillOpacity: 1,
      })
        .bindTooltip("Điểm xuất phát")
        .addTo(routeLayer.current);

      L.circleMarker(positions[positions.length - 1], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#d35400",
        fillOpacity: 1,
      })
        .bindTooltip("Điểm đến")
        .addTo(routeLayer.current);

      map.current.fitBounds(L.latLngBounds(positions), {
        padding: [40, 40],
        maxZoom: 16,
        animate: false,
      });
    });

    return () => {
      active = false;
    };
  }, [ready, routeKey]);

  return (
    <div className="gis-map-shell">
      <div
        ref={element}
        className="gis-map"
        role="region"
        aria-label="Bản đồ vị trí"
        style={{ height }}
      />

      {onSelect && (
        <p className="ops-muted">
          Nhấn trên bản đồ hoặc kéo ghim để chọn vị trí.
        </p>
      )}

      {error && (
        <p role="status" className="ops-muted">
          {error}
        </p>
      )}
    </div>
  );
}
