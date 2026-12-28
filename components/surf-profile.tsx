"use client";

import { useRef, useState } from "react";
import {
  categories, changeBoard, exampleProfile, experienceLevels, stances, suggestBoards, validProfile,
  type Board, type SurfProfile,
} from "@/lib/boards";
import type { NormalizedInterval } from "@/lib/live/pipeline";

const field = "mt-1 block w-full min-w-0 border border-line bg-white p-2 text-base font-normal";
const action = "rounded-lg py-2 text-sm font-semibold text-sea underline underline-offset-2";

export function ProfileEditor({ value, save }: { value: SurfProfile; save: (profile: SurfProfile) => void }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(false);
  const panel = useRef<HTMLDetailsElement>(null);
  const add = useRef<HTMLButtonElement>(null);

  function edit(index: number, change: Partial<Board>) {
    setDraft(changeBoard(draft, index, { ...draft.boards[index], ...change }));
  }

  function focusBoard(index: number) {
    requestAnimationFrame(() => {
      const input = panel.current?.querySelectorAll<HTMLInputElement>("input[data-board-name]")[index];
      (input ?? add.current)?.focus();
    });
  }

  const description = value.boards.length === 1 ? "1 board" : value.boards.length + " boards";
  return (
    <details ref={panel} className="editor"
      onToggle={() => { setDraft(value); setError(false); }}>
      <summary aria-label={"Surf profile, " + description} className="cursor-pointer font-semibold">
        Surf profile
        <span className="ml-2 text-sm font-normal text-muted">{description}</span>
      </summary>
      <form className="space-y-4 px-4 pb-5" onSubmit={(event) => {
        event.preventDefault();
        if (!validProfile(draft)) { setError(true); return; }
        save({ ...draft, boards: draft.boards.map((b) => ({ ...b, name: b.name.trim(), dimensions: b.dimensions.trim() })) });
        if (panel.current) {
          panel.current.open = false;
          panel.current.querySelector("summary")?.focus();
        }
      }}>
        <p className="text-sm text-muted">Saved in this browser. Board suggestions use the board category.</p>
        <div className="grid gap-3 text-sm font-semibold sm:grid-cols-[1fr_1fr_2fr]">
          <label>Experience
            <select className={field} value={draft.experience}
              onChange={(e) => setDraft({ ...draft, experience: experienceLevels.find((v) => v === e.target.value) ?? "" })}>
              <option value="">Unspecified</option>
              {experienceLevels.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <label>Stance
            <select className={field} value={draft.stance}
              onChange={(e) => setDraft({ ...draft, stance: stances.find((v) => v === e.target.value) ?? "" })}>
              <option value="">Unspecified</option>
              {stances.map((v) => <option key={v}>{v}</option>)}
            </select>
          </label>
          <label>Preferred waves
            <input className={field} value={draft.preferredWaves} maxLength={160} placeholder="e.g. mellow, waist-high peelers"
              onChange={(e) => setDraft({ ...draft, preferredWaves: e.target.value })} />
          </label>
        </div>
        <h2 className="text-lg font-semibold">My quiver</h2>
        {draft.boards.map((board, index) => (
          <fieldset key={index} className="min-w-0 bg-mist px-3 pb-3">
            <legend className="sr-only">Board {index + 1}</legend>
            <div className="grid items-end gap-3 text-sm font-semibold sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_0.75fr_auto]">
              <label>Board name
                <input className={field} data-board-name required pattern=".*\S.*" maxLength={60} value={board.name}
                  onChange={(e) => edit(index, { name: e.target.value })} />
              </label>
              <label>Category
                <select className={field} value={board.category}
                  onChange={(e) => edit(index, { category: categories.find((v) => v === e.target.value) ?? "Other" })}>
                  {categories.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label>Dimensions (optional)
                <input className={field} value={board.dimensions} maxLength={80}
                  onChange={(e) => edit(index, { dimensions: e.target.value })} />
              </label>
              <label>Volume in L (optional)
                <input className={field} type="number" inputMode="decimal" min="0" step="any" value={board.liters ?? ""}
                  onChange={(e) => edit(index, { liters: e.target.value === "" ? null : e.target.valueAsNumber })} />
              </label>
              <button type="button" className={action} aria-label={"Remove board " + (index + 1)} onClick={() => {
                setDraft(changeBoard(draft, index, null));
                focusBoard(index);
              }}>Remove</button>
            </div>
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-x-5">
          <button ref={add} type="button" className={action} onClick={() => {
            setDraft(changeBoard(draft, draft.boards.length, { name: "", category: "Other", dimensions: "", liters: null }));
            focusBoard(draft.boards.length);
          }}>+ Add board</button>
          {!draft.boards.length && <button type="button" className={action} onClick={() => {
            setDraft({ ...draft, boards: exampleProfile.boards });
            focusBoard(0);
          }}>Try example quiver</button>}
        </div>
        {error && <p role="alert" className="text-red-800">Give each board a name and leave volume blank or enter a positive number.</p>}
        <button className="bg-sea px-4 py-3 font-semibold text-white">Save profile</button>
      </form>
    </details>
  );
}

export function BoardAdvice({ profile, intervals }: { profile: SurfProfile; intervals: readonly NormalizedInterval[] }) {
  if (!profile.boards.length) return null;
  const { choices, reason } = suggestBoards(profile.boards, intervals);
  const live = intervals[0]?.source === "live";
  return (
    <section className="mt-3 border-l-2 border-sea bg-mist px-5 py-4 text-sm">
      <h2 className="text-base font-semibold text-sea">{live ? "Conditional board ideas" : "Board ideas"}</h2>
      {choices.length > 0 && <p className="mt-1 font-semibold wrap-anywhere">
        {choices.map((b) => b.name).join(" or ")}
      </p>}
      <p className="mt-1">{reason}</p>
      <p className="mt-1 text-muted">{live && "Check the breaking waves at the beach first. "}
        Category guidance only. Rider fit and safety are unassessed.</p>
    </section>
  );
}
