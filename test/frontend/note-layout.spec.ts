import { expect } from 'chai';
import {
  findOpenSpawnPosition,
  nextZFromNotes,
  noteHeightForViewport,
  noteWidthForViewport
} from '../../src/app/utils/note-layout';
import { Note } from '../../src/app/models/note.model';

describe('note-layout utility', () => {
  it('returns desktop note width for wide viewports', () => {
    expect(noteWidthForViewport(1200)).to.equal(220);
  });

  it('returns mobile note width for narrow viewports', () => {
    expect(noteWidthForViewport(700)).to.equal(200);
  });

  it('returns compact note height for short viewports', () => {
    expect(noteHeightForViewport(700, 260)).to.equal(230);
  });

  it('finds a non-overlapping spawn position', () => {
    const notes: Note[] = [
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

    const pos = findOpenSpawnPosition(notes, 1280, 900);
    expect(pos).to.not.deep.equal({ x: 16, y: 16 });
  });

  it('computes next z from mixed valid and invalid z values', () => {
    const notes: Note[] = [
      { id: 'a', title: '', contentHtml: '', color: '#fff', createdAt: '', z: 7 },
      { id: 'b', title: '', contentHtml: '', color: '#fff', createdAt: '', z: undefined }
    ];

    expect(nextZFromNotes(notes)).to.equal(8);
  });
});
