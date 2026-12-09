import { useState } from "react";
import { Row, todayISO } from "./shared";
function dayOf(value: unknown) {
  if (!value) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(String(value)));
}
export { dayOf };
export default function ScheduleCalendar({
  rows,
  date,
  onDate,
}: {
  rows: Row[];
  date: string;
  onDate: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => todayISO().slice(0, 7)),
    year = Number(month.slice(0, 4)),
    number = Number(month.slice(5)),
    first = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7,
    count = new Date(Date.UTC(year, number, 0)).getUTCDate();
  function shift(step: number) {
    setMonth(
      new Date(Date.UTC(year, number - 1 + step, 1)).toISOString().slice(0, 7),
    );
  }
  return (
    <section className="ops-calendar">
      <div className="ops-toolbar">
        <button
          type="button"
          className="ops-button"
          onClick={() => shift(-1)}
          aria-label="Tháng trước"
        >
          ‹
        </button>
        <strong>
          Tháng {number}/{year}
        </strong>
        <button
          type="button"
          className="ops-button"
          onClick={() => shift(1)}
          aria-label="Tháng sau"
        >
          ›
        </button>
        <button
          type="button"
          className="ops-button"
          onClick={() => {
            setMonth(todayISO().slice(0, 7));
            onDate(todayISO());
          }}
        >
          Hôm nay
        </button>
        {date && (
          <button
            type="button"
            className="ops-button"
            onClick={() => onDate("")}
          >
            Xem tất cả ngày
          </button>
        )}
      </div>
      <div className="ops-calendar-grid">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((x) => (
          <small key={x}>{x}</small>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <span key={"blank-" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const key = month + "-" + String(i + 1).padStart(2, "0"),
            events = rows.filter(
              (r) =>
                dayOf(r.NgayHen) === key &&
                !["Hoàn tất", "Đã hủy", "Thất bại"].includes(
                  String(r.TrangThai),
                ),
            );
          return (
            <button
              type="button"
              key={key}
              className={
                date === key ? "selected" : key === todayISO() ? "today" : ""
              }
              aria-label={`${key}, ${events.length} công việc`}
              onClick={() => onDate(date === key ? "" : key)}
            >
              <span>{i + 1}</span>
              {events.length > 0 && <small>{events.length} việc</small>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
