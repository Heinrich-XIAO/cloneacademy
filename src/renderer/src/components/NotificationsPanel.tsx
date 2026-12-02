import { getNotifications, type NotificationItem } from "@/api/notifications";
import { openOnKhan } from "@/api/khan";
import { errorMessage } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import "./NotificationsPanel.css";

const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "3 hours ago", "yesterday", "2 months ago". Falls back to a date for anything older than a year. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  if (Number.isNaN(seconds)) return "";
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 365 * 86400],
    ["month", 30 * 86400],
    ["week", 7 * 86400],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

function NotificationIcon({ tone }: { tone: NotificationItem["tone"] }) {
  return (
    <span className={`notif-icon notif-icon-${tone}`} aria-hidden>
      <svg width="14" height="14" viewBox="0 0 14 14" focusable="false">
        {tone === "badge" ? (
          <path d="M7 1.2l1.7 3.5 3.8.5-2.8 2.6.7 3.8L7 9.8 3.6 11.6l.7-3.8L1.5 5.2l3.8-.5z" fill="currentColor" />
        ) : tone === "person" ? (
          <>
            <circle cx="7" cy="4.5" r="2.5" fill="currentColor" />
            <path d="M2 12.5c.6-2.4 2.6-3.7 5-3.7s4.4 1.3 5 3.7z" fill="currentColor" />
          </>
        ) : (
          <path d="M7 1.5a3.5 3.5 0 0 0-3.5 3.5v2.4L2.4 9.8h9.2L10.5 7.4V5A3.5 3.5 0 0 0 7 1.5zM5.6 11.2a1.4 1.4 0 0 0 2.8 0z" fill="currentColor" />
        )}
      </svg>
    </span>
  );
}

/** Notifications list shown under "Notifications" in the account menu. Text only; Khan's HTML is never rendered. */
export function NotificationsPanel() {
  const notifications = useAsync(() => getNotifications(), []);

  if (notifications.loading) {
    return (
      <div className="notif-panel">
        <Loading label="Loading notifications…" />
      </div>
    );
  }
  if (notifications.error) {
    return (
      <div className="notif-panel">
        <p className="notif-status" role="alert">
          Could not load notifications: {errorMessage(notifications.error)}
        </p>
      </div>
    );
  }

  const items = notifications.data ?? [];
  if (items.length === 0) {
    return (
      <div className="notif-panel">
        <p className="notif-status">No notifications yet</p>
      </div>
    );
  }

  return (
    <div className="notif-panel">
      <ul className="notif-list">
        {items.map((item) => {
          const content = (
            <>
              <NotificationIcon tone={item.tone} />
              <span className="notif-body">
                <span className="notif-text">{item.text}</span>
                <span className="notif-date">{timeAgo(item.date)}</span>
              </span>
              {!item.read && <span className="notif-unread" role="img" aria-label="Unread" />}
            </>
          );
          return (
            <li key={item.id}>
              {item.url ? (
                <button className="notif-item" type="button" onClick={() => void openOnKhan(item.url ?? "/")}>
                  {content}
                </button>
              ) : (
                <div className="notif-item">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
