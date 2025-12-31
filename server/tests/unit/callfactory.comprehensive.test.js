import { jest } from '@jest/globals';
import CallFactory from '../../src/CallFactory.js';
import Phone from '../../src/model/phone.js';
import BaseCall from '../../src/model/BaseCall.js';
import CallRequest from '../../src/model/callrequest.js';
import { CALL_TYPES, CALL_LEVELS } from '../../src/model/CallConstants.js';

// Mock chalk
jest.mock('chalk', () => ({
  yellow: jest.fn((msg) => msg),
  red: jest.fn((msg) => msg),
  green: jest.fn((msg) => msg),
  blue: jest.fn((msg) => msg)
}));

describe('CallFactory - Parameter Validation', () => {
  let sender, receiver;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver = new Phone('receiver1', 'Receiver', Phone.TYPES.MOBILE);
  });

  describe('createCall - Type Validation', () => {
    test('should reject invalid call type', () => {
      expect(() => {
        CallFactory.createCall('INVALID_TYPE', { sender, receivers: receiver });
      }).toThrow(/Invalid call type: INVALID_TYPE/);
    });

    test('should reject null call type', () => {
      expect(() => {
        CallFactory.createCall(null, { sender, receivers: receiver });
      }).toThrow(/Invalid call type/);
    });

    test('should reject undefined call type', () => {
      expect(() => {
        CallFactory.createCall(undefined, { sender, receivers: receiver });
      }).toThrow(/Invalid call type/);
    });

    test('should accept all valid call types', () => {
      const validTypes = [CALL_TYPES.P2P, CALL_TYPES.GROUP, CALL_TYPES.REC];
      
      validTypes.forEach(type => {
        const params = type === CALL_TYPES.P2P 
          ? { sender, receivers: receiver }
          : { sender, groupId: 'group-1' };
        
        expect(() => {
          CallFactory.createCall(type, params);
        }).not.toThrow();
      });
    });
  });

  describe('createCall - Parameter Validation', () => {
    test('should reject null params', () => {
      expect(() => {
        CallFactory.createCall(CALL_TYPES.P2P, null);
      }).toThrow('Call parameters must be provided as an object');
    });

    test('should reject non-object params', () => {
      expect(() => {
        CallFactory.createCall(CALL_TYPES.P2P, 'not-an-object');
      }).toThrow('Call parameters must be provided as an object');
    });

    test('should reject missing sender', () => {
      expect(() => {
        CallFactory.createCall(CALL_TYPES.P2P, { receivers: receiver });
      }).toThrow('Call sender must be provided');
    });

    test('should reject null sender', () => {
      expect(() => {
        CallFactory.createCall(CALL_TYPES.P2P, { sender: null, receivers: receiver });
      }).toThrow('Call sender must be provided');
    });
  });

  describe('createCall - Level Validation', () => {
    test('should default to NORMAL level when not specified', () => {
      const call = CallFactory.createCall(CALL_TYPES.P2P, { sender, receivers: receiver });
      expect(call.level).toBe(CALL_LEVELS.NORMAL);
    });

    test('should accept valid levels', () => {
      const levels = [CALL_LEVELS.NORMAL, CALL_LEVELS.URGENT, CALL_LEVELS.EMERGENCY];
      
      levels.forEach(level => {
        const call = CallFactory.createCall(CALL_TYPES.P2P, { sender, receivers: receiver, level });
        expect(call.level).toBe(level);
      });
    });

    test('should reject invalid level', () => {
      expect(() => {
        CallFactory.createCall(CALL_TYPES.P2P, { sender, receivers: receiver, level: 'CRITICAL' });
      }).toThrow(/Invalid call level: CRITICAL/);
    });

    test('should auto-correct REC calls to EMERGENCY level', () => {
      const call = CallFactory.createCall(CALL_TYPES.REC, { sender, groupId: 'group-1', level: CALL_LEVELS.NORMAL });
      expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
    });

    test('should enforce level restrictions for call types', () => {
      // This test assumes isLevelAllowedForType has restrictions
      // If REC only allows EMERGENCY, trying NORMAL should fail after auto-correction is applied
      // The current implementation auto-corrects, so this validates the behavior
      const call = CallFactory.createCall(CALL_TYPES.REC, { sender, groupId: 'g1' });
      expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
    });
  });
});

describe('CallFactory - P2P Call Creation', () => {
  let sender, receiver1, receiver2;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver1 = new Phone('receiver1', 'Receiver 1', Phone.TYPES.MOBILE);
    receiver2 = new Phone('receiver2', 'Receiver 2', Phone.TYPES.MOBILE);
  });

  test('should create P2P call with single receiver', () => {
    const call = CallFactory.createP2PCall(sender, receiver1);
    
    expect(call).toBeDefined();
    expect(call.type).toBe(CALL_TYPES.P2P);
    expect(call.level).toBe(CALL_LEVELS.NORMAL);
    expect(call.sender).toBe(sender);
  });

  test('should create P2P call with receiver array (uses first)', () => {
    const call = CallFactory.createP2PCall(sender, [receiver1, receiver2]);
    
    expect(call).toBeDefined();
    expect(call.type).toBe(CALL_TYPES.P2P);
    expect(call.sender).toBe(sender);
  });

  test('should create P2P call with custom level', () => {
    const call = CallFactory.createP2PCall(sender, receiver1, CALL_LEVELS.EMERGENCY);
    
    expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
  });

  test('should create P2P call with options', () => {
    const options = { custom: 'value' };
    const call = CallFactory.createP2PCall(sender, receiver1, CALL_LEVELS.NORMAL, options);
    
    expect(call).toBeDefined();
  });

  test('should return CallRequest instance for P2P', () => {
    const call = CallFactory.createP2PCall(sender, receiver1);
    expect(call).toBeInstanceOf(CallRequest);
  });

  test('should initialize P2P call with correct status', () => {
    const call = CallFactory.createP2PCall(sender, receiver1);
    expect(call.status).toBe(BaseCall.STATUS.OFFERED);
  });

  test('should create unique IDs for each P2P call', () => {
    const call1 = CallFactory.createP2PCall(sender, receiver1);
    const call2 = CallFactory.createP2PCall(sender, receiver1);
    
    expect(call1.id).not.toBe(call2.id);
  });
});

describe('CallFactory - GROUP Call Creation', () => {
  let sender;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
  });

  test('should create GROUP call with valid parameters', () => {
    const call = CallFactory.createGroupCall(sender, 'group-1');
    
    expect(call).toBeDefined();
    expect(call.type).toBe(CALL_TYPES.GROUP);
    expect(call.sender).toBe(sender);
  });

  test('should reject GROUP call without groupId', () => {
    expect(() => {
      CallFactory.createGroupCall(sender, null);
    }).toThrow('Group ID must be provided as a non-empty string');
  });

  test('should reject GROUP call with non-string groupId', () => {
    expect(() => {
      CallFactory.createGroupCall(sender, 123);
    }).toThrow('Group ID must be provided as a non-empty string');
  });

  test('should reject GROUP call with empty groupId', () => {
    expect(() => {
      CallFactory.createGroupCall(sender, '');
    }).toThrow('Group ID must be provided as a non-empty string');
  });

  test('should create GROUP call with custom level', () => {
    const call = CallFactory.createGroupCall(sender, 'group-1', CALL_LEVELS.URGENT);
    expect(call.level).toBe(CALL_LEVELS.URGENT);
  });

  test('should create GROUP call with options', () => {
    const options = { customOption: 'value' };
    const call = CallFactory.createGroupCall(sender, 'group-1', CALL_LEVELS.NORMAL, options);
    
    expect(call).toBeDefined();
    expect(call.options.customOption).toBe('value');
  });

  test('should set default GROUP options correctly', () => {
    const call = CallFactory.createGroupCall(sender, 'group-1');
    
    expect(call.options.immediateSetup).toBe(false);
    expect(call.options.autoAnswer).toBe(false);
  });
});

describe('CallFactory - REC Call Creation', () => {
  let sender;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
  });

  test('should create REC call with minimal parameters', () => {
    const call = CallFactory.createRECCall(sender);
    
    expect(call).toBeDefined();
    expect(call.type).toBe(CALL_TYPES.REC);
    expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
    expect(call.sender).toBe(sender);
  });

  test('should always set REC calls to EMERGENCY level', () => {
    const call = CallFactory.createRECCall(sender);
    expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
  });

  test('should auto-generate groupId when not provided', () => {
    const call = CallFactory.createRECCall(sender);
    
    expect(call.groupId).toBeDefined();
    expect(call.groupId).toMatch(/^REC-/);
  });

  test('should accept custom groupId', () => {
    const call = CallFactory.createRECCall(sender, 'custom-rec-group');
    expect(call.groupId).toBe('custom-rec-group');
  });

  test('should set REC-specific options', () => {
    const call = CallFactory.createRECCall(sender);
    
    expect(call.options.immediateSetup).toBe(true);
    expect(call.options.autoAnswer).toBe(true);
    expect(call.options.emergencyOverride).toBe(true);
  });

  test('should merge custom options with defaults', () => {
    const options = { customOption: 'value' };
    const call = CallFactory.createRECCall(sender, null, options);
    
    expect(call.options.customOption).toBe('value');
    expect(call.options.immediateSetup).toBe(true);
    expect(call.options.autoAnswer).toBe(true);
  });

  test('should generate unique groupIds for each REC call', () => {
    const call1 = CallFactory.createRECCall(sender);
    const call2 = CallFactory.createRECCall(sender);
    
    expect(call1.groupId).not.toBe(call2.groupId);
  });
});

describe('CallFactory - Batch Creation', () => {
  let sender, receiver;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver = new Phone('receiver1', 'Receiver', Phone.TYPES.MOBILE);
  });

  test('should reject non-array input', () => {
    expect(() => {
      CallFactory.createBatch('not-an-array');
    }).toThrow('Call definitions must be provided as an array');
  });

  test('should create multiple calls successfully', () => {
    const definitions = [
      { type: CALL_TYPES.P2P, sender, receivers: receiver },
      { type: CALL_TYPES.GROUP, sender, groupId: 'group-1' },
      { type: CALL_TYPES.REC, sender }
    ];
    
    const calls = CallFactory.createBatch(definitions);
    
    expect(calls).toHaveLength(3);
    expect(calls[0].type).toBe(CALL_TYPES.P2P);
    expect(calls[1].type).toBe(CALL_TYPES.GROUP);
    expect(calls[2].type).toBe(CALL_TYPES.REC);
  });

  test('should create empty array for empty input', () => {
    const calls = CallFactory.createBatch([]);
    expect(calls).toEqual([]);
  });

  test('should throw error with all failures when batch has invalid calls', () => {
    const definitions = [
      { type: 'INVALID', sender, receivers: receiver },
      { type: CALL_TYPES.P2P }, // Missing sender
      { type: CALL_TYPES.GROUP, sender } // Missing groupId
    ];
    
    expect(() => {
      CallFactory.createBatch(definitions);
    }).toThrow(/Batch call creation failed/);
  });

  test('should include all error messages in batch failure', () => {
    const definitions = [
      { type: 'INVALID', sender },
      { type: CALL_TYPES.P2P } // Missing sender
    ];
    
    try {
      CallFactory.createBatch(definitions);
      fail('Should have thrown');
    } catch (error) {
      expect(error.message).toContain('Call 0:');
      expect(error.message).toContain('Call 1:');
    }
  });
});

describe('CallFactory - Validation', () => {
  let sender, receiver;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver = new Phone('receiver1', 'Receiver', Phone.TYPES.MOBILE);
  });

  describe('validateCallParams', () => {
    test('should return valid=true for valid P2P params', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.P2P, { sender, receivers: receiver });
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('should return valid=true for valid GROUP params', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.GROUP, { sender, groupId: 'group-1' });
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('should return valid=true for valid REC params', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.REC, { sender });
      
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('should return valid=false for invalid type', () => {
      const result = CallFactory.validateCallParams('INVALID', { sender, receivers: receiver });
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('Invalid call type');
    });

    test('should return valid=false for missing sender', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.P2P, { receivers: receiver });
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('sender must be provided');
    });

    test('should return valid=false for missing groupId in GROUP call', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.GROUP, { sender });
      
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test('should return valid=false for invalid level', () => {
      const result = CallFactory.validateCallParams(CALL_TYPES.P2P, { 
        sender, 
        receivers: receiver, 
        level: 'INVALID_LEVEL' 
      });
      
      expect(result.valid).toBe(false);
      expect(result.errors[0]).toContain('Invalid call level');
    });
  });
});

describe('CallFactory - Deserialization', () => {
  let sender, receiver;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver = new Phone('receiver1', 'Receiver', Phone.TYPES.MOBILE);
  });

  describe('createFromEmittable', () => {
    test('should reject null data', () => {
      expect(() => {
        CallFactory.createFromEmittable(null);
      }).toThrow('Emittable data must be provided as an object');
    });

    test('should reject non-object data', () => {
      expect(() => {
        CallFactory.createFromEmittable('not-an-object');
      }).toThrow('Emittable data must be provided as an object');
    });

    test('should reject data without type', () => {
      expect(() => {
        CallFactory.createFromEmittable({ sender, receivers: receiver });
      }).toThrow('Call type must be specified in emittable data');
    });

    test('should recreate P2P call from emittable data', () => {
      const data = {
        type: CALL_TYPES.P2P,
        sender,
        receivers: receiver,
        level: CALL_LEVELS.URGENT
      };
      
      const call = CallFactory.createFromEmittable(data);
      
      expect(call).toBeDefined();
      expect(call.type).toBe(CALL_TYPES.P2P);
      expect(call.level).toBe(CALL_LEVELS.URGENT);
    });

    test('should reject P2P data without sender', () => {
      expect(() => {
        CallFactory.createFromEmittable({
          type: CALL_TYPES.P2P,
          receivers: receiver
        });
      }).toThrow('P2P call data must include sender and receivers');
    });

    test('should reject P2P data without receivers', () => {
      expect(() => {
        CallFactory.createFromEmittable({
          type: CALL_TYPES.P2P,
          sender
        });
      }).toThrow('P2P call data must include sender and receivers');
    });

    test('should recreate GROUP call from emittable data', () => {
      const data = {
        type: CALL_TYPES.GROUP,
        sender,
        groupId: 'group-1',
        level: CALL_LEVELS.NORMAL
      };
      
      const call = CallFactory.createFromEmittable(data);
      
      expect(call).toBeDefined();
      expect(call.type).toBe(CALL_TYPES.GROUP);
    });

    test('should recreate REC call from emittable data', () => {
      const data = {
        type: CALL_TYPES.REC,
        sender,
        groupId: 'rec-group-1'
      };
      
      const call = CallFactory.createFromEmittable(data);
      
      expect(call).toBeDefined();
      expect(call.type).toBe(CALL_TYPES.REC);
      expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
    });

    test('should reject GROUP/REC data without groupId', () => {
      expect(() => {
        CallFactory.createFromEmittable({
          type: CALL_TYPES.GROUP,
          sender
        });
      }).toThrow('group call data must include sender and groupId'); // Note: error message uses lowercase type
    });

    test('should reject unsupported type in emittable', () => {
      expect(() => {
        CallFactory.createFromEmittable({
          type: 'UNSUPPORTED',
          sender
        });
      }).toThrow('Unsupported call type in emittable data: UNSUPPORTED');
    });
  });
});

describe('CallFactory - Edge Cases and Invariants', () => {
  let sender, receiver;

  beforeEach(() => {
    sender = new Phone('sender1', 'Sender', Phone.TYPES.MOBILE);
    receiver = new Phone('receiver1', 'Receiver', Phone.TYPES.MOBILE);
  });

  test('should handle options parameter as undefined', () => {
    expect(() => {
      CallFactory.createP2PCall(sender, receiver, CALL_LEVELS.NORMAL, undefined);
    }).not.toThrow();
  });

  test('should handle options parameter as null', () => {
    expect(() => {
      CallFactory.createP2PCall(sender, receiver, CALL_LEVELS.NORMAL, null);
    }).not.toThrow();
  });

  test('should preserve options in created calls', () => {
    const options = { custom: 'value', another: 123 };
    const call = CallFactory.createGroupCall(sender, 'group-1', CALL_LEVELS.NORMAL, options);
    
    expect(call.options.custom).toBe('value');
    expect(call.options.another).toBe(123);
  });

  test('REC call level invariant: always EMERGENCY', () => {
    // Try to create REC with different levels - should always be EMERGENCY
    const levels = [CALL_LEVELS.NORMAL, CALL_LEVELS.URGENT, CALL_LEVELS.EMERGENCY];
    
    levels.forEach(level => {
      const call = CallFactory.createCall(CALL_TYPES.REC, { sender, level });
      expect(call.level).toBe(CALL_LEVELS.EMERGENCY);
    });
  });

  test('should handle rapid successive call creation', () => {
    const calls = [];
    for (let i = 0; i < 100; i++) {
      calls.push(CallFactory.createP2PCall(sender, receiver));
    }
    
    expect(calls).toHaveLength(100);
    // All should have unique IDs
    const ids = new Set(calls.map(c => c.id));
    expect(ids.size).toBe(100);
  });
});
