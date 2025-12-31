// @ts-nocheck
/**
 * Enhanced tests for GroupCallRequest - VGCS State Machine & Business Logic
 * 
 * Coverage Focus:
 * - VGCS state machine transitions (N0_NULL → N1_INITIATED → N3_ESTABLISHING → N2_ACTIVE → N4_TERMINATING)
 * - Participant management (add/remove/duplicate prevention)
 * - Channel priority calculation (GROUP vs REC vs EMERGENCY)
 * - State validation and invariants
 * - toEmittable serialization logic
 */

import GroupCallRequest from '../../src/model/groupcallrequest.js';
import BaseCall from '../../src/model/BaseCall.js';
import Phone from '../../src/model/phone.js';
import Location from '../../src/model/location.js';

describe('GroupCallRequest - Enhanced Coverage', () => {
  let senderPhone, participant1, participant2, participant3;

  beforeEach(() => {
    const loc1 = new Location('sim1', 'panel1');
    const loc2 = new Location('sim1', 'panel2');
    const loc3 = new Location('sim1', 'panel3');
    const loc4 = new Location('sim1', 'panel4');

    senderPhone = new Phone('sender-1', 'Sender Phone', Phone.TYPES.FIXED, loc1);
    participant1 = new Phone('part-1', 'Participant 1', Phone.TYPES.FIXED, loc2);
    participant2 = new Phone('part-2', 'Participant 2', Phone.TYPES.FIXED, loc3);
    participant3 = new Phone('part-3', 'Participant 3', Phone.TYPES.FIXED, loc4);
  });

  describe('VGCS State Machine - Valid Transitions', () => {
    test('should allow N0_NULL → N1_INITIATED transition', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.status).toBe(BaseCall.STATUS.N0_NULL);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      expect(call.status).toBe(BaseCall.STATUS.N1_INITIATED);
    });

    test('should allow N1_INITIATED → N3_ESTABLISHING transition', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      expect(call.status).toBe(BaseCall.STATUS.N3_ESTABLISHING);
    });

    test('should allow N3_ESTABLISHING → N2_ACTIVE transition', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      expect(call.status).toBe(BaseCall.STATUS.N2_ACTIVE);
      expect(call.isActive()).toBe(true);
    });

    test('should allow N2_ACTIVE → N4_TERMINATING transition', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      expect(call.status).toBe(BaseCall.STATUS.N4_TERMINATING);
      expect(call.isTerminating()).toBe(true);
    });

    test('should allow N4_TERMINATING → N0_NULL transition (cleanup)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      
      call.updateStatus(BaseCall.STATUS.N0_NULL);
      expect(call.status).toBe(BaseCall.STATUS.N0_NULL);
      expect(call.isTerminating()).toBe(true); // N0_NULL also counts as terminating
    });

    test('should allow N1_INITIATED → N4_TERMINATING emergency abort', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      
      // Emergency abort before establishing
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      expect(call.status).toBe(BaseCall.STATUS.N4_TERMINATING);
    });

    test('should allow N3_ESTABLISHING → N4_TERMINATING abort', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      
      // Abort during establishing phase
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      expect(call.status).toBe(BaseCall.STATUS.N4_TERMINATING);
    });
  });

  describe('VGCS State Machine - Invalid Transitions', () => {
    test('should reject N0_NULL → N2_ACTIVE (skip initiated)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      }).toThrow(/Invalid status transition/);
    });

    test('should reject N1_INITIATED → N2_ACTIVE (skip establishing)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      
      expect(() => {
        call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      }).toThrow(/Invalid status transition/);
    });

    test('should reject N2_ACTIVE → N1_INITIATED (backward)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      
      expect(() => {
        call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      }).toThrow(/Invalid status transition/);
    });

    test('should reject N4_TERMINATING → N2_ACTIVE (resurrection)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      
      expect(() => {
        call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      }).toThrow(/Invalid status transition/);
    });

    test('should reject P2P status (N5_CONNECTED) for group calls', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.updateStatus(BaseCall.STATUS.N5_CONNECTED);
      }).toThrow(/Invalid VGCS status/);
    });

    test('should reject invalid status string', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.updateStatus('INVALID_STATUS');
      }).toThrow(/Invalid VGCS status/);
    });
  });

  describe('Participant Management', () => {
    test('should add participant successfully', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      call.addParticipant(participant1);
      
      expect(call.getParticipantCount()).toBe(1);
      expect(call.includesPhone(participant1)).toBe(true);
    });

    test('should add multiple participants', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      call.addParticipant(participant3);
      
      expect(call.getParticipantCount()).toBe(3);
      expect(call.getTotalUserCount()).toBe(4); // 3 participants + 1 sender
    });

    test('should prevent duplicate participant addition (Set behavior)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      call.addParticipant(participant1);
      call.addParticipant(participant1); // Duplicate
      
      expect(call.getParticipantCount()).toBe(1); // Set prevents duplicates
    });

    test('should reject null participant', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.addParticipant(null);
      }).toThrow('Participant cannot be null');
    });

    test('should reject undefined participant', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.addParticipant(undefined);
      }).toThrow('Participant cannot be null');
    });

    test('should reject sender as participant (business rule)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(() => {
        call.addParticipant(senderPhone);
      }).toThrow('Sender cannot be added as participant');
    });

    test('should remove participant successfully', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      
      const removed = call.removeParticipant(participant1);
      
      expect(removed).toBe(true);
      expect(call.getParticipantCount()).toBe(1);
      expect(call.includesPhone(participant1)).toBe(false);
      expect(call.includesPhone(participant2)).toBe(true);
    });

    test('should return false when removing non-existent participant', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      
      const removed = call.removeParticipant(participant2);
      
      expect(removed).toBe(false);
      expect(call.getParticipantCount()).toBe(1);
    });

    test('should handle removing null participant gracefully', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      const removed = call.removeParticipant(null);
      
      expect(removed).toBe(false);
    });

    test('should handle removing undefined participant gracefully', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      const removed = call.removeParticipant(undefined);
      
      expect(removed).toBe(false);
    });
  });

  describe('Phone Membership Queries', () => {
    test('should recognize sender as included', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.includesPhone(senderPhone)).toBe(true);
      expect(call.isSender(senderPhone)).toBe(true);
    });

    test('should recognize participant as included', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      
      expect(call.includesPhone(participant1)).toBe(true);
      expect(call.isSender(participant1)).toBe(false);
    });

    test('should return false for phone not in call', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      
      expect(call.includesPhone(participant2)).toBe(false);
      expect(call.isSender(participant2)).toBe(false);
    });

    test('should handle null phone queries gracefully', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.includesPhone(null)).toBe(false);
      expect(call.isSender(null)).toBe(false);
    });

    test('getAllPhones should include sender and all participants', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      
      const allPhones = call.getAllPhones();
      
      expect(allPhones).toHaveLength(3);
      expect(allPhones).toContain(senderPhone);
      expect(allPhones).toContain(participant1);
      expect(allPhones).toContain(participant2);
    });

    test('getAllParticipants should equal getAllPhones', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      
      expect(call.getAllParticipants()).toEqual(call.getAllPhones());
    });
  });

  describe('Channel Priority Calculation', () => {
    test('should assign priority 3 for GROUP NORMAL calls (lower priority)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL);
      
      expect(call.channelPriority).toBe(3); // Lower number = lower priority
    });

    test('should assign priority 2 for GROUP URGENT calls (medium priority)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.URGENT);
      
      expect(call.channelPriority).toBe(2);
    });

    test('should assign priority 1 for GROUP EMERGENCY calls (highest priority)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.EMERGENCY);
      
      expect(call.channelPriority).toBe(1); // Lower number = higher priority
    });

    test('should assign priority 3 for REC NORMAL calls', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.REC, BaseCall.LEVELS.NORMAL);
      
      expect(call.channelPriority).toBe(3);
    });

    test('should assign priority 2 for REC URGENT calls', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.REC, BaseCall.LEVELS.URGENT);
      
      expect(call.channelPriority).toBe(2);
    });

    test('should assign priority 1 for REC EMERGENCY calls', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      
      expect(call.channelPriority).toBe(1);
    });

    test('should default to NORMAL level if not specified', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.level).toBe(BaseCall.LEVELS.NORMAL);
      expect(call.channelPriority).toBe(3);
    });
  });

  describe('toEmittable Serialization', () => {
    test('should serialize GROUP call with correct structure', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.URGENT);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      
      const emittable = call.toEmittable();
      
      // Should have common fields
      expect(emittable.id).toBeDefined();
      expect(emittable.type).toBe(BaseCall.TYPES.GROUP);
      expect(emittable.status).toBe(BaseCall.STATUS.N0_NULL);
      expect(emittable.level).toBe(BaseCall.LEVELS.URGENT);
      
      // Should have group-specific fields
      expect(emittable.groupId).toBe('group-1');
      expect(emittable.sender).toEqual(senderPhone.toSimple());
      expect(emittable.participantCount).toBe(2);
      expect(emittable.totalUsers).toBe(3);
      expect(emittable.channelPriority).toBe(2); // URGENT = priority 2
      
      // Target field for GROUP should be groupId string
      expect(emittable.target).toBe('group-1');
      
      // Receiver field should be CallGroup representation
      expect(emittable.receiver).toEqual({
        groupId: 'group-1',
        participants: expect.arrayContaining([
          expect.objectContaining({ id: 'part-1' }),
          expect.objectContaining({ id: 'part-2' })
        ]),
        participantCount: 2,
        totalUsers: 3,
        type: 'GROUP'
      });
    });

    test('should serialize REC call with correct target (phone ID array)', () => {
      const call = new GroupCallRequest(senderPhone, 'rec-1', BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      call.addParticipant(participant3);
      
      const emittable = call.toEmittable();
      
      expect(emittable.type).toBe(BaseCall.TYPES.REC);
      
      // Target for REC should be array of participant phone IDs
      expect(emittable.target).toEqual(['part-1', 'part-2', 'part-3']);
      
      // Receiver should indicate REC type
      expect(emittable.receiver.type).toBe('REC');
    });

    test('should serialize empty GROUP call (no participants)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      const emittable = call.toEmittable();
      
      expect(emittable.participantCount).toBe(0);
      expect(emittable.totalUsers).toBe(1); // Only sender
      expect(emittable.participants).toEqual([]);
      expect(emittable.target).toBe('group-1');
    });

    test('should include options if provided', () => {
      const options = { autoAnswer: true, recording: true };
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, options);
      
      const emittable = call.toEmittable();
      
      // Options are merged with defaults
      expect(emittable.options).toEqual({
        priority: BaseCall.LEVELS.NORMAL,
        immediateSetup: false,
        autoAnswer: true,
        recording: true
      });
    });
  });

  describe('State Inquiry Methods', () => {
    test('isActive should return true only in N2_ACTIVE', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.isActive()).toBe(false); // N0_NULL
      
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      expect(call.isActive()).toBe(false);
      
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      expect(call.isActive()).toBe(false);
      
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      expect(call.isActive()).toBe(true);
      
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      expect(call.isActive()).toBe(false);
    });

    test('isTerminating should return true for N4_TERMINATING and N0_NULL', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.isTerminating()).toBe(true); // N0_NULL counts as terminating
      
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      expect(call.isTerminating()).toBe(false);
      
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      expect(call.isTerminating()).toBe(false);
      
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      expect(call.isTerminating()).toBe(false);
      
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
      expect(call.isTerminating()).toBe(true);
      
      call.updateStatus(BaseCall.STATUS.N0_NULL);
      expect(call.isTerminating()).toBe(true);
    });
  });

  describe('toString Debugging', () => {
    test('should produce readable string representation', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP, BaseCall.LEVELS.URGENT);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      
      const str = call.toString();
      
      expect(str).toContain('GroupCallRequest');
      expect(str).toContain('group-1');
      expect(str).toContain('sender-1');
      expect(str).toContain('participants=2');
      expect(str).toContain(BaseCall.TYPES.GROUP);
      expect(str).toContain(BaseCall.STATUS.N0_NULL);
    });

    test('should reflect REC type in string', () => {
      const call = new GroupCallRequest(senderPhone, 'rec-1', BaseCall.TYPES.REC);
      
      const str = call.toString();
      
      expect(str).toContain(BaseCall.TYPES.REC);
      expect(str).toContain('rec-1');
    });
  });

  describe('Constructor Validation (existing coverage)', () => {
    test('should reject P2P type', () => {
      expect(() => {
        new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.P2P);
      }).toThrow('GroupCallRequest only supports GROUP and REC types');
    });

    test('should initialize with empty participant set', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.participants).toBeInstanceOf(Set);
      expect(call.participants.size).toBe(0);
    });

    test('should initialize in N0_NULL state', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      expect(call.status).toBe(BaseCall.STATUS.N0_NULL);
    });
  });

  describe('Edge Cases & Invariants', () => {
    test('should maintain participant uniqueness through Set', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      call.addParticipant(participant1);
      call.addParticipant(participant1);
      call.addParticipant(participant1);
      
      // Set automatically prevents duplicates
      expect(call.getParticipantCount()).toBe(1);
    });

    test('should preserve participants across status changes', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      
      expect(call.getParticipantCount()).toBe(2);
      expect(call.includesPhone(participant1)).toBe(true);
      expect(call.includesPhone(participant2)).toBe(true);
    });

    test('should handle rapid add/remove operations', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      
      call.addParticipant(participant1);
      call.addParticipant(participant2);
      call.removeParticipant(participant1);
      call.addParticipant(participant3);
      call.removeParticipant(participant2);
      
      expect(call.getParticipantCount()).toBe(1);
      expect(call.includesPhone(participant3)).toBe(true);
      expect(call.includesPhone(participant1)).toBe(false);
      expect(call.includesPhone(participant2)).toBe(false);
    });

    test('should handle large participant sets efficiently (Set performance)', () => {
      const call = new GroupCallRequest(senderPhone, 'group-1', BaseCall.TYPES.GROUP);
      const phones = [];
      
      // Add 100 participants
      for (let i = 0; i < 100; i++) {
        const phone = new Phone(`phone-${i}`, `Phone ${i}`, Phone.TYPES.MOBILE);
        phones.push(phone);
        call.addParticipant(phone);
      }
      
      expect(call.getParticipantCount()).toBe(100);
      expect(call.getTotalUserCount()).toBe(101); // 100 + sender
      
      // Verify random participant lookup works
      expect(call.includesPhone(phones[50])).toBe(true);
    });
  });
});
