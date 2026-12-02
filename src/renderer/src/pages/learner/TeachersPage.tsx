import { useState, type FormEvent } from "react";
import { openOnKhan } from "@/api/khan";
import { getCoaches, type Coach } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { LearnerLayout } from "@/pages/learner/LearnerLayout";

const TEACHERS_PATH = "/profile/me/teachers";

export default function TeachersPage() {
  return <LearnerLayout active="teachers">{(user) => <TeachersContent kaid={user.kaid} />}</LearnerLayout>;
}

function TeachersContent({ kaid }: { kaid: string }) {
  const teachers = useAsync(() => getCoaches(kaid), [kaid]);

  return (
    <>
      <h1 className="learner-title">My teachers and tutors</h1>
      <div className="teachers-note">
        <span>Teachers have access to all of your Khan Academy data.</span>
        <span>
          Your student id is <code>{kaid}</code>
        </span>
      </div>

      {teachers.loading ? (
        <Loading label="Loading your teachers…" />
      ) : teachers.error ? (
        <ErrorState error={teachers.error} onRetry={teachers.reload} />
      ) : (
        <div className="teachers-grid">
          <div>
            <h2>Join a class</h2>
            <button className="btn btn-primary" type="button" onClick={() => void openOnKhan(TEACHERS_PATH)}>
              Enter a class code
            </button>

            <h2 className="section-gap">Add a teacher</h2>
            <AddTeacherForm />
          </div>

          <div>
            <h2>Your teachers</h2>
            <div className="teachers-list">
              {teachers.data?.coaches.length ? (
                <ul className="coach-list">
                  {teachers.data.coaches.map((coach) => (
                    <CoachRow key={coach.id} coach={coach} />
                  ))}
                </ul>
              ) : (
                <p>You have no coaches! Why not try adding one?</p>
              )}
            </div>
            {teachers.data && teachers.data.pending.length > 0 && (
              <>
                <h2 className="section-gap">Pending</h2>
                <ul className="coach-list">
                  {teachers.data.pending.map((coach) => (
                    <CoachRow key={coach.id} coach={coach} />
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Adding a teacher happens on Khan, so submitting opens the teachers page there. Nothing is sent from here. */
function AddTeacherForm() {
  const [email, setEmail] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void openOnKhan(TEACHERS_PATH);
  }

  return (
    <form className="teacher-form" onSubmit={submit}>
      <label className="field-label" htmlFor="teacher-email">
        Enter your teacher&apos;s email address:
      </label>
      <div className="teacher-row">
        <input
          id="teacher-email"
          className="input"
          type="email"
          placeholder="Email (yourteacher@example.com)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="btn btn-secondary" type="submit" disabled={email.trim() === ""}>
          Add a teacher
        </button>
      </div>
    </form>
  );
}

function CoachRow({ coach }: { coach: Coach }) {
  const name = coach.username ?? coach.nickname;
  return (
    <li>
      <button className="text-link" type="button" onClick={() => void openOnKhan(coach.profileRoot)}>
        {name}
      </button>
    </li>
  );
}
