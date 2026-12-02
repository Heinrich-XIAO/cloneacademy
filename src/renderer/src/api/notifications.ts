// Notifications for the account menu. Khan returns many notification types; we keep the text and the link.
import { call } from "@/api/khan";

type Named = { nickname?: string | null; translatedStandaloneTitle?: string | null };

type RawNotification = {
  __typename: string;
  urlsafeKey: string;
  date: string;
  read: boolean;
  url: string | null;
  // Fields below exist on some notification types only.
  badge?: { description: string } | null;
  badgeNotifications?: { badge: { description: string } }[];
  coachee?: Named | null;
  coach?: Named | null;
  student?: Named | null;
  authorNickname?: string | null;
  contentTitle?: string | null;
  numAssignments?: number | null;
  focusTranslatedTitle?: string | null;
  translatedProgramTitle?: string | null;
  curationNodeTranslatedTitle?: string | null;
  masteryPercentage?: number | null;
  unit?: Named | null;
  course?: Named | null;
  name?: string | null;
  text?: string | null;
};

export type NotificationItem = {
  id: string;
  /** ISO timestamp. */
  date: string;
  read: boolean;
  /** Where the notification points on khanacademy.org, e.g. "/profile/…/badges". Null when there is none. */
  url: string | null;
  /** "badge" | "person" | "info" — picks the icon tint. */
  tone: "badge" | "person" | "info";
  /** Plain text. Khan's HTML is never rendered, only read as strings. */
  text: string;
};

function describe(n: RawNotification): { tone: NotificationItem["tone"]; text: string } {
  switch (n.__typename) {
    case "GroupedBadgeNotification": {
      const names = [...new Set((n.badgeNotifications ?? []).map((b) => b.badge.description))];
      return { tone: "badge", text: `You earned ${names.join(", ")}` };
    }
    case "BadgeNotification":
      return { tone: "badge", text: `You earned ${n.badge?.description ?? "a badge"}` };
    case "AvatarNotification":
      return { tone: "badge", text: `New avatar unlocked: ${n.name ?? ""}`.trim() };
    case "ThreadCreatedNotification":
      return { tone: "person", text: `${n.coachee?.nickname ?? "A student"} started a thread` };
    case "CoachRequestNotification":
      return { tone: "person", text: `${n.coach?.nickname ?? "Someone"} asked to coach you` };
    case "CoachRequestAcceptedNotification":
      return { tone: "person", text: `${n.student?.nickname ?? "A student"} accepted your coach request` };
    case "ProgramFeedbackNotification":
      return { tone: "person", text: `${n.authorNickname ?? "Someone"} left feedback on ${n.translatedProgramTitle ?? "your program"}` };
    case "ResponseFeedbackNotification":
      return { tone: "person", text: `${n.authorNickname ?? "Someone"} responded on ${n.focusTranslatedTitle ?? "your question"}` };
    case "AssignmentCreatedNotification":
      return { tone: "info", text: `New assignment: ${n.contentTitle ?? "untitled"}` };
    case "AssignmentDueDateNotification":
      return { tone: "info", text: `Assignment due: ${n.contentTitle ?? "untitled"}` };
    case "CourseMasteryGoalCreatedNotification":
      return { tone: "info", text: `New goal in ${n.curationNodeTranslatedTitle ?? "a course"}` };
    case "UnitMasteryGoalCreatedNotification":
      return { tone: "info", text: `New goal in ${n.unit?.translatedStandaloneTitle ?? "a unit"}` };
    case "UnitMasteryDueDateCreatedNotification":
    case "CourseMasteryDueDateCreatedNotification":
      return { tone: "info", text: `A goal is due in ${n.unit?.translatedStandaloneTitle ?? n.course?.translatedStandaloneTitle ?? "your course"}` };
    case "MasteryGoalDueDateApproachingCreatedNotification":
      return { tone: "info", text: "A goal is due soon" };
    case "ModeratorNotification":
      return { tone: "info", text: n.text ?? "Message from a moderator" };
    default:
      return { tone: "info", text: "New notification" };
  }
}

/** The signed-in user's latest notifications, newest first as Khan sends them. */
export async function getNotifications(): Promise<NotificationItem[]> {
  const d = await call<{ user: { notifications: { notifications: RawNotification[] } } | null }>("getNotificationsForUser", {});
  const list = d.user?.notifications.notifications ?? [];
  return list.map((n) => {
    const { tone, text } = describe(n);
    return { id: n.urlsafeKey, date: n.date, read: n.read, url: n.url, tone, text };
  });
}
