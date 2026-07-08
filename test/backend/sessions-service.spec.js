const { expect } = require('chai');
const {
  removeParticipant,
  revokeParticipantBan
} = require('../../backend/services/sessions-service');

describe('sessions-service', () => {
  it('removes participant when requested by session owner', () => {
    const session = {
      id: 's1',
      owner: { sub: 'owner-sub', email: 'owner@example.com' },
      participants: [
        { sub: 'participant-1', email: 'p1@example.com', name: 'Participant One', role: 'participant' },
        { sub: 'participant-2', email: 'p2@example.com', name: 'Participant Two', role: 'participant' }
      ],
      updatedAt: '2026-01-01T00:00:00.000Z'
    };

    const result = removeParticipant(
      [session],
      's1',
      { sub: 'owner-sub', email: 'owner@example.com' },
      { participantSub: 'participant-1' }
    );

    expect(result.error).to.equal(undefined);
    expect(result.changed).to.equal(true);
    expect(result.participants).to.have.length(1);
    expect(result.participants[0].sub).to.equal('participant-2');
    expect(session.banList).to.be.an('array').with.length(1);
    expect(session.banList[0].sub).to.equal('participant-1');
  });

  it('rejects removal when caller is not owner', () => {
    const session = {
      id: 's1',
      owner: { sub: 'owner-sub', email: 'owner@example.com' },
      participants: [{ sub: 'participant-1', email: 'p1@example.com' }]
    };

    const result = removeParticipant(
      [session],
      's1',
      { sub: 'participant-2', email: 'p2@example.com' },
      { participantSub: 'participant-1' }
    );

    expect(result.error).to.equal('Only the session owner can remove participants.');
    expect(result.status).to.equal(403);
  });

  it('does not allow owner to be removed', () => {
    const session = {
      id: 's1',
      owner: { sub: 'owner-sub', email: 'owner@example.com' },
      participants: [{ sub: 'participant-1', email: 'p1@example.com' }]
    };

    const result = removeParticipant(
      [session],
      's1',
      { sub: 'owner-sub', email: 'owner@example.com' },
      { participantSub: 'owner-sub' }
    );

    expect(result.error).to.equal('Session owner cannot be removed.');
    expect(result.status).to.equal(400);
  });

  it('revokes a participant ban when requested by owner', () => {
    const session = {
      id: 's1',
      owner: { sub: 'owner-sub', email: 'owner@example.com' },
      participants: [{ sub: 'participant-live', email: 'live@example.com' }],
      banList: [
        { sub: 'participant-1', email: 'p1@example.com' },
        { sub: 'participant-2', email: 'p2@example.com' }
      ]
    };

    const result = revokeParticipantBan(
      [session],
      's1',
      { sub: 'owner-sub', email: 'owner@example.com' },
      { participantSub: 'participant-2' }
    );

    expect(result.error).to.equal(undefined);
    expect(result.changed).to.equal(true);
    expect(result.banList).to.have.length(1);
    expect(result.banList[0].sub).to.equal('participant-1');
    expect(session.participants).to.have.length(1);
    expect(session.participants[0].sub).to.equal('participant-live');
  });

  it('rejects ban revocation when caller is not owner', () => {
    const session = {
      id: 's1',
      owner: { sub: 'owner-sub', email: 'owner@example.com' },
      banList: [{ sub: 'participant-1', email: 'p1@example.com' }]
    };

    const result = revokeParticipantBan(
      [session],
      's1',
      { sub: 'participant-9', email: 'p9@example.com' },
      { participantSub: 'participant-1' }
    );

    expect(result.error).to.equal('Only the session owner can revoke bans.');
    expect(result.status).to.equal(403);
  });
});
