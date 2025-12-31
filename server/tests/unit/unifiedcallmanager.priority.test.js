import { jest } from '@jest/globals';
import UnifiedCallManager from '../../src/UnifiedCallManager.js';
import Phone from '../../src/model/phone.js';
import CallRequest from '../../src/model/callrequest.js';
import GroupCallRequest from '../../src/model/groupcallrequest.js';
import BaseCall from '../../src/model/BaseCall.js';

// Mock chalk
jest.mock('chalk', () => ({
  yellow: jest.fn((msg) => msg),
  red: jest.fn((msg) => msg),
  green: jest.fn((msg) => msg),
  blue: jest.fn((msg) => msg)
}));

describe('UnifiedCallManager - Priority System', () => {
  describe('getCallPriority', () => {
    let manager;

    beforeEach(() => {
      const phoneManager = {};
      const bot = {};
      const io = null;
      manager = new UnifiedCallManager(phoneManager, bot, io);
    });

    test('should return priority 1 for REC calls (highest priority)', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY)).toBe(1);
      expect(manager.getCallPriority(BaseCall.TYPES.REC, BaseCall.LEVELS.URGENT)).toBe(1);
      expect(manager.getCallPriority(BaseCall.TYPES.REC, BaseCall.LEVELS.NORMAL)).toBe(1);
    });

    test('should return priority 2 for emergency P2P calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.P2P, BaseCall.LEVELS.EMERGENCY)).toBe(2);
    });

    test('should return priority 2 for emergency GROUP calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.GROUP, BaseCall.LEVELS.EMERGENCY)).toBe(2);
    });

    test('should return priority 3 for urgent P2P calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.P2P, BaseCall.LEVELS.URGENT)).toBe(3);
    });

    test('should return priority 3 for urgent GROUP calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.GROUP, BaseCall.LEVELS.URGENT)).toBe(3);
    });

    test('should return priority 4 for normal P2P calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL)).toBe(4);
    });

    test('should return priority 4 for normal GROUP calls', () => {
      expect(manager.getCallPriority(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL)).toBe(4);
    });

    test('should return 999 for unknown call type/level combinations', () => {
      expect(manager.getCallPriority('UNKNOWN_TYPE', 'UNKNOWN_LEVEL')).toBe(999);
    });

    test('should handle call object as first parameter', () => {
      const call = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.EMERGENCY
      };
      expect(manager.getCallPriority(call)).toBe(2);
    });

    test('should handle call object with REC type', () => {
      const call = {
        type: BaseCall.TYPES.REC,
        level: BaseCall.LEVELS.NORMAL
      };
      expect(manager.getCallPriority(call)).toBe(1);
    });
  });

  describe('compareCallPriorities', () => {
    let manager;

    beforeEach(() => {
      manager = new UnifiedCallManager({}, {}, null);
    });

    test('should prefer REC over emergency P2P', () => {
      const recCall = {
        type: BaseCall.TYPES.REC,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => [new Phone('p1', 'P1', Phone.TYPES.MOBILE)]
      };
      const emergencyP2P = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.EMERGENCY,
        getAllPhones: () => [new Phone('p2', 'P2', Phone.TYPES.MOBILE), new Phone('p3', 'P3', Phone.TYPES.MOBILE)]
      };
      
      // REC (priority 1) < Emergency P2P (priority 2), so should return negative
      expect(manager.compareCallPriorities(recCall, emergencyP2P)).toBeLessThan(0);
      expect(manager.compareCallPriorities(emergencyP2P, recCall)).toBeGreaterThan(0);
    });

    test('should prefer emergency over urgent calls', () => {
      const emergency = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.EMERGENCY,
        getAllPhones: () => [new Phone('p1', 'P1', Phone.TYPES.MOBILE)]
      };
      const urgent = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.URGENT,
        getAllPhones: () => [new Phone('p2', 'P2', Phone.TYPES.MOBILE)]
      };
      
      expect(manager.compareCallPriorities(emergency, urgent)).toBeLessThan(0);
      expect(manager.compareCallPriorities(urgent, emergency)).toBeGreaterThan(0);
    });

    test('should prefer urgent over normal calls', () => {
      const urgent = {
        type: BaseCall.TYPES.GROUP,
        level: BaseCall.LEVELS.URGENT,
        getAllPhones: () => []
      };
      const normal = {
        type: BaseCall.TYPES.GROUP,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => []
      };
      
      expect(manager.compareCallPriorities(urgent, normal)).toBeLessThan(0);
    });

    test('should prefer calls with fewer participants when same priority', () => {
      const callWith1Participant = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => [new Phone('p1', 'P1', Phone.TYPES.MOBILE)]
      };
      const callWith3Participants = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => [
          new Phone('p1', 'P1', Phone.TYPES.MOBILE),
          new Phone('p2', 'P2', Phone.TYPES.MOBILE),
          new Phone('p3', 'P3', Phone.TYPES.MOBILE)
        ]
      };
      
      // Fewer participants = easier to preempt, so prefer
      expect(manager.compareCallPriorities(callWith1Participant, callWith3Participants)).toBeLessThan(0);
      expect(manager.compareCallPriorities(callWith3Participants, callWith1Participant)).toBeGreaterThan(0);
    });

    test('should return 0 for calls with same priority and participant count', () => {
      const call1 = {
        type: BaseCall.TYPES.P2P,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => [new Phone('p1', 'P1', Phone.TYPES.MOBILE), new Phone('p2', 'P2', Phone.TYPES.MOBILE)]
      };
      const call2 = {
        type: BaseCall.TYPES.GROUP,
        level: BaseCall.LEVELS.NORMAL,
        getAllPhones: () => [new Phone('p3', 'P3', Phone.TYPES.MOBILE), new Phone('p4', 'P4', Phone.TYPES.MOBILE)]
      };
      
      expect(manager.compareCallPriorities(call1, call2)).toBe(0);
    });
  });

  describe('selectChannelToTerminate', () => {
    let manager;

    beforeEach(() => {
      const bot = {
        getChannelUsageInfo: jest.fn(() => null)
      };
      manager = new UnifiedCallManager({}, bot, null);
    });

    test('should return null when bot has no channel stats', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => null);
      
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      expect(result).toBeNull();
    });

    test('should return null when no channels exist', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({ channels: [] }));
      
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      expect(result).toBeNull();
    });

    test('should return null when no active channels (0 participants)', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({
        channels: [
          { participantCount: 0, callType: BaseCall.TYPES.P2P, callLevel: BaseCall.LEVELS.NORMAL }
        ]
      }));
      
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      expect(result).toBeNull();
    });

    test('should return null when all channels have higher or equal priority', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({
        channels: [
          { participantCount: 2, callType: BaseCall.TYPES.REC, priority: 1 },
          { participantCount: 3, callType: BaseCall.TYPES.P2P, callLevel: BaseCall.LEVELS.EMERGENCY, priority: 2 }
        ]
      }));
      
      // Requesting emergency P2P (priority 2), but all channels are priority 1-2
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.P2P, BaseCall.LEVELS.EMERGENCY);
      expect(result).toBeNull();
    });

    test('should select channel with lowest real priority (highest numeric value)', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({
        channels: [
          { 
            participantCount: 2, 
            callType: BaseCall.TYPES.P2P, 
            callLevel: BaseCall.LEVELS.NORMAL, 
            priority: 4,
            channelId: 'channel-normal'
          },
          { 
            participantCount: 2, 
            callType: BaseCall.TYPES.P2P, 
            callLevel: BaseCall.LEVELS.URGENT, 
            priority: 3,
            channelId: 'channel-urgent'
          }
        ]
      }));
      
      // Requesting emergency (priority 2), should select normal call (priority 4)
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.P2P, BaseCall.LEVELS.EMERGENCY);
      expect(result).not.toBeNull();
      expect(result.channelId).toBe('channel-normal');
    });

    test('should prefer channel with fewer participants when priorities equal', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({
        channels: [
          { 
            participantCount: 5, 
            callType: BaseCall.TYPES.P2P, 
            callLevel: BaseCall.LEVELS.NORMAL, 
            priority: 4,
            channelId: 'channel-large'
          },
          { 
            participantCount: 2, 
            callType: BaseCall.TYPES.P2P, 
            callLevel: BaseCall.LEVELS.NORMAL, 
            priority: 4,
            channelId: 'channel-small'
          }
        ]
      }));
      
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.P2P, BaseCall.LEVELS.EMERGENCY);
      expect(result).not.toBeNull();
      expect(result.channelId).toBe('channel-small');
    });

    test('should handle channels without explicit priority field', () => {
      manager.bot.getChannelUsageInfo = jest.fn(() => ({
        channels: [
          { 
            participantCount: 2, 
            callType: BaseCall.TYPES.P2P, 
            callLevel: BaseCall.LEVELS.NORMAL,
            channelId: 'channel-no-priority'
          }
        ]
      }));
      
      // Should calculate priority from callType and callLevel
      const result = manager.selectChannelToTerminate(BaseCall.TYPES.REC, BaseCall.LEVELS.EMERGENCY);
      expect(result).not.toBeNull();
      expect(result.channelId).toBe('channel-no-priority');
    });
  });
});

describe('UnifiedCallManager - Call Queue Management', () => {
  describe('getCallsForPhone', () => {
    let manager;
    let phone1, phone2, phone3;

    beforeEach(() => {
      manager = new UnifiedCallManager({}, {}, null);
      phone1 = new Phone('phone1', 'Phone 1', Phone.TYPES.MOBILE);
      phone2 = new Phone('phone2', 'Phone 2', Phone.TYPES.MOBILE);
      phone3 = new Phone('phone3', 'Phone 3', Phone.TYPES.MOBILE);
    });

    test('should return empty array for null phone', () => {
      const result = manager.getCallsForPhone(null);
      expect(result).toEqual([]);
    });

    test('should return empty array for undefined phone', () => {
      const result = manager.getCallsForPhone(undefined);
      expect(result).toEqual([]);
    });

    test('should return empty array when phone has no calls', () => {
      const result = manager.getCallsForPhone(phone1);
      expect(result).toEqual([]);
    });

    test('should find phone in active calls', () => {
      const call = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      call.status = BaseCall.STATUS.ACCEPTED;
      manager.activeCalls.set(call.id, call);

      const result = manager.getCallsForPhone(phone1);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(call.id);
    });

    test('should find phone in requested calls', () => {
      const call = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      call.status = BaseCall.STATUS.OFFERED;
      manager.requestedCalls.set(call.id, call);

      const result = manager.getCallsForPhone(phone2);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(call.id);
    });

    test('should find phone in both requested and active calls', () => {
      const requestedCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      requestedCall.status = BaseCall.STATUS.OFFERED;
      manager.requestedCalls.set(requestedCall.id, requestedCall);

      const activeCall = new CallRequest(phone1, phone3, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      activeCall.status = BaseCall.STATUS.ACCEPTED;
      manager.activeCalls.set(activeCall.id, activeCall);

      const result = manager.getCallsForPhone(phone1);
      expect(result).toHaveLength(2);
      expect(result.some(c => c.id === requestedCall.id)).toBe(true);
      expect(result.some(c => c.id === activeCall.id)).toBe(true);
    });

    test('should not include calls where phone is not involved', () => {
      const call = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      manager.activeCalls.set(call.id, call);

      const result = manager.getCallsForPhone(phone3);
      expect(result).toEqual([]);
    });

    test('should not return past calls', () => {
      const pastCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      pastCall.status = BaseCall.STATUS.ENDED;
      manager.pastCalls.set(pastCall.id, pastCall);

      const result = manager.getCallsForPhone(phone1);
      expect(result).toEqual([]);
    });
  });

  describe('getCallQueueForPhone', () => {
    let manager;
    let phone1, phone2, phone3;

    beforeEach(() => {
      manager = new UnifiedCallManager({}, {}, null);
      phone1 = new Phone('phone1', 'Phone 1', Phone.TYPES.MOBILE);
      phone2 = new Phone('phone2', 'Phone 2', Phone.TYPES.MOBILE);
      phone3 = new Phone('phone3', 'Phone 3', Phone.TYPES.MOBILE);
    });

    test('should return empty array for null phone', () => {
      const result = manager.getCallQueueForPhone(null);
      expect(result).toEqual([]);
    });

    test('should return empty array for undefined phone', () => {
      const result = manager.getCallQueueForPhone(undefined);
      expect(result).toEqual([]);
    });

    test('should sort current calls by priority', () => {
      const normalCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      const urgentCall = new CallRequest(phone1, phone3, BaseCall.LEVELS.URGENT, BaseCall.TYPES.P2P);
      const emergencyCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.EMERGENCY, BaseCall.TYPES.P2P);

      manager.requestedCalls.set(normalCall.id, normalCall);
      manager.requestedCalls.set(urgentCall.id, urgentCall);
      manager.activeCalls.set(emergencyCall.id, emergencyCall);

      const result = manager.getCallQueueForPhone(phone1);
      
      expect(result).toHaveLength(3);
      // Should be sorted: emergency (priority 2), urgent (3), normal (4)
      expect(result[0].level).toBe(BaseCall.LEVELS.EMERGENCY);
      expect(result[1].level).toBe(BaseCall.LEVELS.URGENT);
      expect(result[2].level).toBe(BaseCall.LEVELS.NORMAL);
    });

    test('should include REC calls at highest priority', () => {
      const normalP2P = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      const recCall = new GroupCallRequest(phone1, 'group1', BaseCall.TYPES.REC, BaseCall.LEVELS.NORMAL);

      manager.requestedCalls.set(normalP2P.id, normalP2P);
      manager.requestedCalls.set(recCall.id, recCall);

      const result = manager.getCallQueueForPhone(phone1);
      
      expect(result).toHaveLength(2);
      // REC should be first (priority 1) even though both are "normal" level
      expect(result[0].type).toBe(BaseCall.TYPES.REC);
      expect(result[1].type).toBe(BaseCall.TYPES.P2P);
    });

    test('should append last 10 past calls after current calls', () => {
      const currentCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      manager.activeCalls.set(currentCall.id, currentCall);

      // Add 15 past calls
      for (let i = 0; i < 15; i++) {
        const pastCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
        pastCall.status = BaseCall.STATUS.ENDED;
        manager.pastCalls.set(pastCall.id, pastCall);
      }

      const result = manager.getCallQueueForPhone(phone1);
      
      // Should have 1 current + 10 most recent past = 11 total
      expect(result.length).toBe(11);
      expect(result[0].status).toBe(BaseCall.STATUS.OFFERED); // Current call first (activeCalls can have OFFERED status too)
      // Rest should be past calls
      for (let i = 1; i < result.length; i++) {
        expect(result[i].status).toBe(BaseCall.STATUS.ENDED);
      }
    });

    test('should handle fewer than 10 past calls', () => {
      const currentCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      manager.activeCalls.set(currentCall.id, currentCall);

      // Add only 3 past calls
      for (let i = 0; i < 3; i++) {
        const pastCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
        pastCall.status = BaseCall.STATUS.ENDED;
        manager.pastCalls.set(pastCall.id, pastCall);
      }

      const result = manager.getCallQueueForPhone(phone1);
      
      // Should have 1 current + 3 past = 4 total
      expect(result.length).toBe(4);
    });

    test('should only include calls involving the specified phone', () => {
      const phone1Call = new CallRequest(phone1, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      const phone3Call = new CallRequest(phone3, phone2, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      
      manager.requestedCalls.set(phone1Call.id, phone1Call);
      manager.requestedCalls.set(phone3Call.id, phone3Call);

      const result = manager.getCallQueueForPhone(phone1);
      
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe(phone1Call.id);
    });

    test('should handle mixed requested and active calls', () => {
      const requestedCall = new CallRequest(phone1, phone2, BaseCall.LEVELS.URGENT, BaseCall.TYPES.P2P);
      const activeCall = new CallRequest(phone1, phone3, BaseCall.LEVELS.NORMAL, BaseCall.TYPES.P2P);
      activeCall.status = BaseCall.STATUS.ACCEPTED;

      manager.requestedCalls.set(requestedCall.id, requestedCall);
      manager.activeCalls.set(activeCall.id, activeCall);

      const result = manager.getCallQueueForPhone(phone1);
      
      expect(result).toHaveLength(2);
      // Both should be included and sorted by priority
      expect(result[0].level).toBe(BaseCall.LEVELS.URGENT);
      expect(result[1].level).toBe(BaseCall.LEVELS.NORMAL);
    });
  });
});

describe('UnifiedCallManager - Invariants', () => {
  test('priority values should be unique and ordered correctly', () => {
    const priorities = UnifiedCallManager.CALL_PRIORITIES;
    
    // REC should be highest priority (lowest number)
    expect(priorities[BaseCall.TYPES.REC]).toBe(1);
    
    // Emergency should be priority 2
    expect(priorities[`${BaseCall.TYPES.P2P}_${BaseCall.LEVELS.EMERGENCY}`]).toBe(2);
    expect(priorities[`${BaseCall.TYPES.GROUP}_${BaseCall.LEVELS.EMERGENCY}`]).toBe(2);
    
    // Urgent should be priority 3
    expect(priorities[`${BaseCall.TYPES.P2P}_${BaseCall.LEVELS.URGENT}`]).toBe(3);
    expect(priorities[`${BaseCall.TYPES.GROUP}_${BaseCall.LEVELS.URGENT}`]).toBe(3);
    
    // Normal should be priority 4
    expect(priorities[`${BaseCall.TYPES.P2P}_${BaseCall.LEVELS.NORMAL}`]).toBe(4);
    expect(priorities[`${BaseCall.TYPES.GROUP}_${BaseCall.LEVELS.NORMAL}`]).toBe(4);
  });

  test('compareCallPriorities should be transitive', () => {
    const manager = new UnifiedCallManager({}, {}, null);
    
    const recCall = {
      type: BaseCall.TYPES.REC,
      level: BaseCall.LEVELS.NORMAL,
      getAllPhones: () => []
    };
    const emergencyCall = {
      type: BaseCall.TYPES.P2P,
      level: BaseCall.LEVELS.EMERGENCY,
      getAllPhones: () => []
    };
    const normalCall = {
      type: BaseCall.TYPES.P2P,
      level: BaseCall.LEVELS.NORMAL,
      getAllPhones: () => []
    };
    
    // If A < B and B < C, then A < C
    const recVsEmergency = manager.compareCallPriorities(recCall, emergencyCall);
    const emergencyVsNormal = manager.compareCallPriorities(emergencyCall, normalCall);
    const recVsNormal = manager.compareCallPriorities(recCall, normalCall);
    
    expect(recVsEmergency).toBeLessThan(0); // REC < Emergency
    expect(emergencyVsNormal).toBeLessThan(0); // Emergency < Normal
    expect(recVsNormal).toBeLessThan(0); // REC < Normal (transitive)
  });

  test('compareCallPriorities should be anti-symmetric', () => {
    const manager = new UnifiedCallManager({}, {}, null);
    
    const call1 = {
      type: BaseCall.TYPES.P2P,
      level: BaseCall.LEVELS.URGENT,
      getAllPhones: () => []
    };
    const call2 = {
      type: BaseCall.TYPES.P2P,
      level: BaseCall.LEVELS.NORMAL,
      getAllPhones: () => []
    };
    
    const result1 = manager.compareCallPriorities(call1, call2);
    const result2 = manager.compareCallPriorities(call2, call1);
    
    // If compare(A, B) < 0, then compare(B, A) > 0
    expect(Math.sign(result1)).toBe(-Math.sign(result2));
  });
});
