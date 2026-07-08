import { Note } from '../models/note.model';

export interface SpawnLayoutOptions {
  canvasPadding?: number;
  noteHorizontalStep?: number;
  noteVerticalStep?: number;
  collisionGap?: number;
}

export interface SpawnPosition {
  x: number;
  y: number;
}

export function noteWidthForViewport(viewportWidth: number): number {
  return viewportWidth <= 980 ? 200 : 220;
}

export function noteHeightForViewport(viewportHeight: number, defaultHeight = 230): number {
  return viewportHeight <= 760 ? 230 : defaultHeight;
}

export function findOpenSpawnPosition(
  notes: Note[],
  viewportWidth: number,
  viewportHeight: number,
  options: SpawnLayoutOptions = {}
): SpawnPosition {
  const canvasPadding = options.canvasPadding ?? 16;
  const noteHorizontalStep = options.noteHorizontalStep ?? 240;
  const noteVerticalStep = options.noteVerticalStep ?? 196;
  const collisionGap = options.collisionGap ?? 12;

  const noteWidth = noteWidthForViewport(viewportWidth);
  const noteHeight = noteHeightForViewport(viewportHeight);
  const canvasWidth = Math.max(viewportWidth - 140, 560);
  const maxColumns = Math.max(1, Math.floor((canvasWidth - canvasPadding * 2) / noteHorizontalStep));

  for (let row = 0; row < 200; row++) {
    for (let col = 0; col < maxColumns; col++) {
      const candidateX = canvasPadding + col * noteHorizontalStep;
      const candidateY = canvasPadding + row * noteVerticalStep;

      const overlaps = notes.some((existing) => {
        const existingX = Number.isFinite(existing.x) ? Number(existing.x) : canvasPadding;
        const existingY = Number.isFinite(existing.y) ? Number(existing.y) : canvasPadding;
        const horizontalOverlap =
          candidateX < existingX + noteWidth + collisionGap &&
          candidateX + noteWidth + collisionGap > existingX;
        const verticalOverlap =
          candidateY < existingY + noteHeight + collisionGap &&
          candidateY + noteHeight + collisionGap > existingY;

        return horizontalOverlap && verticalOverlap;
      });

      if (!overlaps) {
        return { x: candidateX, y: candidateY };
      }
    }
  }

  return {
    x: canvasPadding,
    y: canvasPadding + notes.length * noteVerticalStep
  };
}

export function nextZFromNotes(notes: Note[]): number {
  const highest = notes.reduce((maxZ, note, index) => {
    const parsed = Number(note.z);
    const normalized = Number.isFinite(parsed) ? parsed : index + 1;
    return Math.max(maxZ, normalized);
  }, 0);

  return Math.floor(highest) + 1;
}
