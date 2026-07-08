
import { HttpClient } from '@angular/common/http';
import { Component, HostListener, OnDestroy, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { NoteComposerModalComponent } from './note-composer-modal.component';
import { NotesCanvasComponent } from './notes-canvas.component';
import { CreateNoteRequest, Note, NoteDraft, NoteMoveRequest, SessionViewer } from './models/note.model';
import { findOpenSpawnPosition, nextZFromNotes } from './utils/note-layout';

interface SessionSummary {
  id: string;
  name: string;
  owner?: {
    sub?: string | null;
    name?: string | null;
    email?: string | null;
    role?: string | null;
  };
  participants?: Array<{
    sub?: string | null;
    name?: string | null;
    email?: string | null;
    role?: string | null;
  }>;
  banList?: Array<{
    sub?: string | null;
    name?: string | null;
    email?: string | null;
    bannedAt?: string | null;
    bannedBySub?: string | null;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

@Component({
  selector: 'app-root',
  imports: [NotesCanvasComponent, NoteComposerModalComponent],
  template: `
    <main class="page-shell">
      @if (!auth.isReady()) {
        <section class="panel auth-panel">
          <h1>Sticky Friends!</h1>
          <p>Initializing sign-in...</p>
        </section>
      }
    
      @if (auth.isReady() && !auth.isAuthenticated()) {
        <section class="panel auth-panel">
          <h1>Sticky Friends!</h1>
          <p>Sign in to sync sticky notes across browsers in real time.</p>
          <div class="login-actions">
            <button type="button" class="primary" (click)="login('google-oauth2')">Sign In With Google</button>
            <button type="button" class="secondary" (click)="login('facebook')">Sign In With Facebook</button>
            <button type="button" class="secondary" (click)="login('apple')">Sign In With Apple</button>
          </div>
          @if (auth.authError()) {
            <p class="status error">{{ auth.authError() }}</p>
          }
        </section>
      }
    
      @if (isLobbyVisible()) {
        <section class="panel sessions-panel">
          <header class="panel-header">
            <div class="auth-row">
              <h1>Sticky Friends!</h1>
              <div class="user-chip">
                <span>{{ auth.user()?.name || auth.user()?.email || 'Signed in' }}</span>
                <button type="button" class="secondary" (click)="logout()">Logout</button>
              </div>
            </div>
            <p>Select one of your sessions, create a new one, or join someone else's by ID.</p>
          </header>
          <section class="session-actions">
            <div class="action-card">
              <h2>Create New Session</h2>
              <div class="action-row">
                <input #createSessionInput type="text" placeholder="Session name" />
                <button
                  type="button"
                  class="primary"
                  (click)="createSession(createSessionInput.value); createSessionInput.value = ''"
                  >
                  Create
                </button>
              </div>
            </div>
            <div class="action-card">
              <h2>Join Session</h2>
              <div class="action-row">
                <input #joinSessionInput type="text" placeholder="Paste session ID" />
                <button
                  type="button"
                  class="secondary"
                  (click)="joinSessionById(joinSessionInput.value); joinSessionInput.value = ''"
                  >
                  Join
                </button>
              </div>
            </div>
          </section>
          @if (isLoading()) {
            <p class="status">Loading sessions...</p>
          }
          <div class="sessions-columns">
            <section class="owned-sessions">
              <h2>Your Sessions</h2>
              @if (ownedSessions().length > 0) {
                <div class="session-grid">
                  @for (session of ownedSessions(); track session) {
                    <article class="session-card">
                      <h3>{{ session.name }}</h3>
                      <p class="session-id">ID: {{ session.id }}</p>
                      <div class="session-card-actions">
                        <button type="button" class="primary" (click)="openSession(session)">Open Session</button>
                        <button
                          type="button"
                          class="icon-copy"
                          title="Copy Invite Link"
                          aria-label="Copy Invite Link"
                          (click)="copyInviteLinkForSession(session.id)"
                          >
                          ⧉
                        </button>
                      </div>
                    </article>
                  }
                </div>
              }
              @if (!isLoading() && ownedSessions().length === 0) {
                <p class="status">
                  You do not own any sessions yet.
                </p>
              }
            </section>
            <section class="owned-sessions">
              <h2>Friends' Sessions</h2>
              @if (friendSessions().length > 0) {
                <div class="session-grid">
                  @for (session of friendSessions(); track session) {
                    <article class="session-card">
                      <h3>{{ session.name }}</h3>
                      <p class="session-id">ID: {{ session.id }}</p>
                      <button type="button" class="secondary" (click)="openSession(session)">Open Session</button>
                    </article>
                  }
                </div>
              }
              @if (!isLoading() && friendSessions().length === 0) {
                <p class="status">
                  You have not joined any friends' sessions yet.
                </p>
              }
            </section>
          </div>
          @if (errorMessage()) {
            <p class="status error">{{ errorMessage() }}</p>
          }
          @if (inviteMessage()) {
            <p class="status">{{ inviteMessage() }}</p>
          }
        </section>
      }
    
      @if (isSessionBoardVisible()) {
        <section class="panel notes-panel">
          <header class="panel-header">
            <div class="auth-row">
              <h1>{{ activeSessionName() || 'Sticky Friends!' }}</h1>
              <div class="user-chip">
                <span>{{ auth.user()?.name || auth.user()?.email || 'Signed in' }}</span>
                @if (canManageCurrentSession()) {
                  <button
                    type="button"
                    class="menu-toggle"
                    [attr.aria-expanded]="isDrawerOpen()"
                    aria-label="Toggle session tools"
                    title="Session tools"
                    (click)="toggleDrawer()"
                    >
                    <span class="menu-toggle-lines" aria-hidden="true">
                      <span></span>
                      <span></span>
                      <span></span>
                    </span>
                  </button>
                }
                <button type="button" class="secondary" (click)="leaveSession()">Sessions</button>
                <button type="button" class="secondary" (click)="logout()">Logout</button>
              </div>
            </div>
            <p>Session: {{ activeSessionName() || 'Untitled Session' }}. Double-click the wall to add a note.</p>
          </header>
          @if (isLoading()) {
            <p class="status">Loading notes...</p>
          }
          <div class="board-slot">
            @if (presenceViewers().length > 0 && !isDrawerOpen()) {
              <div class="presence-overlay" aria-label="Active viewers">
                <div class="presence-strip">
                  @for (viewer of presenceViewers(); track trackPresenceViewer($index, viewer)) {
                    <button
                      type="button"
                      class="viewer-chip"
                      [class.current-viewer]="isCurrentPresenceViewer(viewer)"
                      [class.removable]="canRemovePresenceViewer(viewer)"
                      [style.borderColor]="presenceViewerBorderColor(viewer)"
                      [style.background]="presenceViewerBackgroundColor(viewer)"
                      [title]="presenceViewerHoverText(viewer)"
                      [attr.aria-label]="presenceViewerHoverText(viewer)"
                      [disabled]="!canRemovePresenceViewer(viewer)"
                      (click)="removeParticipantFromPresence(viewer)"
                      >
                      <span class="viewer-initials">{{ presenceViewerInitials(viewer) }}</span>
                      <span class="viewer-remove" aria-hidden="true">&times;</span>
                    </button>
                  }
                </div>
              </div>
            }
            <app-notes-canvas
              [notes]="notes()"
              [isLoading]="isLoading()"
              [activeViewers]="activeViewers()"
              [currentViewerKey]="currentViewerKey()"
              (addRequested)="openComposer()"
              (noteMoved)="persistNotePosition($event)"
              (noteDeleted)="deleteNote($event)"
            ></app-notes-canvas>
          </div>
          @if (errorMessage()) {
            <p class="status error">{{ errorMessage() }}</p>
          }
          @if (canManageCurrentSession() && isDrawerOpen()) {
            <div class="drawer-backdrop" (click)="closeDrawer()"></div>
          }
          @if (canManageCurrentSession()) {
            <aside class="admin-drawer" [class.open]="isDrawerOpen()" aria-label="Session tools">
              <div class="drawer-header">
                <h2>Session Tools</h2>
                <button type="button" class="secondary" (click)="closeDrawer()">Close</button>
              </div>
              <button type="button" class="primary" (click)="generateInviteLink()">Invite</button>
              <section class="drawer-list-section">
                <h3>Banned Users</h3>
                @if (activeSessionBanList().length > 0) {
                  <div class="drawer-list">
                    @for (bannedUser of activeSessionBanList(); track trackBannedUser($index, bannedUser)) {
                      <div class="drawer-list-row">
                        <div class="drawer-list-text">
                          <strong>{{ bannedUser.name || bannedUser.email || bannedUser.sub || 'Unknown user' }}</strong>
                          @if (bannedUser.email) {
                            <span>{{ bannedUser.email }}</span>
                          }
                        </div>
                        <button
                          type="button"
                          class="icon-undo"
                          title="Revoke Ban"
                          aria-label="Revoke Ban"
                          (click)="revokeBanForParticipant(bannedUser)"
                          >
                          ↺
                        </button>
                      </div>
                    }
                  </div>
                } @else {
                  <p class="status">No banned users.</p>
                }
              </section>
              @if (inviteMessage()) {
                <p class="status">{{ inviteMessage() }}</p>
              }
            </aside>
          }
        </section>
      }
    
      <app-note-composer-modal
        [isOpen]="isComposerOpen()"
        [isClosing]="isComposerClosing()"
        [isSaving]="isSaving()"
        [errorMessage]="errorMessage()"
        (closeRequested)="closeComposer()"
        (saveRequested)="submitNote($event)"
      ></app-note-composer-modal>
    </main>
    `,
  styles: [`
    :host {
      display: block;
      color: #20252f;
      font-family: 'Segoe UI', Tahoma, sans-serif;
    }

    .page-shell {
      min-height: 100dvh;
      padding: 1.2rem;
      background: radial-gradient(circle at 20% 10%, #ffe6a7 0%, #f4f8ff 40%, #e8f1f6 100%);
      display: block;
      box-sizing: border-box;
    }

    .panel {
      background: rgba(255, 255, 255, 0.86);
      border: 1px solid rgba(22, 32, 52, 0.15);
      border-radius: 16px;
      box-shadow: 0 10px 26px rgba(22, 34, 56, 0.08);
      padding: 1rem;
    }

    .panel-header h1 {
      margin: 0;
    }

    .panel-header p {
      margin: 0.35rem 0 0;
      color: #53627a;
      font-size: 0.95rem;
    }

    .auth-panel {
      max-width: 560px;
      margin: 6vh auto;
    }

    .notes-panel {
      display: flex;
      flex-direction: column;
      min-height: calc(100dvh - 2.4rem);
      max-width: 1200px;
      margin: 0 auto;
      box-sizing: border-box;
      position: relative;
      overflow: hidden;
    }

    .sessions-panel {
      max-width: 1200px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    app-notes-canvas {
      display: flex;
      flex: 1;
      min-height: 0;
    }

    .board-slot {
      display: flex;
      flex: 1;
      min-height: 260px;
      min-width: 0;
      position: relative;
    }

    .presence-overlay {
      position: absolute;
      top: 0;
      right: 0;
      left: 0;
      z-index: 30;
      display: flex;
      justify-content: flex-end;
      padding: 0.45rem 0.5rem;
      pointer-events: none;
      box-sizing: border-box;
    }

    .presence-strip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      width: max-content;
      max-width: 100%;
      border-radius: 999px;
      padding: 0.18rem 0.22rem;
      background: rgba(250, 253, 255, 0.74);
      border: 1px solid rgba(96, 119, 156, 0.18);
      box-shadow: 0 4px 10px rgba(23, 35, 58, 0.08);
    }

    .viewer-chip {
      width: 1.88rem;
      height: 1.88rem;
      padding: 0;
      border-radius: 999px;
      border: 2px solid #60779c;
      background: rgba(255, 255, 255, 0.92);
      color: #1f2c44;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      box-shadow: 0 6px 14px rgba(23, 35, 58, 0.16);
      appearance: none;
      cursor: default;
      opacity: 1;
      transition: transform 120ms ease, box-shadow 120ms ease, background-color 120ms ease;
    }

    .viewer-chip.current-viewer {
      box-shadow: 0 6px 14px rgba(23, 35, 58, 0.2);
    }

    .viewer-chip.removable {
      cursor: pointer;
      pointer-events: auto;
    }

    .viewer-chip .viewer-remove {
      display: none;
      font-size: 0.95rem;
      line-height: 1;
      font-weight: 700;
    }

    .viewer-chip.removable:hover,
    .viewer-chip.removable:focus-visible {
      transform: translateY(-1px);
      box-shadow: 0 8px 16px rgba(23, 35, 58, 0.2);
      background: rgba(255, 238, 238, 0.98);
    }

    .viewer-chip.removable:hover .viewer-initials,
    .viewer-chip.removable:focus-visible .viewer-initials {
      display: none;
    }

    .viewer-chip.removable:hover .viewer-remove,
    .viewer-chip.removable:focus-visible .viewer-remove {
      display: inline;
      color: #9f1b1b;
    }

    .viewer-chip:disabled {
      cursor: default;
      opacity: 1;
    }

    .auth-row {
      display: flex;
      gap: 0.8rem;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
    }

    .user-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.35rem 0.45rem 0.35rem 0.65rem;
      background: rgba(234, 241, 252, 0.86);
      border: 1px solid rgba(96, 119, 156, 0.25);
      border-radius: 999px;
      font-size: 0.82rem;
      color: #2a3a58;
      max-width: 100%;
    }

    .user-chip span {
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .login-actions {
      display: flex;
      gap: 0.6rem;
      flex-wrap: wrap;
      margin-top: 1rem;
    }

    .session-actions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 0.8rem;
    }

    .action-card {
      border: 1px solid rgba(96, 119, 156, 0.22);
      border-radius: 12px;
      padding: 0.8rem;
      background: rgba(245, 249, 255, 0.72);
    }

    .action-card h2 {
      margin: 0 0 0.55rem;
      font-size: 1rem;
      color: #2a3a58;
    }

    .action-row {
      display: flex;
      gap: 0.5rem;
    }

    .action-row input {
      flex: 1;
      border: 1px solid rgba(96, 119, 156, 0.28);
      border-radius: 8px;
      padding: 0.5rem 0.6rem;
      font-size: 0.9rem;
    }

    .owned-sessions h2 {
      margin: 0;
      font-size: 1rem;
      color: #2a3a58;
    }

    .sessions-columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.8rem;
    }

    .session-grid {
      margin-top: 0.65rem;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 0.7rem;
    }

    .session-card {
      border: 1px solid rgba(96, 119, 156, 0.22);
      border-radius: 12px;
      padding: 0.75rem;
      background: rgba(255, 255, 255, 0.85);
    }

    .session-card h3 {
      margin: 0;
      font-size: 0.98rem;
    }

    .session-card-actions {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }

    .session-id {
      margin: 0.45rem 0 0.7rem;
      color: #42536d;
      font-size: 0.8rem;
      word-break: break-all;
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

    .icon-copy {
      border: 1px solid rgba(96, 119, 156, 0.35);
      border-radius: 8px;
      width: 2rem;
      height: 2rem;
      background: rgba(244, 248, 255, 0.95);
      color: #253451;
      cursor: pointer;
      font-size: 1rem;
      line-height: 1;
      padding: 0;
    }

    .menu-toggle {
      width: 2.4rem;
      height: 2.4rem;
      border: 1px solid rgba(96, 119, 156, 0.35);
      border-radius: 10px;
      background: rgba(244, 248, 255, 0.95);
      color: #253451;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
      flex: 0 0 auto;
    }

    .menu-toggle:hover {
      background: rgba(227, 237, 255, 0.95);
    }

    .menu-toggle-lines {
      width: 1.1rem;
      display: inline-flex;
      flex-direction: column;
      gap: 0.2rem;
    }

    .menu-toggle-lines span {
      display: block;
      height: 0.12rem;
      border-radius: 999px;
      background: currentColor;
      transition: transform 160ms ease, opacity 160ms ease;
      transform-origin: center;
    }

    .menu-toggle[aria-expanded='true'] .menu-toggle-lines span:nth-child(1) {
      transform: translateY(0.32rem) rotate(45deg);
    }

    .menu-toggle[aria-expanded='true'] .menu-toggle-lines span:nth-child(2) {
      opacity: 0;
    }

    .menu-toggle[aria-expanded='true'] .menu-toggle-lines span:nth-child(3) {
      transform: translateY(-0.32rem) rotate(-45deg);
    }

    .drawer-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(27, 40, 66, 0.24);
      z-index: 20;
    }

    .admin-drawer {
      position: absolute;
      top: 0;
      right: 0;
      height: 100%;
      width: min(320px, 90vw);
      background: rgba(255, 255, 255, 0.98);
      border-left: 1px solid rgba(96, 119, 156, 0.22);
      box-shadow: -12px 0 24px rgba(24, 35, 56, 0.12);
      transform: translateX(100%);
      transition: transform 160ms ease;
      z-index: 21;
      padding: 0.85rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      box-sizing: border-box;
    }

    .admin-drawer.open {
      transform: translateX(0);
    }

    .drawer-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .drawer-header h2 {
      margin: 0;
      font-size: 1rem;
      color: #2a3a58;
    }

    .drawer-list-section {
      border-top: 1px solid rgba(96, 119, 156, 0.22);
      padding-top: 0.55rem;
    }

    .drawer-list-section h3 {
      margin: 0 0 0.45rem;
      font-size: 0.92rem;
      color: #2a3a58;
    }

    .drawer-list {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      max-height: min(34vh, 240px);
      overflow: auto;
      padding-right: 0.1rem;
    }

    .drawer-list-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.45rem;
      border: 1px solid rgba(96, 119, 156, 0.18);
      border-radius: 10px;
      background: rgba(246, 250, 255, 0.82);
      padding: 0.38rem 0.42rem;
    }

    .drawer-list-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 0.05rem;
    }

    .drawer-list-text strong,
    .drawer-list-text span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .drawer-list-text strong {
      font-size: 0.82rem;
      color: #233555;
      font-weight: 700;
    }

    .drawer-list-text span {
      font-size: 0.72rem;
      color: #4b5d79;
    }

    .icon-undo {
      border: 1px solid rgba(96, 119, 156, 0.35);
      border-radius: 8px;
      width: 1.9rem;
      height: 1.9rem;
      background: rgba(255, 255, 255, 0.94);
      color: #24426e;
      cursor: pointer;
      font-size: 1rem;
      line-height: 1;
      padding: 0;
      flex: 0 0 auto;
    }

    .icon-undo:hover {
      background: rgba(235, 244, 255, 0.96);
    }

    .status {
      margin-top: 0.75rem;
      color: #3f526b;
      font-size: 0.9rem;
    }

    .error {
      color: #ad1e1e;
    }

    @media (max-width: 980px) {
      .page-shell {
        padding: 0.8rem;
      }

      .notes-panel {
        min-height: calc(100dvh - 1.6rem);
      }

      .sessions-columns {
        grid-template-columns: 1fr;
      }

      .user-chip {
        gap: 0.4rem;
        padding: 0.35rem;
      }

      .user-chip span {
        max-width: 140px;
      }

      .menu-toggle {
        width: 2.15rem;
        height: 2.15rem;
      }

      .presence-overlay {
        padding: 0.38rem;
      }

      .presence-strip {
        gap: 0.26rem;
        padding: 0.14rem 0.18rem;
      }

      .viewer-chip {
        width: 1.68rem;
        height: 1.68rem;
        font-size: 0.62rem;
      }

      .admin-drawer {
        width: min(360px, 100vw);
      }
    }

    @media (max-width: 640px) {
      .admin-drawer {
        width: 100%;
      }
    }
  `]
})
export class AppComponent implements OnDestroy {
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthService);

  readonly notes = signal<Note[]>([]);
  readonly sessions = signal<SessionSummary[]>([]);
  readonly ownedSessions = signal<SessionSummary[]>([]);
  readonly friendSessions = signal<SessionSummary[]>([]);
  readonly activeSessionId = signal<string | null>(null);
  readonly activeSessionName = signal('');
  readonly isLoading = signal(false);
  readonly isSaving = signal(false);
  readonly isComposerOpen = signal(false);
  readonly isComposerClosing = signal(false);
  readonly isDrawerOpen = signal(false);
  readonly activeViewers = signal<SessionViewer[]>([]);
  readonly errorMessage = signal('');
  readonly inviteMessage = signal('');

  private notesStream?: EventSource;
  private closeComposerTimer?: ReturnType<typeof setTimeout>;
  private streamRetryTimer?: ReturnType<typeof setTimeout>;

  private nextZ = 1;

  constructor() {
    this.initializeApp().catch(() => {
      this.errorMessage.set('Unable to initialize authentication.');
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isDrawerOpen()) {
      this.closeDrawer();
      return;
    }

    if (this.isComposerOpen()) {
      this.closeComposer();
    }
  }

  ngOnDestroy(): void {
    if (this.closeComposerTimer) {
      clearTimeout(this.closeComposerTimer);
      this.closeComposerTimer = undefined;
    }

    if (this.streamRetryTimer) {
      clearTimeout(this.streamRetryTimer);
      this.streamRetryTimer = undefined;
    }

    this.notesStream?.close();
    this.notesStream = undefined;
  }

  async login(provider?: 'google-oauth2' | 'facebook' | 'apple'): Promise<void> {
    await this.auth.login(provider);
  }

  logout(): void {
    this.resetSessionSelection();
    this.auth.logout();
  }

  openSession(session: SessionSummary): void {
    this.activeSessionId.set(session.id);
    this.activeSessionName.set(session.name);
    this.isDrawerOpen.set(false);
    this.errorMessage.set('');
    this.migrateLegacyAuthor();
    this.loadNotes();
    this.startNotesStream();
  }

  leaveSession(): void {
    this.activeSessionId.set(null);
    this.activeSessionName.set('');
    this.notes.set([]);
    this.notesStream?.close();
    this.notesStream = undefined;
    if (this.streamRetryTimer) {
      clearTimeout(this.streamRetryTimer);
      this.streamRetryTimer = undefined;
    }
    this.isComposerOpen.set(false);
    this.isComposerClosing.set(false);
    this.isDrawerOpen.set(false);
    this.activeViewers.set([]);
    this.loadSessions();
  }

  toggleDrawer(): void {
    if (!this.canManageCurrentSession()) {
      this.isDrawerOpen.set(false);
      return;
    }

    this.isDrawerOpen.set(!this.isDrawerOpen());
  }

  closeDrawer(): void {
    this.isDrawerOpen.set(false);
  }

  createSession(name: string): void {
    const trimmedName = name.trim();
    if (!trimmedName) {
      this.errorMessage.set('Please enter a session name.');
      return;
    }

    this.errorMessage.set('');
    const user = this.auth.user();
    this.http.post<SessionSummary>('/api/sessions', {
      name: trimmedName,
      ownerName: user?.name || null,
      ownerEmail: user?.email || null
    }).subscribe({
      next: (session) => {
        this.loadSessions(session.id);
      },
      error: () => {
        this.errorMessage.set('Unable to create session.');
      }
    });
  }

  joinSessionById(sessionId: string): void {
    const trimmedSessionId = sessionId.trim();
    if (!trimmedSessionId) {
      this.errorMessage.set('Please enter a session ID.');
      return;
    }

    this.errorMessage.set('');
    const user = this.auth.user();
    this.http.post<{ id: string; name: string }>('/api/sessions/join-by-id', {
      sessionId: trimmedSessionId,
      name: user?.name || null,
      email: user?.email || null
    }).subscribe({
      next: (session) => {
        this.loadSessions(session.id);
      },
      error: () => {
        this.errorMessage.set('Unable to join session by ID.');
      }
    });
  }

  generateInviteLink(): void {
    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return;
    }

    this.createInviteLinkForSession(sessionId);
  }

  copyInviteLinkForSession(sessionId: string): void {
    this.createInviteLinkForSession(sessionId);
  }

  removeParticipantFromPresence(viewer: SessionViewer): void {
    if (!this.canRemovePresenceViewer(viewer)) {
      return;
    }

    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return;
    }

    const participantSub = String(viewer.sub || '').trim() || null;
    const participantEmail = String(viewer.email || '').trim().toLowerCase() || null;
    if (!participantSub && !participantEmail) {
      this.errorMessage.set('Unable to remove participant: missing identity.');
      return;
    }

    this.errorMessage.set('');
    this.http.request<{ participants?: SessionSummary['participants'] }>('DELETE', `/api/sessions/${sessionId}/participants`, {
      body: {
        participantSub,
        participantEmail
      }
    }).subscribe({
      next: () => {
        const removedKey = this.presenceViewerKey(viewer);
        this.activeViewers.update((items) => items.filter((item) => this.presenceViewerKey(item) !== removedKey));
        this.inviteMessage.set('Participant removed from session.');
        this.loadSessions();
      },
      error: () => {
        this.errorMessage.set('Unable to remove participant from session.');
      }
    });
  }

  activeSessionBanList(): NonNullable<SessionSummary['banList']> {
    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return [];
    }

    const session = this.sessions().find((item) => item.id === sessionId);
    return Array.isArray(session?.banList) ? session.banList : [];
  }

  trackBannedUser(_: number, bannedUser: NonNullable<SessionSummary['banList']>[number]): string {
    return String(bannedUser.sub || '').trim()
      || String(bannedUser.email || '').trim().toLowerCase()
      || String(bannedUser.name || '').trim().toLowerCase();
  }

  revokeBanForParticipant(bannedUser: NonNullable<SessionSummary['banList']>[number]): void {
    if (!this.canManageCurrentSession()) {
      return;
    }

    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return;
    }

    const participantSub = String(bannedUser.sub || '').trim() || null;
    const participantEmail = String(bannedUser.email || '').trim().toLowerCase() || null;
    if (!participantSub && !participantEmail) {
      this.errorMessage.set('Unable to revoke ban: missing identity.');
      return;
    }

    this.errorMessage.set('');
    this.http.request<{ banList?: SessionSummary['banList'] }>('DELETE', `/api/sessions/${sessionId}/bans`, {
      body: {
        participantSub,
        participantEmail
      }
    }).subscribe({
      next: () => {
        this.inviteMessage.set('Ban revoked for participant.');
        this.loadSessions();
      },
      error: () => {
        this.errorMessage.set('Unable to revoke participant ban.');
      }
    });
  }

  private handleSessionAccessRevoked(message: string): void {
    this.activeSessionId.set(null);
    this.activeSessionName.set('');
    this.notes.set([]);
    this.activeViewers.set([]);
    this.notesStream?.close();
    this.notesStream = undefined;
    this.isComposerOpen.set(false);
    this.isComposerClosing.set(false);
    this.isDrawerOpen.set(false);
    this.isLoading.set(false);
    this.errorMessage.set(message);
    this.loadSessions();
  }

  private createInviteLinkForSession(sessionId: string): void {
    if (!sessionId) {
      return;
    }

    this.inviteMessage.set('Generating invite link...');
    this.http.post<{ sessionId: string; inviteId: string }>(`/api/sessions/${sessionId}/invite-link`, {}).subscribe({
      next: async ({ sessionId: inviteSessionId, inviteId }) => {
        const inviteUrl = `${window.location.origin}/?inviteSession=${encodeURIComponent(inviteSessionId)}&inviteId=${encodeURIComponent(inviteId)}`;

        try {
          await navigator.clipboard.writeText(inviteUrl);
          this.inviteMessage.set('Invite URL copied to clipboard.');
        } catch {
          this.inviteMessage.set(`Invite URL: ${inviteUrl}`);
        }
      },
      error: () => {
        this.inviteMessage.set('Unable to generate invite link.');
      }
    });
  }

  openComposer(): void {
    if (!this.activeSessionId()) {
      return;
    }

    if (this.closeComposerTimer) {
      clearTimeout(this.closeComposerTimer);
      this.closeComposerTimer = undefined;
    }

    this.errorMessage.set('');
    this.isComposerClosing.set(false);
    this.isComposerOpen.set(true);
  }

  closeComposer(): void {
    if (!this.isComposerOpen() || this.isComposerClosing()) {
      return;
    }

    this.errorMessage.set('');
    this.isComposerClosing.set(true);
    this.closeComposerTimer = setTimeout(() => {
      this.isComposerOpen.set(false);
      this.isComposerClosing.set(false);
      this.closeComposerTimer = undefined;
    }, 170);
  }

  submitNote(draft: NoteDraft): void {
    this.errorMessage.set('');

    const payload: CreateNoteRequest = {
      title: draft.title,
      contentHtml: draft.contentHtml,
      color: draft.color,
      authorUserId: this.auth.user()?.sub || undefined,
      author: this.auth.user()?.name || this.auth.user()?.email || undefined,
      ...this.findOpenSpawnPosition(),
      z: this.nextZ++
    };

    this.isSaving.set(true);
    this.http.post<Note>(this.withSessionId('/api/notes'), payload).subscribe({
      next: () => {
        this.isComposerOpen.set(false);
        this.isComposerClosing.set(false);
        this.isSaving.set(false);
      },
      error: () => {
        this.isSaving.set(false);
        this.errorMessage.set('Unable to save note. Ensure the API is running and you are signed in.');
      }
    });
  }

  deleteNote(id: string): void {
    this.http.delete<void>(this.withSessionId('/api/notes/' + id)).subscribe({
      error: () => {
        this.errorMessage.set('Unable to delete note.');
      }
    });
  }

  persistNotePosition(move: NoteMoveRequest): void {
    const payload = { x: move.x, y: move.y, z: move.z };
    this.http.put<Note>(this.withSessionId('/api/notes/' + move.id), payload).subscribe({
      error: () => {
        this.errorMessage.set('Unable to save note position.');
      }
    });
  }

  private async initializeApp(): Promise<void> {
    await this.auth.initialize();

    this.resetSessionSelection();

    if (!this.auth.isAuthenticated()) {
      return;
    }

    const inviteAccepted = await this.tryAcceptInviteFromUrl();
    if (inviteAccepted) {
      return;
    }

    this.loadSessions();
  }

  private resetSessionSelection(): void {
    this.activeSessionId.set(null);
    this.activeSessionName.set('');
    this.notes.set([]);
    this.errorMessage.set('');
    this.inviteMessage.set('');
    this.isComposerOpen.set(false);
    this.isComposerClosing.set(false);
    this.isDrawerOpen.set(false);
    this.activeViewers.set([]);
    this.notesStream?.close();
    this.notesStream = undefined;
    if (this.streamRetryTimer) {
      clearTimeout(this.streamRetryTimer);
      this.streamRetryTimer = undefined;
    }
  }

  private loadSessions(openSessionId?: string): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.http.get<SessionSummary[]>('/api/sessions').subscribe({
      next: (sessions) => {
        this.sessions.set(sessions);
        const owned = sessions.filter((session) => this.isOwnedByCurrentUser(session));
        this.ownedSessions.set(owned);
        this.friendSessions.set(
          sessions.filter((session) => !this.isOwnedByCurrentUser(session) && this.isParticipantCurrentUser(session))
        );
        this.isLoading.set(false);

        if (openSessionId) {
          const matched = sessions.find((session) => session.id === openSessionId);
          if (matched) {
            this.openSession(matched);
          }
        }
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set('Unable to load sessions.');
      }
    });
  }

  private loadNotes(showLoading = true): void {
    if (!this.activeSessionId()) {
      return;
    }

    if (showLoading) {
      this.isLoading.set(true);
    }

    this.errorMessage.set('');

    this.http.get<Note[]>(this.withSessionId('/api/notes')).subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.nextZ = nextZFromNotes(notes);
        this.isLoading.set(false);
      },
      error: (error) => {
        if (error?.status === 403 && error?.error?.code === 'session_access_revoked') {
          this.handleSessionAccessRevoked('You have been removed from this session.');
          return;
        }

        this.isLoading.set(false);
        this.errorMessage.set('Unable to load notes. Start the API and sign in.');
      }
    });
  }

  private startNotesStream(): void {
    this.startNotesStreamAsync().catch(() => {
      this.errorMessage.set('Unable to open live updates stream.');
    });
  }

  private async startNotesStreamAsync(): Promise<void> {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const token = await this.auth.getAccessToken();
    if (!token) {
      if (!this.streamRetryTimer) {
        this.streamRetryTimer = setTimeout(() => {
          this.streamRetryTimer = undefined;
          this.startNotesStream();
        }, 700);
      }
      return;
    }

    if (this.streamRetryTimer) {
      clearTimeout(this.streamRetryTimer);
      this.streamRetryTimer = undefined;
    }

    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return;
    }

    const user = this.auth.user();
    this.activeViewers.set([{
      sub: String(user?.sub || '').trim() || null,
      name: String(user?.name || '').trim() || null,
      email: String(user?.email || '').trim() || null
    }]);

    this.notesStream?.close();
    const streamParams = new URLSearchParams({
      access_token: token,
      sessionId
    });
    this.notesStream = new EventSource('/api/notes/stream?' + streamParams.toString());

    this.notesStream.addEventListener('connected', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data || '{}') as { sessionId?: string; viewers?: SessionViewer[] };
        if (payload.sessionId !== this.activeSessionId()) {
          return;
        }

        this.activeViewers.set(Array.isArray(payload.viewers) ? payload.viewers : []);
        this.loadNotes(false);
      } catch {
        // Ignore malformed connected payloads.
      }
    });

    this.notesStream.addEventListener('notes-updated', () => {
      this.loadNotes(false);
    });

    this.notesStream.addEventListener('presence-updated', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data || '{}') as { sessionId?: string; viewers?: SessionViewer[] };
        if (payload.sessionId !== this.activeSessionId()) {
          return;
        }

        this.activeViewers.set(Array.isArray(payload.viewers) ? payload.viewers : []);
      } catch {
        // Ignore malformed presence events to keep board responsive.
      }
    });

    this.notesStream.addEventListener('session-access-revoked', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data || '{}') as { sessionId?: string; reason?: string };
        if (payload.sessionId && payload.sessionId !== this.activeSessionId()) {
          return;
        }
      } catch {
        // Fall through to revoke handling.
      }

      this.handleSessionAccessRevoked('You have been removed from this session.');
    });
  }

  private findOpenSpawnPosition(): Pick<CreateNoteRequest, 'x' | 'y'> {
    return findOpenSpawnPosition(this.notes(), window.innerWidth, window.innerHeight);
  }

  private migrateLegacyAuthor(): void {
    if (!this.activeSessionId()) {
      return;
    }

    const author = this.auth.user()?.name || this.auth.user()?.email;
    if (!author) {
      return;
    }

    this.http.post<{ changed: boolean }>(this.withSessionId('/api/notes/migrate-author'), { author }).subscribe({
      next: (result) => {
        if (result.changed) {
          this.loadNotes(false);
        }
      },
      error: () => {
        // Keep startup resilient if migration is unavailable.
      }
    });
  }

  private withSessionId(path: string): string {
    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return path;
    }

    const separator = path.includes('?') ? '&' : '?';
    return `${path}${separator}sessionId=${encodeURIComponent(sessionId)}`;
  }

  private isOwnedByCurrentUser(session: SessionSummary): boolean {
    const user = this.auth.user();
    const ownerSub = String(session.owner?.sub || '').trim();
    const ownerEmail = String(session.owner?.email || '').trim().toLowerCase();
    const userSub = String(user?.sub || '').trim();
    const userEmail = String(user?.email || '').trim().toLowerCase();

    const subMatch = !!ownerSub && !!userSub && ownerSub === userSub;
    const emailMatch = !!ownerEmail && !!userEmail && ownerEmail === userEmail;
    return subMatch || emailMatch;
  }

  private isParticipantCurrentUser(session: SessionSummary): boolean {
    const user = this.auth.user();
    const userSub = String(user?.sub || '').trim();
    const userEmail = String(user?.email || '').trim().toLowerCase();
    const participants = Array.isArray(session.participants) ? session.participants : [];

    return participants.some((participant) => {
      const participantSub = String(participant.sub || '').trim();
      const participantEmail = String(participant.email || '').trim().toLowerCase();
      const subMatch = !!participantSub && !!userSub && participantSub === userSub;
      const emailMatch = !!participantEmail && !!userEmail && participantEmail === userEmail;
      return subMatch || emailMatch;
    });
  }

  currentViewerKey(): string {
    const user = this.auth.user();
    return String(user?.sub || '').trim()
      || String(user?.email || '').trim().toLowerCase()
      || String(user?.name || '').trim().toLowerCase();
  }

  presenceViewers(): SessionViewer[] {
    const deduped = new Map<string, SessionViewer>();

    for (const viewer of this.activeViewers()) {
      if (!viewer || typeof viewer !== 'object') {
        continue;
      }

      const key = this.presenceViewerKey(viewer);
      if (!key || deduped.has(key)) {
        continue;
      }

      deduped.set(key, viewer);
    }

    const viewers = Array.from(deduped.values());
    if (viewers.length > 0) {
      return viewers;
    }

    const currentKey = this.currentViewerKey();
    if (!currentKey) {
      return [];
    }

    if (currentKey.includes('@')) {
      return [{ email: currentKey }];
    }

    return [{ sub: currentKey }];
  }

  readonly trackPresenceViewer = (_: number, viewer: SessionViewer): string => this.presenceViewerKey(viewer);

  presenceViewerInitials(viewer: SessionViewer): string {
    const label = this.presenceViewerInitialsSource(viewer);
    const parts = label.split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
      return '?';
    }

    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }

    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  presenceViewerLabel(viewer: SessionViewer): string {
    const name = String(viewer.name || '').trim();
    if (name) {
      return name;
    }

    const email = String(viewer.email || '').trim();
    if (email) {
      return email;
    }

    const sub = String(viewer.sub || '').trim();
    if (sub) {
      return sub;
    }

    return 'Unknown user';
  }

  presenceViewerHoverText(viewer: SessionViewer): string {
    const fullName = String(viewer.name || '').trim();
    if (fullName) {
      return fullName;
    }

    return this.presenceViewerLabel(viewer);
  }

  presenceViewerBorderColor(viewer: SessionViewer): string {
    const seed = this.presenceViewerKey(viewer) || 'viewer';
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }

    const hue = hash % 360;
    return `hsl(${hue} 62% 42%)`;
  }

  presenceViewerBackgroundColor(viewer: SessionViewer): string {
    if (!this.isCurrentPresenceViewer(viewer)) {
      return 'rgba(255, 255, 255, 0.92)';
    }

    const seed = this.presenceViewerKey(viewer) || 'viewer';
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }

    const hue = hash % 360;
    return `hsl(${hue} 78% 92%)`;
  }

  isCurrentPresenceViewer(viewer: SessionViewer): boolean {
    const currentKey = this.currentViewerKey();
    if (!currentKey) {
      return false;
    }

    return this.presenceViewerKey(viewer) === currentKey;
  }

  canRemovePresenceViewer(viewer: SessionViewer): boolean {
    if (!this.canManageCurrentSession()) {
      return false;
    }

    if (this.isOwnerPresenceViewer(viewer)) {
      return false;
    }

    return !!this.presenceViewerKey(viewer);
  }

  private presenceViewerKey(viewer: SessionViewer): string {
    return (String(viewer.sub || '').trim()
      || String(viewer.email || '').trim().toLowerCase()
      || String(viewer.name || '').trim().toLowerCase()).toLowerCase();
  }

  private isOwnerPresenceViewer(viewer: SessionViewer): boolean {
    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return false;
    }

    const activeSession = this.sessions().find((session) => session.id === sessionId);
    if (!activeSession) {
      return false;
    }

    const ownerSub = String(activeSession.owner?.sub || '').trim();
    const ownerEmail = String(activeSession.owner?.email || '').trim().toLowerCase();
    const viewerSub = String(viewer.sub || '').trim();
    const viewerEmail = String(viewer.email || '').trim().toLowerCase();
    const subMatch = !!ownerSub && !!viewerSub && ownerSub === viewerSub;
    const emailMatch = !!ownerEmail && !!viewerEmail && ownerEmail === viewerEmail;
    return subMatch || emailMatch;
  }

  private presenceViewerInitialsSource(viewer: SessionViewer): string {
    if (this.isCurrentPresenceViewer(viewer)) {
      const authDisplayName = String(this.auth.user()?.name || '').trim();
      if (authDisplayName) {
        return authDisplayName;
      }
    }

    const viewerName = String(viewer.name || '').trim();
    if (viewerName) {
      return viewerName;
    }

    const viewerSub = String(viewer.sub || '').trim();
    if (viewerSub) {
      return viewerSub.slice(0, 2);
    }

    const viewerEmail = String(viewer.email || '').trim();
    if (viewerEmail) {
      return viewerEmail.slice(0, 2);
    }

    return '?';
  }

  canManageCurrentSession(): boolean {
    const sessionId = this.activeSessionId();
    if (!sessionId) {
      return false;
    }

    const session = this.sessions().find((candidate) => candidate.id === sessionId);
    if (!session) {
      return false;
    }

    return this.isOwnedByCurrentUser(session) || this.isAdminUser();
  }

  private isAdminUser(): boolean {
    const user = this.auth.user() as Record<string, unknown> | null;
    if (!user) {
      return false;
    }

    const roleCandidates: unknown[] = [
      user['role'],
      user['roles'],
      user['app_metadata'],
      user['https://stickyfriends.app/roles'],
      user['https://stickyfriends.app/role']
    ];

    for (const candidate of roleCandidates) {
      if (this.containsAdminRole(candidate)) {
        return true;
      }
    }

    return false;
  }

  private containsAdminRole(value: unknown): boolean {
    if (!value) {
      return false;
    }

    if (typeof value === 'string') {
      return value.trim().toLowerCase() === 'admin';
    }

    if (Array.isArray(value)) {
      return value.some((entry) => this.containsAdminRole(entry));
    }

    if (typeof value === 'object') {
      return Object.values(value as Record<string, unknown>).some((entry) => this.containsAdminRole(entry));
    }

    return false;
  }

  isLobbyVisible(): boolean {
    return this.auth.isAuthenticated() && this.activeSessionId() === null;
  }

  isSessionBoardVisible(): boolean {
    return this.auth.isAuthenticated() && this.activeSessionId() !== null;
  }

  private async tryAcceptInviteFromUrl(): Promise<boolean> {
    const searchParams = new URLSearchParams(window.location.search);
    const sessionId = (searchParams.get('inviteSession') || '').trim();
    const inviteId = (searchParams.get('inviteId') || '').trim();

    if (!sessionId || !inviteId) {
      return false;
    }

    const user = this.auth.user();

    return await new Promise<boolean>((resolve) => {
      this.http.post<{ id: string; name: string }>('/api/sessions/accept-invite-link', {
        sessionId,
        inviteId,
        name: user?.name || null,
        email: user?.email || null
      }).subscribe({
        next: (session) => {
          window.history.replaceState({}, document.title, window.location.pathname);
          this.loadSessions(session.id);
          resolve(true);
        },
        error: () => {
          window.history.replaceState({}, document.title, window.location.pathname);
          this.errorMessage.set('Unable to accept invite link.');
          this.loadSessions();
          resolve(true);
        }
      });
    });
  }
}
