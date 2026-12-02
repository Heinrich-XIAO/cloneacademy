// Khan Academy GraphQL operations this app is allowed to call.
//
// Each name must exist in Khan's frontend so `bun run harvest` can find its exact
// query text and safelist hash. The main process refuses any name not listed.
export const OPERATIONS = {
  // Account
  getFullUserProfile: "query",
  StreakQuery: "query",
  SkillsToProficient_OverallProficiency: "query",
  SkillsToProficient_CourseProficiency: "query",
  SkillsToProficient_UnitRecommendations: "query",
  SkillsToProficient_LearnerRecommendations: "query",
  avatarDataForProfile: "query",
  getProfileWidgets: "query",
  getCombinedBadges: "query",
  getPublicBadgesForProfiles: "query",
  getUserCoaches: "query",
  getNotificationsForUser: "query",
  MyCourses: "query",
  setUserCourses: "mutation",
  ActivitySessionsV2Query: "query",
  AuthCookieMutation: "mutation",
  loginWithPasswordMutation: "mutation",
  loginWithPasswordAndTwoFactorCodeMutation: "mutation",

  // Browsing content
  learnMenuTopicsQuery: "query",
  ContentRouteCourseData: "query",
  ContentRouteLessonAndContentData: "query",
  getIndexedContentSearchResults: "query",

  // Progress
  courseProgressQuery: "query",
  getLearnMenuProgress: "query",
  userProgressForLesson: "query",
  getLastSecond: "query",
  updateUserVideoProgress: "mutation",
  updateUserArticleProgress: "mutation",

  // Practice
  getOrCreatePracticeTask: "mutation",
  getAssessmentItemByProblemNumber: "query",
  getAssessmentItemById: "query",
  attemptProblem: "mutation",

  // Assessments (quizzes, unit tests, course challenge)
  getOrCreateExerciseTask: "mutation",
  getEotQuizCardDetails: "query",
  getEotTestCardDetails: "query",
  getEotCCCardDetails: "query",
  getAssessmentItemForLegacyQuiz: "query",
} as const;

export type OperationName = keyof typeof OPERATIONS;

export function isOperationName(name: unknown): name is OperationName {
  return typeof name === "string" && Object.hasOwn(OPERATIONS, name);
}
