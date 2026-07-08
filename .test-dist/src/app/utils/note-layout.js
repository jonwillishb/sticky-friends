"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.noteWidthForViewport = noteWidthForViewport;
exports.noteHeightForViewport = noteHeightForViewport;
exports.findOpenSpawnPosition = findOpenSpawnPosition;
exports.nextZFromNotes = nextZFromNotes;
function noteWidthForViewport(viewportWidth) {
    return viewportWidth <= 980 ? 200 : 220;
}
function noteHeightForViewport(viewportHeight, defaultHeight = 230) {
    return viewportHeight <= 760 ? 230 : defaultHeight;
}
function findOpenSpawnPosition(notes, viewportWidth, viewportHeight, options = {}) {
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
                const horizontalOverlap = candidateX < existingX + noteWidth + collisionGap &&
                    candidateX + noteWidth + collisionGap > existingX;
                const verticalOverlap = candidateY < existingY + noteHeight + collisionGap &&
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
function nextZFromNotes(notes) {
    const highest = notes.reduce((maxZ, note, index) => {
        const parsed = Number(note.z);
        const normalized = Number.isFinite(parsed) ? parsed : index + 1;
        return Math.max(maxZ, normalized);
    }, 0);
    return Math.floor(highest) + 1;
}
