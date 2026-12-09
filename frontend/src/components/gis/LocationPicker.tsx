
import { useState } from "react";
import { api } from "../../api/client";
import MapView, { Coordinate, MapRoute } from "./MapView";

export default function LocationPicker({
  value,
  onChange,
}: {
  value: Coordinate | null;
  onChange: (point: Coordinate & { label?: string }) => void;
}) {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<
    (Coordinate & { label: string })[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [routing, setRouting] = useState(false);
  const [route, setRoute] = useState<MapRoute | null>(null);
  const [start, setStart] = useState<Coordinate | null>(null);

  async function find() {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      setResults(
        await api(
          "/operations/geocode?q=" + encodeURIComponent(search),
        ),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không tìm được địa chỉ",
      );
    } finally {
      setBusy(false);
    }
  }

  function choose(point: Coordinate & { label?: string }) {
    onChange(point);
    setRoute(null);
  }

  function manual() {
    const y = Number(lat);
    const x = Number(lng);

    if (
      !lat.trim() ||
      !lng.trim() ||
      !Number.isFinite(y) ||
      !Number.isFinite(x) ||
      y < -90 ||
      y > 90 ||
      x < -180 ||
      x > 180
    ) {
      setError(
        "Nhập kinh độ từ -180 đến 180 và vĩ độ từ -90 đến 90.",
      );
      return;
    }

    setError("");
    choose({ lat: y, lng: x });
  }

  function getCurrentPosition(): Promise<Coordinate> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Trình duyệt không hỗ trợ định vị."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (p) => {
          resolve({
            lat: Number(p.coords.latitude.toFixed(6)),
            lng: Number(p.coords.longitude.toFixed(6)),
          });
        },
        () => {
          reject(
            new Error(
              "Không lấy được vị trí. Bạn có thể chọn điểm hoặc nhập tọa độ.",
            ),
          );
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 30000,
        },
      );
    });
  }

  async function locate() {
    try {
      const point = await getCurrentPosition();
      setError("");
      choose(point);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không lấy được vị trí.",
      );
    }
  }

  async function directions() {
    if (!value || routing) return;

    setRouting(true);
    setError("");
    setRoute(null);

    try {
      const origin = start ?? (await getCurrentPosition());

      const coordinates =
        `${origin.lng},${origin.lat};${value.lng},${value.lat}`;

      const url =
        `https://router.project-osrm.org/route/v1/driving/${coordinates}` +
        "?overview=full&geometries=geojson&steps=true";

      const response = await fetch(url, {
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        throw new Error("Dịch vụ chỉ đường không phản hồi.");
      }

      const data = (await response.json()) as {
        code: string;
        routes?: {
          distance: number;
          duration: number;
          geometry: {
            coordinates: number[][];
          };
        }[];
      };

      if (data.code !== "Ok" || !data.routes?.length) {
        throw new Error("Không tìm được tuyến đường phù hợp.");
      }

      const selected = data.routes[0];

      setStart(origin);

      setRoute({
        coordinates: selected.geometry.coordinates.map(
          ([longitude, latitude]) => ({
            lat: latitude,
            lng: longitude,
          }),
        ),
        distance: selected.distance,
        duration: selected.duration,
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không thể tính tuyến đường.",
      );
    } finally {
      setRouting(false);
    }
  }

  return (
    <div className="gis-picker">
      <div className="ops-toolbar">
        <input
          className="ops-input"
          aria-label="Tìm địa chỉ trên bản đồ"
          placeholder="Tên đường, địa điểm, quận/huyện…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void find();
            }
          }}
        />

        <button
          type="button"
          className="ops-button"
          onClick={() => void find()}
          disabled={busy || search.trim().length < 3}
        >
          {busy ? "Đang tìm…" : "Tìm địa chỉ"}
        </button>

        <button
          type="button"
          className="ops-button"
          onClick={() => void locate()}
        >
          Vị trí của tôi
        </button>
      </div>

      {results.length > 0 && (
        <ul className="gis-results">
          {results.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  choose(p);
                  setResults([]);
                }}
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <MapView
        value={value}
        onSelect={choose}
        route={route}
      />

      <div className="ops-toolbar">
        <label className="ops-field">
          Vĩ độ
          <input
            className="ops-input"
            type="number"
            min={-90}
            max={90}
            step="0.000001"
            placeholder={value ? String(value.lat) : ""}
            value={lat}
            onChange={(e) => setLat(e.target.value)}
          />
        </label>

        <label className="ops-field">
          Kinh độ
          <input
            className="ops-input"
            type="number"
            min={-180}
            max={180}
            step="0.000001"
            placeholder={value ? String(value.lng) : ""}
            value={lng}
            onChange={(e) => setLng(e.target.value)}
          />
        </label>

        <button
          type="button"
          className="ops-button"
          onClick={manual}
        >
          Dùng tọa độ nhập
        </button>
      </div>

      {value && (
        <div className="gis-route-actions">
          <p className="ops-muted">
            Đã chọn: {value.lat.toFixed(6)},{" "}
            {value.lng.toFixed(6)}
          </p>

          <button
            type="button"
            className="ops-button"
            onClick={() => void directions()}
            disabled={routing}
          >
            {routing
              ? "Đang tìm đường…"
              : "Chỉ đường trong hệ thống"}
          </button>

          {route && (
            <div className="gis-route-result">
              <p>
                <strong>Khoảng cách:</strong>{" "}
                {(route.distance / 1000).toFixed(2)} km
              </p>

              <p>
                <strong>Thời gian dự kiến:</strong>{" "}
                {Math.ceil(route.duration / 60)} phút
              </p>

              <button
                type="button"
                className="ops-button"
                onClick={() => setRoute(null)}
              >
                Xóa tuyến đường
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p
          className="ops-notice ops-error"
          role="alert"
        >
          {error}
        </p>
      )}

      <p className="ops-muted">
        Tìm địa chỉ: Photon · Dữ liệu © OpenStreetMap.
        Chỉ tìm khi bạn nhấn nút.
      </p>
    </div>
  );
}
