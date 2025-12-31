import { jest } from '@jest/globals';
import BaseCall from '../../src/model/BaseCall.js';
import Phone from '../../src/model/phone.js';

// Concrete test implementation of BaseCall for testing
class TestCall extends BaseCall {
  constructor(type, level, initialStatus, phones = []) {
    super(type, level, initialStatus);
    this.phones = phones;
  }

  includesPhone(phone) {
    return this.phones.some(p => p.getId() === phone.getId());
  }

  getAllPhones() {
    return this.phones;
  }

  toEmittable() {
    return {
      ...this._getCommonEmittableProperties(),
      phones: this.phones.map(p => p.id)
    };
  }
}

describe('BaseCall - Construction and Validation', () => {
  test('should prevent direct instantiation of abstract BaseCall', () => {
    expect(() => {
      new BaseCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    }).toThrow('BaseCall is an abstract class and cannot be instantiated directly');
  });

  test('should reject invalid call type', () => {
    expect(() => {
      new TestCall('INVALID_TYPE', BaseCall.LEVELS.NORMAL);
    }).toThrow(/Invalid call type: INVALID_TYPE/);
  });

  test('should reject null call type', () => {
    expect(() => {
      new TestCall(null, BaseCall.LEVELS.NORMAL);
    }).toThrow(/Invalid call type/);
  });

  test('should reject undefined call type', () => {
    expect(() => {
      new TestCall(undefined, BaseCall.LEVELS.NORMAL);
    }).toThrow(/Invalid call type/);
  });

  test('should reject invalid call level', () => {
    expect(() => {
      new TestCall(BaseCall.TYPES.P2P, 'CRITICAL');
    }).toThrow(/Invalid call level: CRITICAL/);
  });

  test('should reject null call level', () => {
    expect(() => {
      new TestCall(BaseCall.TYPES.P2P, null);
    }).toThrow(/Invalid call level/);
  });

  test('should default to NORMAL level when undefined passed', () => {
    // When undefined is passed, the default parameter kicks in
    const call = new TestCall(BaseCall.TYPES.P2P, undefined);
    expect(call.level).toBe(BaseCall.LEVELS.NORMAL);
  });

  test('should accept all valid call types', () => {
    Object.values(BaseCall.TYPES).forEach(type => {
      const call = new TestCall(type, BaseCall.LEVELS.NORMAL);
      expect(call.type).toBe(type);
    });
  });

  test('should accept all valid call levels', () => {
    Object.values(BaseCall.LEVELS).forEach(level => {
      const call = new TestCall(BaseCall.TYPES.P2P, level);
      expect(call.level).toBe(level);
    });
  });

  test('should generate unique IDs for each call', () => {
    const call1 = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const call2 = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    
    expect(call1.id).toBeTruthy();
    expect(call2.id).toBeTruthy();
    expect(call1.id).not.toBe(call2.id);
  });

  test('should set timePlaced to current timestamp', () => {
    const beforeCreate = Date.now();
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const afterCreate = Date.now();
    
    expect(call.timePlaced).toBeGreaterThanOrEqual(beforeCreate);
    expect(call.timePlaced).toBeLessThanOrEqual(afterCreate);
  });

  test('should use default initial status when not provided', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    expect(call.status).toBe(BaseCall.STATUS.OFFERED);
  });

  test('should accept custom initial status', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N1_INITIATED);
    expect(call.status).toBe(BaseCall.STATUS.N1_INITIATED);
  });

  test('should initialize channel to null', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    expect(call.channel).toBeNull();
  });
});

describe('BaseCall - Status Management', () => {
  let call;

  beforeEach(() => {
    call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
  });

  test('should update status to valid value', () => {
    call.updateStatus(BaseCall.STATUS.ACCEPTED);
    expect(call.status).toBe(BaseCall.STATUS.ACCEPTED);
  });

  test('should reject invalid status in updateStatus', () => {
    expect(() => {
      call.updateStatus('INVALID_STATUS');
    }).toThrow(/Invalid call status: INVALID_STATUS/);
  });

  test('should not change status when update fails', () => {
    const originalStatus = call.status;
    expect(() => {
      call.updateStatus('INVALID_STATUS');
    }).toThrow();
    expect(call.status).toBe(originalStatus);
  });

  test('should allow transitions through all simple call states', () => {
    expect(() => {
      call.updateStatus(BaseCall.STATUS.OFFERED);
      call.updateStatus(BaseCall.STATUS.ACCEPTED);
      call.updateStatus(BaseCall.STATUS.ENDED);
    }).not.toThrow();
  });

  test('should allow transitions through VGCS states', () => {
    call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N0_NULL);
    expect(() => {
      call.updateStatus(BaseCall.STATUS.N1_INITIATED);
      call.updateStatus(BaseCall.STATUS.N3_ESTABLISHING);
      call.updateStatus(BaseCall.STATUS.N2_ACTIVE);
      call.updateStatus(BaseCall.STATUS.N4_TERMINATING);
    }).not.toThrow();
  });
});

describe('BaseCall - Channel Management', () => {
  let call;

  beforeEach(() => {
    call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
  });

  test('should set channel ID', () => {
    call.setChannel('channel-123');
    expect(call.getChannel()).toBe('channel-123');
  });

  test('should clear channel by setting to null', () => {
    call.setChannel('channel-123');
    call.setChannel(null);
    expect(call.getChannel()).toBeNull();
  });

  test('should report hasChannel as false initially', () => {
    expect(call.hasChannel()).toBe(false);
  });

  test('should report hasChannel as true after setting', () => {
    call.setChannel('channel-123');
    expect(call.hasChannel()).toBe(true);
  });

  test('should report hasChannel as false after clearing', () => {
    call.setChannel('channel-123');
    call.setChannel(null);
    expect(call.hasChannel()).toBe(false);
  });

  test('should treat undefined channel as not having channel', () => {
    call.channel = undefined;
    expect(call.hasChannel()).toBe(false);
  });
});

describe('BaseCall - State Queries', () => {
  describe('isActive', () => {
    test('should return true for ACCEPTED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ACCEPTED);
      expect(call.isActive()).toBe(true);
    });

    test('should return true for N2_ACTIVE status', () => {
      const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N2_ACTIVE);
      expect(call.isActive()).toBe(true);
    });

    test('should return false for OFFERED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.OFFERED);
      expect(call.isActive()).toBe(false);
    });

    test('should return false for ENDED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ENDED);
      expect(call.isActive()).toBe(false);
    });

    test('should return false for REJECTED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.REJECTED);
      expect(call.isActive()).toBe(false);
    });
  });

  describe('isTerminated', () => {
    test('should return true for ENDED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ENDED);
      expect(call.isTerminated()).toBe(true);
    });

    test('should return true for REJECTED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.REJECTED);
      expect(call.isTerminated()).toBe(true);
    });

    test('should return true for N0_NULL status', () => {
      const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N0_NULL);
      expect(call.isTerminated()).toBe(true);
    });

    test('should return true for N4_TERMINATING status', () => {
      const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N4_TERMINATING);
      expect(call.isTerminated()).toBe(true);
    });

    test('should return false for ACCEPTED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ACCEPTED);
      expect(call.isTerminated()).toBe(false);
    });

    test('should return false for OFFERED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.OFFERED);
      expect(call.isTerminated()).toBe(false);
    });
  });

  describe('isOffered', () => {
    test('should return true for OFFERED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.OFFERED);
      expect(call.isOffered()).toBe(true);
    });

    test('should return true for N1_INITIATED status', () => {
      const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N1_INITIATED);
      expect(call.isOffered()).toBe(true);
    });

    test('should return true for N3_ESTABLISHING status', () => {
      const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.N3_ESTABLISHING);
      expect(call.isOffered()).toBe(true);
    });

    test('should return false for ACCEPTED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ACCEPTED);
      expect(call.isOffered()).toBe(false);
    });

    test('should return false for ENDED status', () => {
      const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, BaseCall.STATUS.ENDED);
      expect(call.isOffered()).toBe(false);
    });
  });

  describe('State Query Exclusivity Invariant', () => {
    test('a call should not be both active and terminated', () => {
      const statuses = Object.values(BaseCall.STATUS);
      
      statuses.forEach(status => {
        const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, status);
        
        if (call.isActive()) {
          expect(call.isTerminated()).toBe(false);
        }
        if (call.isTerminated()) {
          expect(call.isActive()).toBe(false);
        }
      });
    });

    test('a call should not be both offered and active simultaneously', () => {
      const statuses = Object.values(BaseCall.STATUS);
      
      statuses.forEach(status => {
        const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, status);
        
        // A call can transition from offered to active, but never both at once
        if (call.isOffered() && call.isActive()) {
          fail(`Status ${status} is both offered and active`);
        }
      });
    });
  });
});

describe('BaseCall - Phone Queries (Abstract Methods)', () => {
  test('base isSender should return false', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const phone = new Phone('p1', 'Phone 1', Phone.TYPES.MOBILE);
    
    // Base implementation returns false, subclasses override
    expect(BaseCall.prototype.isSender.call(call, phone)).toBe(false);
  });

  test('includesPhone should be implemented by subclass', () => {
    const phone1 = new Phone('p1', 'Phone 1', Phone.TYPES.MOBILE);
    const phone2 = new Phone('p2', 'Phone 2', Phone.TYPES.MOBILE);
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, null, [phone1]);
    
    expect(call.includesPhone(phone1)).toBe(true);
    expect(call.includesPhone(phone2)).toBe(false);
  });

  test('getAllPhones should be implemented by subclass', () => {
    const phone1 = new Phone('p1', 'Phone 1', Phone.TYPES.MOBILE);
    const phone2 = new Phone('p2', 'Phone 2', Phone.TYPES.MOBILE);
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL, null, [phone1, phone2]);
    
    const phones = call.getAllPhones();
    expect(phones).toHaveLength(2);
    expect(phones).toContain(phone1);
    expect(phones).toContain(phone2);
  });
});

describe('BaseCall - Serialization', () => {
  test('toEmittable should include common properties', () => {
    const phone = new Phone('p1', 'Phone 1', Phone.TYPES.MOBILE);
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.URGENT, null, [phone]);
    call.setChannel('channel-123');
    
    const emittable = call.toEmittable();
    
    expect(emittable).toHaveProperty('id', call.id);
    expect(emittable).toHaveProperty('type', BaseCall.TYPES.P2P);
    expect(emittable).toHaveProperty('level', BaseCall.LEVELS.URGENT);
    expect(emittable).toHaveProperty('status', BaseCall.STATUS.OFFERED);
    expect(emittable).toHaveProperty('channel', 'channel-123');
    expect(emittable).toHaveProperty('timePlaced');
  });

  test('_getCommonEmittableProperties should return base properties', () => {
    const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.EMERGENCY);
    const common = call._getCommonEmittableProperties();
    
    expect(common).toEqual({
      id: call.id,
      timePlaced: call.timePlaced,
      level: BaseCall.LEVELS.EMERGENCY,
      status: BaseCall.STATUS.OFFERED,
      type: BaseCall.TYPES.GROUP,
      channel: null
    });
  });

  test('toString should provide debug information', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const str = call.toString();
    
    expect(str).toContain('TestCall');
    expect(str).toContain(call.id);
    expect(str).toContain('p2p');
    expect(str).toContain('normal');
    expect(str).toContain(BaseCall.STATUS.OFFERED);
  });
});

describe('BaseCall - Static Utilities', () => {
  describe('validateConstants', () => {
    test('should return true for all valid constants', () => {
      const result = BaseCall.validateConstants(
        BaseCall.TYPES.P2P,
        BaseCall.LEVELS.NORMAL,
        BaseCall.STATUS.OFFERED
      );
      expect(result).toBe(true);
    });

    test('should return false for invalid type', () => {
      const result = BaseCall.validateConstants(
        'INVALID',
        BaseCall.LEVELS.NORMAL,
        BaseCall.STATUS.OFFERED
      );
      expect(result).toBe(false);
    });

    test('should return false for invalid level', () => {
      const result = BaseCall.validateConstants(
        BaseCall.TYPES.P2P,
        'INVALID',
        BaseCall.STATUS.OFFERED
      );
      expect(result).toBe(false);
    });

    test('should return false for invalid status', () => {
      const result = BaseCall.validateConstants(
        BaseCall.TYPES.P2P,
        BaseCall.LEVELS.NORMAL,
        'INVALID'
      );
      expect(result).toBe(false);
    });

    test('should return false when all are invalid', () => {
      const result = BaseCall.validateConstants('INVALID', 'INVALID', 'INVALID');
      expect(result).toBe(false);
    });
  });

  describe('getValidTypes', () => {
    test('should return all valid call types', () => {
      const types = BaseCall.getValidTypes();
      expect(types).toContain('p2p');
      expect(types).toContain('group');
      expect(types).toContain('REC');
      expect(types).toHaveLength(3);
    });

    test('returned array should match TYPES values', () => {
      const types = BaseCall.getValidTypes();
      expect(types).toEqual(Object.values(BaseCall.TYPES));
    });
  });

  describe('getValidLevels', () => {
    test('should return all valid call levels', () => {
      const levels = BaseCall.getValidLevels();
      expect(levels).toContain('normal');
      expect(levels).toContain('urgent');
      expect(levels).toContain('emergency');
      expect(levels).toHaveLength(3);
    });

    test('returned array should match LEVELS values', () => {
      const levels = BaseCall.getValidLevels();
      expect(levels).toEqual(Object.values(BaseCall.LEVELS));
    });
  });

  describe('getValidStatuses', () => {
    test('should return all valid call statuses', () => {
      const statuses = BaseCall.getValidStatuses();
      
      // Simple states
      expect(statuses).toContain('offered');
      expect(statuses).toContain('accepted');
      expect(statuses).toContain('rejected');
      expect(statuses).toContain('ended');
      
      // VGCS states
      expect(statuses).toContain('N0_NULL');
      expect(statuses).toContain('N1_INITIATED');
      expect(statuses).toContain('N2_ACTIVE');
      expect(statuses).toContain('N3_ESTABLISHING');
      expect(statuses).toContain('N4_TERMINATING');
    });

    test('returned array should match STATUS values', () => {
      const statuses = BaseCall.getValidStatuses();
      expect(statuses).toEqual(Object.values(BaseCall.STATUS));
    });
  });
});

describe('BaseCall - Boundary Cases and Edge Conditions', () => {
  test('should handle very long call durations', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    // Simulate call from long ago
    call.timePlaced = Date.now() - (365 * 24 * 60 * 60 * 1000); // 1 year ago
    
    expect(call.timePlaced).toBeLessThan(Date.now());
    expect(call.id).toBeTruthy();
  });

  test('should handle rapid status changes', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    
    expect(() => {
      for (let i = 0; i < 100; i++) {
        call.updateStatus(BaseCall.STATUS.OFFERED);
        call.updateStatus(BaseCall.STATUS.ACCEPTED);
        call.updateStatus(BaseCall.STATUS.ENDED);
        call.updateStatus(BaseCall.STATUS.OFFERED);
      }
    }).not.toThrow();
  });

  test('should handle empty phone list', () => {
    const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, null, []);
    expect(call.getAllPhones()).toEqual([]);
  });

  test('should handle many phones', () => {
    const phones = Array.from({ length: 100 }, (_, i) => 
      new Phone(`phone-${i}`, `Phone ${i}`, Phone.TYPES.MOBILE)
    );
    const call = new TestCall(BaseCall.TYPES.GROUP, BaseCall.LEVELS.NORMAL, null, phones);
    
    expect(call.getAllPhones()).toHaveLength(100);
    expect(call.includesPhone(phones[0])).toBe(true);
    expect(call.includesPhone(phones[99])).toBe(true);
  });
});

describe('BaseCall - Invariants Across Operations', () => {
  test('ID should never change after creation', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const originalId = call.id;
    
    call.updateStatus(BaseCall.STATUS.ACCEPTED);
    call.setChannel('channel-1');
    call.updateStatus(BaseCall.STATUS.ENDED);
    
    expect(call.id).toBe(originalId);
  });

  test('timePlaced should never change after creation', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const originalTime = call.timePlaced;
    
    call.updateStatus(BaseCall.STATUS.ACCEPTED);
    call.setChannel('channel-1');
    
    expect(call.timePlaced).toBe(originalTime);
  });

  test('type should never change after creation', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.NORMAL);
    const originalType = call.type;
    
    call.updateStatus(BaseCall.STATUS.ACCEPTED);
    call.setChannel('channel-1');
    
    expect(call.type).toBe(originalType);
  });

  test('level should never change after creation', () => {
    const call = new TestCall(BaseCall.TYPES.P2P, BaseCall.LEVELS.URGENT);
    const originalLevel = call.level;
    
    call.updateStatus(BaseCall.STATUS.ACCEPTED);
    call.setChannel('channel-1');
    
    expect(call.level).toBe(originalLevel);
  });
});
