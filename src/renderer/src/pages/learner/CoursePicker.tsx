import { useEffect, useState } from "react";
import { getCoursePicker, saveUserCourses, type CoursePicker as Picker } from "@/api/learner";
import { ErrorState } from "@/components/ErrorState";
import { Loading } from "@/components/Loading";
import { useAsync } from "@/hooks/useAsync";
import { useBackHandler } from "@/shell/useDismiss";

/**
 * Khan's course picker as a modal: every catalog course grouped by domain, with the learner's current
 * courses checked. "Edit courses" and "Add courses" differ only in the title.
 */
export function CoursePickerModal({
  title,
  onClose,
  onSaved,
}: {
  title: "Edit courses" | "Add courses";
  onClose: () => void;
  onSaved: () => void;
}) {
  const picker = useAsync(() => getCoursePicker(), []);
  const [saving, setSaving] = useState(false);

  useBackHandler(true, () => {
    if (!saving) onClose();
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  return (
    <div
      className="course-picker-scrim"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="course-picker" role="dialog" aria-modal="true" aria-labelledby="course-picker-title">
        <h2 className="course-picker-title" id="course-picker-title">
          {title}
        </h2>

        {picker.loading ? (
          <div className="course-picker-body">
            <Loading label="Loading courses…" />
          </div>
        ) : picker.error ? (
          <div className="course-picker-body">
            <ErrorState error={picker.error} onRetry={picker.reload} />
          </div>
        ) : (
          <PickerForm data={picker.data!} saving={saving} setSaving={setSaving} onClose={onClose} onSaved={onSaved} />
        )}
      </div>
    </div>
  );
}

function PickerForm({
  data,
  saving,
  setSaving,
  onClose,
  onSaved,
}: {
  data: Picker;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set(data.selectedIds));
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveUserCourses([...selected], data.gradeLevelId);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khan could not save your courses.");
      setSaving(false);
    }
  };

  return (
    <>
      <div className="course-picker-body">
        {data.domains.map((domain) => (
          <section className="course-picker-domain" key={domain.slug}>
            <h3>{domain.title}</h3>
            <ul className="course-picker-grid">
              {domain.subjects.map((subject) => (
                <li key={subject.id}>
                  <label className="course-picker-item">
                    <input
                      type="checkbox"
                      checked={selected.has(subject.id)}
                      disabled={saving}
                      onChange={() => toggle(subject.id)}
                    />
                    <span>{subject.title.trim()}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {error && (
          <p className="course-picker-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <footer className="course-picker-foot">
        <button className="btn btn-ghost" type="button" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button className="btn btn-primary" type="button" onClick={() => void save()} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </footer>
    </>
  );
}
