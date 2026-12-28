import type { NormalizedInterval } from "./live/pipeline.ts";

export const categories = [
  "Longboard", "Midlength", "Fish", "Groveler", "Performance hybrid", "Performance shortboard", "Other",
] as const;
export const experienceLevels = ["Beginner", "Intermediate", "Advanced", "Expert"] as const;
export const stances = ["Regular", "Goofy"] as const;

export type Board = {
  name: string;
  category: typeof categories[number];
  dimensions: string;
  liters: number | null;
};

export type SurfProfile = {
  experience: typeof experienceLevels[number] | "";
  stance: typeof stances[number] | "";
  preferredWaves: string;
  boards: Board[];
};

export const emptyProfile: SurfProfile = { experience: "", stance: "", preferredWaves: "", boards: [] };
export const exampleProfile: SurfProfile = {
  ...emptyProfile,
  boards: [
    { name: "Pyzel Phantom", category: "Performance hybrid", dimensions: "", liters: null },
    { name: "5'11\" fish", category: "Fish", dimensions: "5'11\"", liters: null },
  ],
};

// Board order is the user's display order. Changes are drafts until the profile is saved.
export function changeBoard(profile: SurfProfile, index: number, board: Board | null): SurfProfile {
  const boards = profile.boards.slice();
  if (board === null) boards.splice(index, 1);
  else boards[index] = board;
  return { ...profile, boards };
}

function validBoard(value: unknown): value is Board {
  if (!value || typeof value !== "object") return false;
  const b = value as Board;
  return typeof b.name === "string" && !!b.name.trim() && b.name.length <= 60 &&
    categories.includes(b.category) && typeof b.dimensions === "string" && b.dimensions.length <= 80 &&
    (b.liters === null || (Number.isFinite(b.liters) && b.liters > 0));
}

export function validProfile(value: unknown): value is SurfProfile {
  if (!value || typeof value !== "object") return false;
  const p = value as SurfProfile;
  return (p.experience === "" || experienceLevels.includes(p.experience)) &&
    (p.stance === "" || stances.includes(p.stance)) &&
    typeof p.preferredWaves === "string" && p.preferredWaves.length <= 160 &&
    Array.isArray(p.boards) && p.boards.every(validBoard);
}

// Provisional category matches. Require a match in every interval of a qualifying session.
// Each mode uses its own evidence. No conversion between offshore and breaking heights.
type Category = Board["category"];
const demoRanges: Partial<Record<Category, [number, number]>> = {
  Longboard: [1, 3], Midlength: [1, 4], Fish: [2, 4], Groveler: [1, 3],
  "Performance hybrid": [2, 5], "Performance shortboard": [3, 6],
};

const offshoreOptions: Record<string, Category[]> = {
  softer: ["Longboard", "Midlength", "Groveler", "Fish"],
  stronger: ["Performance hybrid", "Performance shortboard"],
  mixed: ["Midlength", "Fish", "Performance hybrid"],
};

function offshoreBand(ft: number, seconds: number) {
  if (ft < 1 || ft >= 4 || seconds < 6 || seconds > 16) return null;
  if (ft < 2 && seconds < 10) return "softer";
  if (ft >= 2 && seconds >= 10) return "stronger";
  return "mixed";
}

function range(values: number[]) {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? String(low) : low + "–" + high;
}

export function suggestBoards(boards: Board[], intervals: readonly NormalizedInterval[]) {
  const mode = intervals[0]?.source;
  if (!boards.length) return { choices: [], reason: "Add a board to your surf profile to see suggestions." };
  const missing = { choices: [], reason: "Too little consistent evidence for a board suggestion." };
  if (!intervals.length) return missing;
  let choices = boards;
  const heights: number[] = [];
  const periods: number[] = [];
  const bands = new Set<string>();
  for (const row of intervals) {
    if (row.source !== mode) return missing;
    if (row.source === "simulated") {
      if (!row.breakingWaveFt) return missing;
      const [low, high] = row.breakingWaveFt;
      if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0 || high < low) return missing;
      heights.push(low, high);
      choices = choices.filter(({ category }) => {
        const band = demoRanges[category];
        return band && low >= band[0] && high <= band[1];
      });
    } else {
      const { offshoreSwellFt: ft, swellPeriodSeconds: seconds } = row;
      if (ft === null || seconds === null || !Number.isFinite(ft) || !Number.isFinite(seconds) ||
          ft <= 0 || seconds <= 0) return missing;
      heights.push(Number(ft.toFixed(1)));
      periods.push(Number(seconds.toFixed(1)));
      const band = offshoreBand(ft, seconds);
      if (!band) return { choices: [], reason: "Offshore swell falls outside the provisional board rules." };
      bands.add(band);
      choices = choices.filter((board) => offshoreOptions[band].includes(board.category));
    }
  }
  const evidence = mode === "simulated"
    ? range(heights) + " ft simulated breaking waves"
    : range(heights) + " ft primary offshore swell at " + range(periods) + " s";
  if (!choices.length) return { choices, reason: "No clear category match in your quiver for " + evidence + "." };
  if (mode === "simulated") {
    const ranges = [...new Set(choices.map((b) => b.category))].map((category) =>
      category.toLowerCase() + " (" + demoRanges[category]!.join("–") + " ft)");
    return { choices, reason: "The " + evidence + " fit the full-session ranges for " + ranges.join(", ") + "." };
  }
  const note = bands.size === 1 && bands.has("softer")
    ? "Consider a board with glide if the waves look soft."
    : bands.size === 1 && bands.has("stronger")
      ? "Consider a performance shape if the waves have enough push."
      : "Check how much push reaches the beach before choosing.";
  return { choices, reason: "Based on " + evidence + " throughout the session. " + note };
}
