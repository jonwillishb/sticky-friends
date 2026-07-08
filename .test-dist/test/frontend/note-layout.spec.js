"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const chai_1 = require("chai");
const note_layout_1 = require("../../src/app/utils/note-layout");
describe('note-layout utility', () => {
    it('returns desktop note width for wide viewports', () => {
        (0, chai_1.expect)((0, note_layout_1.noteWidthForViewport)(1200)).to.equal(220);
    });
    it('returns mobile note width for narrow viewports', () => {
        (0, chai_1.expect)((0, note_layout_1.noteWidthForViewport)(700)).to.equal(200);
    });
    it('returns compact note height for short viewports', () => {
        (0, chai_1.expect)((0, note_layout_1.noteHeightForViewport)(700, 260)).to.equal(230);
    });
    it('finds a non-overlapping spawn position', () => {
        const notes = [
            {
                id: 'n1',
                title: 'A',
                contentHtml: 'x',
                color: '#fff4a8',
                createdAt: '2026-01-01T00:00:00.000Z',
                x: 16,
                y: 16,
                z: 1
            }
        ];
        const pos = (0, note_layout_1.findOpenSpawnPosition)(notes, 1280, 900);
        (0, chai_1.expect)(pos).to.not.deep.equal({ x: 16, y: 16 });
    });
    it('computes next z from mixed valid and invalid z values', () => {
        const notes = [
            { id: 'a', title: '', contentHtml: '', color: '#fff', createdAt: '', z: 7 },
            { id: 'b', title: '', contentHtml: '', color: '#fff', createdAt: '', z: undefined }
        ];
        (0, chai_1.expect)((0, note_layout_1.nextZFromNotes)(notes)).to.equal(8);
    });
});
