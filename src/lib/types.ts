export type Group = 'A' | 'C' | 'F' | 'L' | 'V' | 'G';
export type MealId = 'des' | 'alm' | 'mer' | 'cen';
export type Rations = Partial<Record<Group, number>>;
export type RationPlan = Record<MealId, Rations>;

export interface Food {
  id: string;
  group: Group;
  n: string;
  raw?: number;
  ck?: number;
  fixed?: number;
  unit?: 'g' | 'mL';
  u?: [string, string, number];
  ckU?: [string, string, number];
  rawLbl?: string;
  ckLbl?: string;
  m?: string;
  whole?: boolean;
  gramsHint?: number;
  also?: Rations;
  note?: string;
  alias?: string[];
  /** true si lo agregó el hogar */
  custom?: boolean;
  /** quitado de las listas, pero conservado para el historial */
  archived?: boolean;
}

export type Sex = 'F' | 'M';
export type Goal = 'lose' | 'maintain';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'high';

export interface Person {
  id: string;
  name: string;
  color: string;
  sex: Sex;
  birthDate: string;
  heightCm: number;
  startKg: number;
  goalKg: number;
  activity: Activity;
  goal: Goal;
  planMode: 'auto' | 'manual';
  manualPlan: RationPlan | null;
  /** suma 1 almidón a la merienda los días de entreno */
  trainingExtra: boolean;
  archived: boolean;
}

export interface WeightLog {
  personId: string;
  date: string;
  kg: number;
}

export interface Pick {
  id: string;
  parts: number;
}
export type Selection = Partial<Record<Group, Pick[]>>;

/** Lo que se eligió para una comida de un día. */
export interface MealData {
  mode: 'shared' | 'separate';
  shared: Selection;
  byPerson: Record<string, Selection>;
  /** personas que no comen esta comida en casa */
  absent: string[];
}

/** Cantidades tal como se calcularon ese día: el historial no cambia si luego cambia el perfil. */
export interface SnapshotLine {
  group: Group;
  food: string;
  main: string;
  sub: string;
}
export interface MealSnapshot {
  people: { id: string; name: string; color: string; lines: SnapshotLine[] }[];
}

export interface MealLog {
  date: string;
  meal: MealId;
  data: MealData;
  snapshot: MealSnapshot;
}

export interface TrainingDay {
  personId: string;
  date: string;
}
