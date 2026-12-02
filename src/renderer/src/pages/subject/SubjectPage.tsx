import { Link } from "react-router-dom";
import { openOnKhan, type MenuCourse } from "@/api/khan";
import { learnLink } from "@/routes";
import type { SubjectView } from "./model";
import "./subject.css";

/** A subject or category listing: a white column with the title, then course link grids. */
export function SubjectPage({ view }: { view: SubjectView }) {
  return (
    <div className="subject-page">
      <h1>{view.title}</h1>
      {view.sections.map((section) => (
        <section key={section.key} className="subject-section">
          {section.title && <h2>{section.title}</h2>}
          <ul className="subject-grid">
            {section.courses.map((course) => (
              <li key={course.href}>
                <CourseLink course={course} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Courses route inside the app; Khan-only links (like Khan Kids) open on khanacademy.org. */
function CourseLink({ course }: { course: MenuCourse }) {
  if (course.nonContentLink) {
    return (
      <button type="button" className="subject-link" onClick={() => void openOnKhan(course.href)}>
        {course.translatedTitle}
      </button>
    );
  }
  return (
    <Link className="subject-link" to={learnLink(course.href)}>
      {course.translatedTitle}
    </Link>
  );
}
