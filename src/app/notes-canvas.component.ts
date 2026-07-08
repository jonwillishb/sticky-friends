import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  signal,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { Note, NoteMoveRequest, NotePosition, SessionViewer } from './models/note.model';

@Component({
  selector: 'app-notes-canvas',
  imports: [CommonModule],
  template: `
    <div #canvas class="notes-canvas" (dblclick)="addRequested.emit()">
      @for (note of notes; track trackById(i, note); let i = $index) {
        <article
          class="note"
          [class.dragging]="draggingNoteId() === note.id"
          [class.selected]="selectedNoteId() === note.id"
          [title]="'Created by ' + (note.author || 'Unknown author')"
          [style.background]="note.color"
          [style.--note-tilt]="noteTilt(i)"
          [style.left.px]="noteLeft(note, i)"
          [style.top.px]="noteTop(note, i)"
          [style.zIndex]="noteZ(note, i)"
          (pointerdown)="startDrag($event, note, i)"
          tabindex="0"
          (focus)="selectNote(note.id)"
          >
          <h3>{{ note.title || 'Untitled' }}</h3>
          <div class="note-body" [innerHTML]="note.contentHtml"></div>
          <time>{{ note.createdAt | date: 'medium' }}</time>
        </article>
      }
    
      @if (!isLoading && notes.length === 0) {
        <p class="empty-wall">
          No notes yet. Double-click the wall to add your first sticky note.
        </p>
      }
    </div>
    `,
  styles: [`
    :host {
      display: flex;
      flex: 1;
      min-height: 260px;
    }

    .notes-canvas {
      margin-top: 0;
      position: relative;
      flex: 1;
      min-height: 260px;
      overflow: auto;
      border-radius: 12px;
      border: 1px dashed rgba(56, 76, 111, 0.2);
      background: rgba(255, 255, 255, 0.26);
      cursor: crosshair;
    }

    .empty-wall {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      max-width: 38ch;
      text-align: center;
      font-size: 0.95rem;
      color: #415068;
      background: rgba(255, 255, 255, 0.56);
      border: 1px dashed rgba(58, 76, 109, 0.28);
      border-radius: 12px;
      padding: 0.85rem 1rem;
    }

    .note {
      min-height: 165px;
      width: 220px;
      border-radius: 6px;
      padding: 0.85rem;
      box-shadow: 0 9px 18px rgba(0, 0, 0, 0.14);
      position: absolute;
      overflow-wrap: anywhere;
      transform: rotate(var(--note-tilt, -1deg));
      display: flex;
      flex-direction: column;
      cursor: grab;
      user-select: none;
      touch-action: none;
      transition: box-shadow 120ms ease, transform 120ms ease;
    }

    .note.selected {
      transform: translateY(-4px) rotate(var(--note-tilt, -1deg));
      outline: 1px solid rgba(72, 96, 134, 0.34);
      outline-offset: -2px;
      box-shadow:
        0 18px 30px rgba(0, 0, 0, 0.3),
        0 0 0 1px rgba(255, 255, 255, 0.55),
        inset 0 0 0 1px rgba(72, 96, 134, 0.16);
    }

    .note.dragging {
      cursor: grabbing;
      box-shadow: 0 16px 28px rgba(0, 0, 0, 0.2);
    }

    .note h3 {
      margin: 0 0 0.45rem;
      font-size: 1rem;
    }

    .note-body {
      min-height: 95px;
      font-size: 0.95rem;
      line-height: 1.35;
      flex: 1;
      overflow: auto;
      padding-right: 0.1rem;
    }

    .note time {
      display: block;
      margin-top: 0.55rem;
      font-size: 0.75rem;
      color: #415068;
    }

    @media (max-width: 980px) {
      .note {
        width: 200px;
      }
    }

    @media (max-height: 760px) {
      .note {
        min-height: 138px;
        max-height: 230px;
      }

      .note h3 {
        font-size: 0.95rem;
        margin-bottom: 0.35rem;
      }

      .note-body {
        min-height: 0;
        font-size: 0.9rem;
      }

      .note time {
        margin-top: 0.4rem;
      }
    }
  `]
})
export class NotesCanvasComponent implements OnChanges {
  @ViewChild('canvas') private canvasRef?: ElementRef<HTMLDivElement>;

  @Input({ required: true }) notes: Note[] = [];
  @Input() isLoading = false;
  // Kept for compatibility while presence UI lives in app.component.
  @Input() activeViewers: SessionViewer[] = [];
  @Input() currentViewerKey = '';

  @Output() addRequested = new EventEmitter<void>();
  @Output() noteMoved = new EventEmitter<NoteMoveRequest>();
  @Output() noteDeleted = new EventEmitter<string>();

  readonly draggingNoteId = signal<string | null>(null);
  readonly selectedNoteId = signal<string | null>(null);

  private readonly notePositions = signal<Record<string, NotePosition>>({});
  private readonly canvasPadding = 16;
  private readonly noteHorizontalStep = 240;
  private readonly noteVerticalStep = 196;
  private readonly maxNoteZ = 4000;
  private nextZ = 1;

  private dragState?: {
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  };

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['notes']) {
      this.syncNotePositions(this.notes);
    }
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) {
      return;
    }

    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) {
      return;
    }

    const dx = event.clientX - this.dragState.startX;
    const dy = event.clientY - this.dragState.startY;
    const noteWidth = this.noteWidth();
    const maxX = Math.max(this.canvasPadding, canvas.clientWidth - noteWidth - this.canvasPadding);
    const maxY = Math.max(this.canvasPadding, canvas.clientHeight - this.noteHeight() - this.canvasPadding);
    const nextX = this.clamp(this.dragState.originX + dx, this.canvasPadding, maxX);
    const nextY = this.clamp(this.dragState.originY + dy, this.canvasPadding, maxY);

    this.notePositions.update((current) => ({
      ...current,
      [this.dragState!.id]: {
        ...(current[this.dragState!.id] ?? { x: nextX, y: nextY, z: this.nextZ }),
        x: nextX,
        y: nextY
      }
    }));
  }

  @HostListener('document:pointerup', ['$event'])
  onPointerUp(event: PointerEvent): void {
    if (!this.dragState || event.pointerId !== this.dragState.pointerId) {
      return;
    }

    const id = this.dragState.id;
    const position = this.notePositions()[id];
    this.dragState = undefined;
    this.draggingNoteId.set(null);

    if (position) {
      this.noteMoved.emit({ id, ...position });
    }
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (!target?.closest('.note')) {
      this.selectedNoteId.set(null);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Delete' || this.isEditableTarget(event.target)) {
      return;
    }

    const selected = this.selectedNoteId();
    if (!selected) {
      return;
    }

    event.preventDefault();
    this.noteDeleted.emit(selected);
  }

  startDrag(event: PointerEvent, note: Note, index: number): void {
    if (event.button !== 0) {
      return;
    }

    this.selectNote(note.id);

    const pos = this.resolvePosition(note, index);
    const z = this.bringNoteToFront();

    this.notePositions.update((current) => ({
      ...current,
      [note.id]: {
        ...pos,
        z
      }
    }));

    this.draggingNoteId.set(note.id);
    this.dragState = {
      id: note.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pos.x,
      originY: pos.y
    };

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  noteLeft(note: Note, index: number): number {
    return this.resolvePosition(note, index).x;
  }

  noteTop(note: Note, index: number): number {
    return this.resolvePosition(note, index).y;
  }

  noteZ(note: Note, index: number): number {
    return this.resolvePosition(note, index).z;
  }

  noteTilt(index: number): string {
    return index % 2 === 0 ? '-1deg' : '1deg';
  }

  trackById(_: number, note: Note): string {
    return note.id;
  }

  selectNote(id: string): void {
    this.selectedNoteId.set(id);
  }

  private syncNotePositions(notes: Note[]): void {
    const next: Record<string, NotePosition> = {};
    const ranked = notes.map((note, index) => ({
      note,
      index,
      z: this.normalizeZValue(note.z, index)
    }));

    ranked.sort((a, b) => a.z - b.z);

    for (let rank = 0; rank < ranked.length; rank++) {
      const { note, index } = ranked[rank];
      const x = Number.isFinite(note.x) ? Number(note.x) : this.defaultX(index);
      const y = Number.isFinite(note.y) ? Number(note.y) : this.defaultY(index);
      next[note.id] = { x, y, z: rank + 1 };
    }

    this.nextZ = Math.min(this.maxNoteZ - 1, notes.length + 1);
    this.notePositions.set(next);
  }

  private resolvePosition(note: Note, index: number): NotePosition {
    return this.notePositions()[note.id] ?? {
      x: Number.isFinite(note.x) ? Number(note.x) : this.defaultX(index),
      y: Number.isFinite(note.y) ? Number(note.y) : this.defaultY(index),
      z: this.normalizeZValue(note.z, index)
    };
  }

  private normalizeZValue(z: unknown, fallbackIndex: number): number {
    const parsed = Number(z);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed >= this.maxNoteZ) {
      return fallbackIndex + 1;
    }

    return Math.floor(parsed);
  }

  private bringNoteToFront(): number {
    if (this.nextZ >= this.maxNoteZ) {
      this.rebaseNoteZOrder();
    }

    return this.nextZ++;
  }

  private rebaseNoteZOrder(): void {
    const entries = Object.entries(this.notePositions())
      .sort(([, a], [, b]) => a.z - b.z)
      .map(([id, position], index) => [id, { ...position, z: index + 1 }] as const);

    this.notePositions.set(Object.fromEntries(entries));
    this.nextZ = Math.min(this.maxNoteZ - 1, entries.length + 1);
  }

  private noteWidth(): number {
    return window.innerWidth <= 980 ? 200 : 220;
  }

  private noteHeight(): number {
    return window.innerHeight <= 760 ? 230 : 260;
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private defaultX(index: number): number {
    const width = this.canvasRef?.nativeElement.clientWidth ?? 960;
    const usableWidth = Math.max(width - this.canvasPadding * 2, this.noteWidth());
    const columns = Math.max(1, Math.floor(usableWidth / this.noteHorizontalStep));
    return this.canvasPadding + (index % columns) * this.noteHorizontalStep;
  }

  private defaultY(index: number): number {
    const width = this.canvasRef?.nativeElement.clientWidth ?? 960;
    const usableWidth = Math.max(width - this.canvasPadding * 2, this.noteWidth());
    const columns = Math.max(1, Math.floor(usableWidth / this.noteHorizontalStep));
    return this.canvasPadding + Math.floor(index / columns) * this.noteVerticalStep;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }

    if (target.isContentEditable) {
      return true;
    }

    const tagName = target.tagName;
    return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
  }
}
