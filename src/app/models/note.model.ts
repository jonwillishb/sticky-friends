export interface Note {
  id: string;
  title: string;
  authorUserId?: string;
  author?: string;
  contentHtml: string;
  color: string;
  x?: number;
  y?: number;
  z?: number;
  createdAt: string;
}

export interface CreateNoteRequest {
  title: string;
  contentHtml: string;
  color: string;
  authorUserId?: string;
  author?: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface NotePosition {
  x: number;
  y: number;
  z: number;
}

export interface NoteDraft {
  title: string;
  contentHtml: string;
  color: string;
}

export interface NoteMoveRequest extends NotePosition {
  id: string;
}

export interface SessionViewer {
  sub?: string | null;
  name?: string | null;
  email?: string | null;
}
