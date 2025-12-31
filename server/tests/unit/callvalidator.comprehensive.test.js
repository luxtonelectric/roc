import { jest } from '@jest/globals';
import CallValidator from '../../src/CallValidator.js';
import BaseCall from '../../src/model/BaseCall.js';

// Mock chalk for deterministic test output
jest.mock('chalk', () => ({
  yellow: jest.fn((msg) => msg),
  red: jest.fn((msg) => msg),
  green: jest.fn((msg) => msg),
  blue: jest.fn((msg) => msg)
}));

describe('CallValidator - Input Validation', () => {
  let validator;
  const mockPhoneManager = {};
  const mockBot = {};

  beforeEach(() => {
    validator = new CallValidator(mockPhoneManager, mockBot);
  });

  describe('validateInput - Missing Required Fields', () => {
    test('should reject when senderPhoneId is missing', () => {
      const request = {
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow('Sender phone ID is required');
    });

    test('should reject when senderPhoneId is null', () => {
      const request = {
        senderPhoneId: null,
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow('Sender phone ID is required');
    });

    test('should reject when senderPhoneId is empty string', () => {
      const request = {
        senderPhoneId: '',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow('Sender phone ID is required');
    });

    test('should reject P2P call when receiver is missing', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL
      };
      expect(() => validator.validateInput(request)).toThrow('Receiver is required');
    });

    test('should reject GROUP call when receiver is missing', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL
      };
      expect(() => validator.validateInput(request)).toThrow('Receiver is required');
    });

    test('should allow REC call without receiver (determined by location)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });
  });

  describe('validateInput - Invalid Call Types', () => {
    test('should reject invalid call type', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: 'INVALID_TYPE',
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow(/Invalid call type: INVALID_TYPE/);
    });

    test('should reject null call type', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: null,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow(/Invalid call type/);
    });

    test('should reject undefined call type', () => {
      const request = {
        senderPhoneId: 'sender1',
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow(/Invalid call type/);
    });
  });

  describe('validateInput - Invalid Call Levels', () => {
    test('should reject invalid call level', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: 'CRITICAL',
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow(/Invalid call level: CRITICAL/);
    });

    test('should reject null call level', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: null,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).toThrow(/Invalid call level/);
    });

    test('should accept all valid call levels', () => {
      ['normal', 'urgent', 'emergency'].forEach(level => {
        const request = {
          senderPhoneId: 'sender1',
          callType: BaseCall.TYPES.P2P,
          callLevel: level,
          receiver: 'recv1'
        };
        expect(() => validator.validateInput(request)).not.toThrow();
      });
    });
  });

  describe('validateInput - Receiver Format Validation', () => {
    test('should accept P2P call with string receiver', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'receiver-id'
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should accept P2P call with Phone object receiver', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: { id: 'receiver-id', name: 'Test Phone' }
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should reject P2P call with invalid object receiver (no id)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: { name: 'Test Phone' }
      };
      expect(() => validator.validateInput(request)).toThrow(/P2P calls require receiver to be a phone ID string or Phone object/);
    });

    test('should accept GROUP call with string receiver (CallGroup ID)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'group-id'
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should accept GROUP call with CallGroup object', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: { members: ['phone1', 'phone2'], name: 'Test Group' }
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should reject GROUP call with invalid object (no members)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: { name: 'Test Group' }
      };
      expect(() => validator.validateInput(request)).toThrow(/GROUP calls require receiver to be a CallGroup ID string or CallGroup object/);
    });
  });

  describe('validateInput - Boundary Cases', () => {
    test('should handle empty options object', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1',
        options: {}
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should handle missing options', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });

    test('should handle extra fields without error', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1',
        extraField: 'should be ignored',
        anotherField: 123
      };
      expect(() => validator.validateInput(request)).not.toThrow();
    });
  });
});

describe('CallValidator - Phone Validation', () => {
  describe('validatePhones - Sender Validation', () => {
    test('should reject when sender phone not found', async () => {
      const phoneManager = {
        getPhone: jest.fn(() => null)
      };
      const validator = new CallValidator(phoneManager, {});
      
      const request = {
        senderPhoneId: 'nonexistent',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Sender phone not found: nonexistent');
    });

    test('should reject when sender phone not assigned to Discord user', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => null,
        isShared: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const validator = new CallValidator(phoneManager, {});

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Sender phone not assigned to Discord authenticated user: sender1');
    });

    test('should reject when sender not in voice channel', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'discord-user-1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => 'discord-user-2',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const bot = {
        getUserVoiceChannel: jest.fn(async (discordId) => {
          if (discordId === 'discord-user-1') return null; // Sender not in voice
          return { channelId: 'vc123' };
        })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      // The implementation throws wrapped error when voice channel check fails
      await expect(validator.validatePhones(request)).rejects.toThrow('Cannot verify Sender voice connection: sender1');
    });
  });

  describe('validatePhones - P2P Receiver Validation', () => {
    test('should reject when receiver phone not found', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : null
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'nonexistent'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Receiver phone not found: nonexistent');
    });

    test('should reject when receiver phone not connected to Discord (not shared)', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => null,
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Receiver phone not connected to Discord: recv1');
    });

    test('should reject when receiver not in voice channel (not shared)', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => 'user2',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const bot = {
        getUserVoiceChannel: jest.fn(async (discordId) => {
          if (discordId === 'user1') return { channelId: 'vc' };
          if (discordId === 'user2') return null; // Receiver not in voice
          return null;
        })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      // The implementation throws wrapped error when voice channel check fails
      await expect(validator.validatePhones(request)).rejects.toThrow('Cannot verify Receiver voice connection: recv1');
    });

    test('should reject self-calling (same phone ID)', async () => {
      const senderPhone = {
        getId: () => 'phone1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'phone1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'phone1'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Cannot call yourself');
    });

    test('should reject calling between phones controlled by same user', async () => {
      const phone1 = {
        getId: () => 'phone1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const phone2 = {
        getId: () => 'phone2',
        getDiscordId: () => 'user1', // Same user!
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'phone1' ? phone1 : phone2
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'phone1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'phone2'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Cannot call between phones you control');
    });

    test('should accept valid P2P call between different users in voice', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => 'user2',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });
  });

  describe('validatePhones - REC Call Validation', () => {
    test('should reject when sender has no location validation method', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
        // Missing hasValidLocation method
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Sender phone must have valid location');
    });

    test('should reject when sender location is invalid', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false,
        hasValidLocation: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Sender phone must have valid location');
    });

    test('should reject when sender location missing simId', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false,
        hasValidLocation: () => true,
        getLocation: () => ({ panelId: 'panel1' }) // Missing simId
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Sender phone location is invalid for REC call');
    });

    test('should reject when PhoneManager missing location methods', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false,
        hasValidLocation: () => true,
        getLocation: () => ({ simId: 'sim1', panelId: 'panel1' })
      };
      const phoneManager = {
        getPhone: () => senderPhone
        // Missing getPhonesInSameLocation, getNeighboringPanelPhones, getControlPhoneForSim
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('PhoneManager missing required location-based methods for REC calls');
    });

    test('should accept valid REC call with proper location', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false,
        hasValidLocation: () => true,
        getLocation: () => ({ simId: 'sim1', panelId: 'panel1' })
      };
      const phoneManager = {
        getPhone: () => senderPhone,
        getPhonesInSameLocation: () => [],
        getNeighboringPanelPhones: () => [],
        getControlPhoneForSim: () => null
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };

      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });
  });

  describe('validatePhones - GROUP Call Validation', () => {
    test('should reject when CallGroup not found by ID', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone,
        getCallGroup: () => null
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'group-id'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('CallGroup not found: group-id');
    });

    test('should reject when CallGroup has no available members', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const callGroup = {
        name: 'Test Group',
        hasAvailableMembers: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone,
        getCallGroup: () => callGroup
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'group-id'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('CallGroup has no available members: Test Group');
    });

    test('should accept valid GROUP call with CallGroup object', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const callGroup = {
        name: 'Test Group',
        hasAvailableMembers: () => true,
        members: ['phone1', 'phone2']
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: callGroup
      };

      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });

    test('should accept valid GROUP call with CallGroup ID lookup', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const callGroup = {
        name: 'Test Group',
        hasAvailableMembers: () => true
      };
      const phoneManager = {
        getPhone: () => senderPhone,
        getCallGroup: () => callGroup
      };
      const bot = {
        getUserVoiceChannel: async () => ({ channelId: 'vc' })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'group-id'
      };

      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });
  });

  describe('validatePhones - Voice Connection Error Handling', () => {
    test('should handle bot.getUserVoiceChannel throwing error', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: () => senderPhone
      };
      const bot = {
        getUserVoiceChannel: jest.fn(async () => {
          throw new Error('Network timeout');
        })
      };
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      await expect(validator.validatePhones(request)).rejects.toThrow('Cannot verify Sender voice connection: sender1');
    });

    test('should skip voice check when bot is null', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => 'user2',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const validator = new CallValidator(phoneManager, null);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      // Should succeed because voice check is skipped
      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });

    test('should skip voice check when bot.getUserVoiceChannel undefined', async () => {
      const senderPhone = {
        getId: () => 'sender1',
        getDiscordId: () => 'user1',
        isShared: () => false
      };
      const receiverPhone = {
        getId: () => 'recv1',
        getDiscordId: () => 'user2',
        isShared: () => false
      };
      const phoneManager = {
        getPhone: (id) => id === 'sender1' ? senderPhone : receiverPhone
      };
      const bot = {}; // No getUserVoiceChannel method
      const validator = new CallValidator(phoneManager, bot);

      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };

      // Should succeed because voice check is skipped
      await expect(validator.validatePhones(request)).resolves.toBeUndefined();
    });
  });
});

describe('CallValidator - Permissions and Resources', () => {
  let validator;
  const mockPhoneManager = {};
  const mockBot = {};

  beforeEach(() => {
    validator = new CallValidator(mockPhoneManager, mockBot);
  });

  describe('validatePermissions', () => {
    test('should not throw for any call type (placeholder implementation)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.REC,
        callLevel: BaseCall.LEVELS.EMERGENCY
      };
      expect(() => validator.validatePermissions(request)).not.toThrow();
    });

    test('should handle P2P calls', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validatePermissions(request)).not.toThrow();
    });

    test('should handle GROUP calls', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.GROUP,
        callLevel: BaseCall.LEVELS.URGENT,
        receiver: 'group1'
      };
      expect(() => validator.validatePermissions(request)).not.toThrow();
    });
  });

  describe('validateResources', () => {
    test('should not throw for any request (placeholder implementation)', () => {
      const request = {
        senderPhoneId: 'sender1',
        callType: BaseCall.TYPES.P2P,
        callLevel: BaseCall.LEVELS.NORMAL,
        receiver: 'recv1'
      };
      expect(() => validator.validateResources(request)).not.toThrow();
    });

    test('should handle all call types', () => {
      [BaseCall.TYPES.P2P, BaseCall.TYPES.GROUP, BaseCall.TYPES.REC].forEach(type => {
        const request = {
          senderPhoneId: 'sender1',
          callType: type,
          callLevel: BaseCall.LEVELS.NORMAL,
          receiver: type === BaseCall.TYPES.REC ? undefined : 'recv1'
        };
        expect(() => validator.validateResources(request)).not.toThrow();
      });
    });
  });
});
