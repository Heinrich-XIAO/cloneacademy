import { useState } from "react";
import type { PerseusRenderer } from "@/api/khan";
import { Markdown } from "./markdown";
import { WidgetView, hasAnswer, isInputWidget, isKnownWidget, type WidgetContext } from "./widgets";
import "katex/dist/katex.min.css";
import "./perseus.css";

/** Learner input keyed by widget id, in the formats Khan's grader expects. */
export type UserInput = Record<string, unknown>;

type Props = {
  renderer: PerseusRenderer;
  /** Controlled input. Omit for read-only or static content (hints, articles). */
  userInput?: UserInput;
  onChange?: (next: UserInput) => void;
  /** Disables every input, e.g. after a correct answer. */
  readOnly?: boolean;
  /** Called when Enter is pressed inside a text input. */
  onSubmit?: () => void;
};

export function PerseusContent({ renderer, userInput, onChange, readOnly = false, onSubmit }: Props) {
  // Without a controlled input (articles), keep the answers locally so practice widgets still accept typing.
  const [localInput, setLocalInput] = useState<UserInput>({});
  const controlled = userInput !== undefined;
  const input = userInput ?? localInput;

  const setValue = (id: string, value: unknown) => {
    const next = { ...input, [id]: value };
    if (controlled) onChange?.(next);
    else setLocalInput(next);
  };

  const ctx: WidgetContext = {
    widgets: renderer.widgets,
    images: renderer.images,
    value: (id) => input[id],
    setValue,
    readOnly,
    onSubmit,
  };

  return (
    <div className="perseus">
      <Markdown
        content={renderer.content}
        images={renderer.images}
        renderWidget={(id) => <WidgetView id={id} ctx={ctx} />}
      />
    </div>
  );
}

/** Widgets in this renderer that are graded and that we know how to collect input for. */
export function gradedWidgetIds(renderer: PerseusRenderer): string[] {
  return Object.entries(renderer.widgets)
    .filter(([, widget]) => isGradedInput(widget.type, widget.graded))
    .map(([id]) => id);
}

/** Graded widget types present that we cannot render, so the UI can offer Skip / Open on Khan. */
export function unsupportedWidgetTypes(renderer: PerseusRenderer): string[] {
  const types = Object.values(renderer.widgets)
    .filter((widget) => widget.graded && !isKnownWidget(widget.type))
    .map((widget) => widget.type);
  return [...new Set(types)];
}

/** True when every graded supported widget has a non-empty answer. */
export function isAnswerComplete(renderer: PerseusRenderer, input: UserInput): boolean {
  return Object.entries(renderer.widgets).every(
    ([id, widget]) => !isGradedInput(widget.type, widget.graded) || hasAnswer(widget.type, input[id]),
  );
}

function isGradedInput(type: string, graded: boolean | undefined): boolean {
  return graded === true && isInputWidget(type);
}
