import { useId, useState } from "react";
import type { PerseusRenderer, PerseusWidget } from "@/api/khan";
import { Markdown, resolveImageUrl } from "./markdown";
import { InteractiveGraph } from "./widgets/InteractiveGraph";
import { isAnswered, type GraphUserInput } from "./widgets/graph-model";

export type WidgetContext = {
  widgets: Record<string, PerseusWidget>;
  images: PerseusRenderer["images"];
  value: (id: string) => unknown;
  setValue: (id: string, value: unknown) => void;
  readOnly: boolean;
  onSubmit?: () => void;
};

/** Widget types whose user input we collect and Khan grades. */
const INPUT_TYPES = new Set(["numeric-input", "input-number", "expression", "radio", "dropdown", "interactive-graph"]);
/** Widget types we can display, input or not. */
const DISPLAY_TYPES = new Set(["image", "explanation", "definition", "passage"]);

/** True when the widget collects an answer. A graph of type "none" is only a picture. */
export function isInputWidget(widget: PerseusWidget): boolean {
  if (widget.type === "interactive-graph") {
    return (widget.options.graph as { type?: string } | undefined)?.type !== "none";
  }
  return INPUT_TYPES.has(widget.type);
}

export function isKnownWidget(type: string): boolean {
  return INPUT_TYPES.has(type) || DISPLAY_TYPES.has(type);
}

/** True when the widget's answer is present. Shapes match what Khan's grader expects. */
export function hasAnswer(widget: PerseusWidget, value: unknown): boolean {
  switch (widget.type) {
    case "numeric-input":
    case "input-number":
      return currentValue(value).trim() !== "";
    case "expression":
      return typeof value === "string" && value.trim() !== "";
    case "radio":
      return ((value as RadioValue | undefined)?.selectedChoiceIds.length ?? 0) > 0;
    case "dropdown":
      return ((value as number | undefined) ?? 0) > 0;
    case "interactive-graph":
      return isAnswered(value as GraphUserInput | undefined);
    default:
      return false;
  }
}

type RadioValue = { selectedChoiceIds: string[] };
type TextOptions = { labelText?: string };
type ChoiceOptions = { choices: { id: string; content: string }[]; multipleSelect?: boolean };
type DropdownOptions = { choices: { content: string }[]; placeholder?: string };
type ImageOptions = {
  backgroundImage?: { url: string; width: number; height: number };
  alt?: string;
  caption?: string;
  title?: string;
};
type ExplanationOptions = {
  showPrompt?: string;
  hidePrompt?: string;
  explanation: string;
  widgets?: Record<string, PerseusWidget>;
};
type DefinitionOptions = { togglePrompt?: string; definition?: string };
type PassageOptions = { passageText?: string };

export function WidgetView({ id, ctx }: { id: string; ctx: WidgetContext }) {
  const widget = ctx.widgets[id];
  if (!widget) return null;
  switch (widget.type) {
    case "numeric-input":
    case "input-number":
      return <NumberAnswer id={id} widget={widget} ctx={ctx} />;
    case "expression":
      return <ExpressionAnswer id={id} widget={widget} ctx={ctx} />;
    case "radio":
      return <RadioAnswer id={id} widget={widget} ctx={ctx} />;
    case "dropdown":
      return <DropdownAnswer id={id} widget={widget} ctx={ctx} />;
    case "interactive-graph":
      return <InteractiveGraph id={id} widget={widget} ctx={ctx} />;
    case "image":
      return <ImageWidget widget={widget} ctx={ctx} />;
    case "explanation":
      return <Explanation widget={widget} ctx={ctx} />;
    case "definition":
      return <Definition widget={widget} ctx={ctx} />;
    case "passage":
      return <Passage widget={widget} ctx={ctx} />;
    default:
      return <UnsupportedNotice type={widget.type} />;
  }
}

export function UnsupportedNotice({ type }: { type: string }) {
  return (
    <div className="perseus-unsupported" role="note">
      This question uses an interactive “{type}” that CloneAcademy can’t show yet.
    </div>
  );
}

// ---------------------------------------------------------------- inputs

type AnswerProps = { id: string; widget: PerseusWidget; ctx: WidgetContext };

function NumberAnswer({ id, widget, ctx }: AnswerProps) {
  const { labelText } = widget.options as TextOptions;
  return (
    <TextField
      label={labelText}
      text={currentValue(ctx.value(id))}
      inputMode="decimal"
      ctx={ctx}
      onChange={(text) => ctx.setValue(id, { currentValue: text })}
    />
  );
}

function ExpressionAnswer({ id, ctx }: AnswerProps) {
  const value = ctx.value(id);
  return (
    <TextField
      text={typeof value === "string" ? value : ""}
      inputMode="text"
      ctx={ctx}
      onChange={(text) => ctx.setValue(id, text)}
    />
  );
}

function TextField({
  label,
  text,
  inputMode,
  ctx,
  onChange,
}: {
  label?: string;
  text: string;
  inputMode: "decimal" | "text";
  ctx: WidgetContext;
  onChange: (text: string) => void;
}) {
  return (
    <span className="perseus-input">
      <input
        className="perseus-text-input"
        type="text"
        inputMode={inputMode}
        aria-label={label || "Answer"}
        value={text}
        disabled={ctx.readOnly}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") ctx.onSubmit?.();
        }}
      />
    </span>
  );
}

function RadioAnswer({ id, widget, ctx }: AnswerProps) {
  const { choices, multipleSelect = false } = widget.options as ChoiceOptions;
  const group = useId();
  const selected = (ctx.value(id) as RadioValue | undefined)?.selectedChoiceIds ?? [];

  const choose = (choiceId: string) => {
    const next: string[] = !multipleSelect
      ? [choiceId]
      : selected.includes(choiceId)
        ? selected.filter((c) => c !== choiceId)
        : [...selected, choiceId];
    ctx.setValue(id, { selectedChoiceIds: next });
  };

  return (
    <div className="perseus-choices" role={multipleSelect ? "group" : "radiogroup"}>
      {choices.map((choice) => {
        const checked = selected.includes(choice.id);
        return (
          <label key={choice.id} className={checked ? "perseus-choice is-selected" : "perseus-choice"}>
            <input
              type={multipleSelect ? "checkbox" : "radio"}
              name={group}
              checked={checked}
              disabled={ctx.readOnly}
              onChange={() => choose(choice.id)}
            />
            <span className="perseus-choice-body">
              <Markdown content={choice.content} images={ctx.images} />
            </span>
          </label>
        );
      })}
    </div>
  );
}

function DropdownAnswer({ id, widget, ctx }: AnswerProps) {
  const { choices, placeholder } = widget.options as DropdownOptions;
  const value = (ctx.value(id) as number | undefined) ?? 0;
  return (
    <select
      className="perseus-select"
      aria-label="Choose an answer"
      value={value}
      disabled={ctx.readOnly}
      onChange={(e) => ctx.setValue(id, Number(e.target.value))}
    >
      <option value={0}>{placeholder ?? ""}</option>
      {choices.map((choice, k) => (
        <option key={k} value={k + 1}>
          {plainText(choice.content)}
        </option>
      ))}
    </select>
  );
}

/** Strips TeX and markdown so a choice fits in a native <option>. */
function plainText(md: string): string {
  return md
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[$*_`{}]/g, "")
    .trim();
}

function currentValue(value: unknown): string {
  return (value as { currentValue?: string } | undefined)?.currentValue ?? "";
}

// ---------------------------------------------------------------- display

function ImageWidget({ widget, ctx }: { widget: PerseusWidget; ctx: WidgetContext }) {
  const { backgroundImage, alt, caption, title } = widget.options as ImageOptions;
  if (!backgroundImage) return null;
  return (
    <figure className="perseus-figure">
      <img
        className="perseus-img"
        src={resolveImageUrl(backgroundImage.url)}
        alt={alt ?? ""}
        title={title}
        width={backgroundImage.width}
        height={backgroundImage.height}
      />
      {caption && (
        <figcaption>
          <Markdown content={caption} images={ctx.images} />
        </figcaption>
      )}
    </figure>
  );
}

function Explanation({ widget, ctx }: { widget: PerseusWidget; ctx: WidgetContext }) {
  const [open, setOpen] = useState(false);
  const opts = widget.options as ExplanationOptions;
  const nested: WidgetContext = { ...ctx, widgets: { ...ctx.widgets, ...opts.widgets } };
  return (
    <div className="perseus-explanation">
      <button type="button" className="perseus-link-button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? (opts.hidePrompt ?? "Hide") : (opts.showPrompt ?? "Explain")}
      </button>
      {open && (
        <div className="perseus-explanation-body">
          <Markdown
            content={opts.explanation}
            images={ctx.images}
            renderWidget={(id) => <WidgetView id={id} ctx={nested} />}
          />
        </div>
      )}
    </div>
  );
}

function Definition({ widget, ctx }: { widget: PerseusWidget; ctx: WidgetContext }) {
  const [open, setOpen] = useState(false);
  const { togglePrompt, definition } = widget.options as DefinitionOptions;
  return (
    <span className="perseus-definition">
      <button type="button" className="perseus-link-button" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {togglePrompt}
      </button>
      {open && (
        <span className="perseus-definition-body" role="note">
          <Markdown content={definition ?? ""} images={ctx.images} />
        </span>
      )}
    </span>
  );
}

function Passage({ widget, ctx }: { widget: PerseusWidget; ctx: WidgetContext }) {
  const { passageText } = widget.options as PassageOptions;
  return (
    <div className="perseus-passage">
      <Markdown content={passageText ?? ""} images={ctx.images} />
    </div>
  );
}
