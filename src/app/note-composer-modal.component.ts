
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NoteDraft } from './models/note.model';

@Component({
  selector: 'app-note-composer-modal',
  imports: [FormsModule],
  template: `
    @if (isOpen) {
      <div class="modal-backdrop" [class.is-closing]="isClosing" (click)="closeRequested.emit()">
        <section
          class="composer-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Create sticky note"
          [style.background]="draftColor"
          [class.is-closing]="isClosing"
          (click)="$event.stopPropagation()"
          >
          <header class="panel-header">
            <h2>New Sticky Note</h2>
            <p>Compose your note, then pin it to the wall.</p>
          </header>
          <label class="field-label" for="note-title">Note title</label>
          <input
            id="note-title"
            type="text"
            maxlength="90"
            [(ngModel)]="draftTitle"
            placeholder="Enter a short title"
            />
            <label class="field-label" for="note-color">Sticky color</label>
            <select id="note-color" [(ngModel)]="draftColor">
              @for (color of colorOptions; track color) {
                <option [value]="color.value">{{ color.label }}</option>
              }
            </select>
            <label class="field-label">Rich text content</label>
            <div class="editor-shell">
              <div class="toolbar" role="toolbar" aria-label="Rich text formatting">
                <button type="button" [class.active]="isBoldActive()" [attr.aria-pressed]="isBoldActive()" (mousedown)="onToolbarMouseDown($event)" (click)="format('bold')" aria-label="Bold"><strong>B</strong></button>
                <button type="button" [class.active]="isItalicActive()" [attr.aria-pressed]="isItalicActive()" (mousedown)="onToolbarMouseDown($event)" (click)="format('italic')" aria-label="Italic"><em>I</em></button>
                <button type="button" [class.active]="isUnderlineActive()" [attr.aria-pressed]="isUnderlineActive()" (mousedown)="onToolbarMouseDown($event)" (click)="format('underline')" aria-label="Underline"><span class="underline">U</span></button>
                <button type="button" [class.active]="isListActive()" [attr.aria-pressed]="isListActive()" (mousedown)="onToolbarMouseDown($event)" (click)="format('insertUnorderedList')" aria-label="Bullet list">List</button>
              </div>
              <div
                #editor
                class="editor"
                contenteditable="true"
                dir="ltr"
                (input)="onEditorInput($event)"
                (keyup)="updateFormattingState()"
                (mouseup)="updateFormattingState()"
                (focus)="updateFormattingState()"
                aria-label="Rich text editor"
              ></div>
            </div>
            <div class="action-row">
              <button type="button" class="primary" (click)="submit()" [disabled]="isSaving">
                {{ isSaving ? 'Saving...' : 'Add Sticky Note' }}
              </button>
              <button type="button" class="secondary" (click)="clearEditor()">Clear</button>
              <button type="button" class="secondary" (click)="closeRequested.emit()" [disabled]="isSaving">Close</button>
            </div>
            @if (errorMessage) {
              <p class="status error">{{ errorMessage }}</p>
            }
          </section>
        </div>
      }
    `,
  styles: [`
    .panel-header h2 {
      margin: 0;
    }

    .panel-header p {
      margin: 0.35rem 0 0;
      color: #53627a;
      font-size: 0.95rem;
    }

    .field-label {
      display: block;
      margin: 0.65rem 0 0.35rem;
      font-weight: 600;
      font-size: 0.92rem;
    }

    input,
    select {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #c4cddd;
      border-radius: 10px;
      padding: 0.55rem 0.7rem;
      font-size: 0.95rem;
      background: rgba(255, 255, 255, 0.82);
    }

    .editor-shell {
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(36, 52, 84, 0.08);
    }

    .toolbar {
      display: flex;
      gap: 0.4rem;
      margin: 0;
      padding: 0.45rem;
      border: 1px solid #aebbd1;
      border-bottom: 0;
      border-radius: 12px 12px 0 0;
      background: linear-gradient(180deg, rgba(247, 250, 255, 0.98), rgba(233, 240, 252, 0.95));
      box-shadow: inset 0 -1px 0 rgba(153, 171, 199, 0.3);
    }

    .toolbar button {
      min-width: 34px;
      border: 1px solid #b8c4d8;
      background: #fdfefe;
      border-radius: 8px;
      padding: 0.35rem 0.6rem;
      cursor: pointer;
      font-weight: 600;
      color: #1f304d;
    }

    .toolbar button:hover {
      background: #eef4ff;
      border-color: #8ea8cf;
    }

    .toolbar button.active {
      background: #cfe1ff;
      border-color: #6a8fcf;
      box-shadow: inset 0 0 0 1px rgba(67, 101, 161, 0.25);
    }

    .underline {
      text-decoration: underline;
    }

    .editor {
      min-height: 160px;
      border: 1px solid #aebbd1;
      border-radius: 0 0 12px 12px;
      padding: 0.7rem;
      background: rgba(255, 255, 255, 0.82);
      overflow: auto;
      line-height: 1.4;
      direction: ltr;
      text-align: left;
    }

    .editor:focus {
      outline: 0;
      box-shadow: inset 0 0 0 2px #2f66f2;
    }

    .action-row {
      display: flex;
      gap: 0.5rem;
      margin-top: 0.8rem;
      flex-wrap: wrap;
    }

    .primary,
    .secondary {
      border: 0;
      border-radius: 10px;
      padding: 0.6rem 0.8rem;
      cursor: pointer;
      font-weight: 600;
    }

    .primary {
      background: #205fe4;
      color: #fff;
    }

    .secondary {
      background: #dce4f6;
      color: #22314b;
    }

    .status {
      margin-top: 0.75rem;
      color: #3f526b;
      font-size: 0.9rem;
    }

    .error {
      color: #ad1e1e;
    }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(17, 27, 46, 0.45);
      display: grid;
      place-items: center;
      padding: 1rem;
      z-index: 5000;
      backdrop-filter: blur(1px);
      animation: backdrop-in 180ms ease-out;
    }

    .modal-backdrop.is-closing {
      animation: backdrop-out 170ms ease-in forwards;
    }

    .composer-modal {
      width: min(560px, 100%);
      border-radius: 8px;
      border: 1px solid rgba(26, 35, 58, 0.25);
      box-shadow: 0 22px 44px rgba(9, 16, 34, 0.35);
      padding: 1rem;
      transform: rotate(-1.5deg);
      position: relative;
      animation: note-in 220ms cubic-bezier(0.2, 0.88, 0.24, 1.05);
      transform-origin: 50% 10%;
    }

    .composer-modal.is-closing {
      animation: note-out 170ms ease-in forwards;
    }

    .composer-modal::before {
      content: '';
      position: absolute;
      top: -12px;
      left: 50%;
      width: 92px;
      height: 24px;
      transform: translateX(-50%) rotate(1.4deg);
      background: rgba(255, 255, 255, 0.5);
      border: 1px solid rgba(99, 110, 131, 0.24);
      border-radius: 4px;
    }

    @keyframes backdrop-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes backdrop-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }

    @keyframes note-in {
      from {
        opacity: 0;
        transform: translateY(12px) rotate(-3deg) scale(0.96);
      }

      to {
        opacity: 1;
        transform: translateY(0) rotate(-1.5deg) scale(1);
      }
    }

    @keyframes note-out {
      from {
        opacity: 1;
        transform: translateY(0) rotate(-1.5deg) scale(1);
      }

      to {
        opacity: 0;
        transform: translateY(10px) rotate(-0.4deg) scale(0.97);
      }
    }

    @media (max-width: 980px) {
      .composer-modal {
        transform: rotate(-0.4deg);
      }
    }
  `]
})
export class NoteComposerModalComponent implements OnChanges {
  @Input() isOpen = false;
  @Input() isClosing = false;
  @Input() isSaving = false;
  @Input() errorMessage = '';

  @Output() saveRequested = new EventEmitter<NoteDraft>();
  @Output() closeRequested = new EventEmitter<void>();

  @ViewChild('editor') private editorRef?: ElementRef<HTMLDivElement>;

  readonly isBoldActive = signal(false);
  readonly isItalicActive = signal(false);
  readonly isUnderlineActive = signal(false);
  readonly isListActive = signal(false);

  draftTitle = '';
  draftColor = '#fff4a8';
  draftContentHtml = '';

  readonly colorOptions = [
    { label: 'Sunny Yellow', value: '#fff4a8' },
    { label: 'Sky Blue', value: '#bfe8ff' },
    { label: 'Mint Green', value: '#c8f5c9' },
    { label: 'Rose', value: '#ffd3d3' },
    { label: 'Lavender', value: '#e4d7ff' }
  ];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen']?.currentValue && !changes['isOpen']?.previousValue) {
      this.clearEditor();
      queueMicrotask(() => this.editorRef?.nativeElement.focus());
    }
  }

  submit(): void {
    const textContent = this.toPlainText(this.draftContentHtml).trim();
    if (!this.draftTitle.trim() && !textContent) {
      return;
    }

    this.saveRequested.emit({
      title: this.draftTitle.trim(),
      contentHtml: this.draftContentHtml,
      color: this.draftColor
    });
  }

  onToolbarMouseDown(event: MouseEvent): void {
    event.preventDefault();
  }

  onEditorInput(event: Event): void {
    const target = event.target as HTMLDivElement;
    this.draftContentHtml = target.innerHTML;
    this.updateFormattingState();
  }

  format(command: string): void {
    document.execCommand(command);
    this.updateFormattingState();
  }

  clearEditor(): void {
    this.draftTitle = '';
    this.draftContentHtml = '';
    this.editorRef?.nativeElement.replaceChildren();
    this.resetFormattingState();
  }

  updateFormattingState(): void {
    if (!this.isSelectionInsideEditor()) {
      this.resetFormattingState();
      return;
    }

    this.isBoldActive.set(this.readCommandState('bold'));
    this.isItalicActive.set(this.readCommandState('italic'));
    this.isUnderlineActive.set(this.readCommandState('underline'));
    this.isListActive.set(this.readCommandState('insertUnorderedList'));
  }

  private isSelectionInsideEditor(): boolean {
    const editor = this.editorRef?.nativeElement;
    const selection = document.getSelection();

    if (!editor || !selection || selection.rangeCount === 0) {
      return false;
    }

    const anchorNode = selection.anchorNode;
    const focusNode = selection.focusNode;

    return !!anchorNode && !!focusNode && editor.contains(anchorNode) && editor.contains(focusNode);
  }

  private readCommandState(command: string): boolean {
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  }

  private resetFormattingState(): void {
    this.isBoldActive.set(false);
    this.isItalicActive.set(false);
    this.isUnderlineActive.set(false);
    this.isListActive.set(false);
  }

  private toPlainText(html: string): string {
    const scratch = document.createElement('div');
    scratch.innerHTML = html;
    return scratch.textContent ?? '';
  }
}
