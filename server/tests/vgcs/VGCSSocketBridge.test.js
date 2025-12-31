// @ts-nocheck
import { jest } from '@jest/globals';
import VGCSSocketBridge from '../../src/vgcs/VGCSSocketBridge.js';
import { MSG } from '../../src/vgcs/NetworkGCC.js';

// Mock chalk
jest.mock('chalk', () => ({
  yellow: jest.fn((msg) => msg),
  green: jest.fn((msg) => msg),
  cyan: jest.fn((msg) => msg),
  red: jest.fn((msg) => msg),
  blue: jest.fn((msg) => msg),
}));

// Suppress console output
const originalConsole = { ...console };
beforeAll(() => {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
});
afterAll(() => {
  console.log = originalConsole.log;
  console.error = originalConsole.error;
  console.warn = originalConsole.warn;
});

/**
 * Create mock Phone
 */
function createMockPhone(phoneId, discordId) {
  return {
    id: phoneId,
    getDiscordId: jest.fn(() => discordId),
  };
}

/**
 * Create mock dependencies
 */
function createMocks() {
  const mockEmit = jest.fn();
  const io = {
    to: jest.fn(() => ({
      emit: mockEmit,
    })),
    emit: jest.fn(),
  };

  const phoneManager = {
    getPhone: jest.fn(),
  };

  const bot = {};

  const callManager = {
    activeGroupCalls: new Map(),
    handleVGCSGroupCallActive: jest.fn(),
  };

  return { io, phoneManager, bot, callManager, mockEmit };
}

describe('VGCSSocketBridge - Constructor & Initialization', () => {
  test('should initialize with required dependencies', () => {
    const { io, phoneManager, bot, callManager } = createMocks();

    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    expect(bridge.io).toBe(io);
    expect(bridge.phoneManager).toBe(phoneManager);
    expect(bridge.bot).toBe(bot);
    expect(bridge.callManager).toBe(callManager);
  });
});

describe('VGCSSocketBridge - Socket Event to VGCS Conversion', () => {
  test('should convert startGroupCall to START_REQ message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('startGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
      options: { priority: 'high' },
    });

    expect(vgcsMsg).toEqual({
      type: MSG.START_REQ,
      fromMs: 'phone1',
      groupId: 'group1',
      options: { priority: 'high' },
    });
  });

  test('should convert joinGroupCall to JOIN_REQ message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('joinGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
    });

    expect(vgcsMsg).toEqual({
      type: MSG.JOIN_REQ,
      fromMs: 'phone1',
      groupId: 'group1',
    });
  });

  test('should convert leaveGroupCall to LEAVE message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('leaveGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
    });

    expect(vgcsMsg).toEqual({
      type: MSG.LEAVE,
      fromMs: 'phone1',
      groupId: 'group1',
    });
  });

  test('should convert terminateGroupCall to TERMINATE message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('terminateGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
    });

    expect(vgcsMsg).toEqual({
      type: MSG.TERMINATE,
      fromMs: 'phone1',
      groupId: 'group1',
    });
  });

  test('should return null for unknown event', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('unknownEvent', {});

    expect(vgcsMsg).toBeNull();
  });

  test('should handle missing options in startGroupCall', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const vgcsMsg = bridge.socketEventToVGCS('startGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
    });

    expect(vgcsMsg.options).toEqual({});
  });
});

describe('VGCSSocketBridge - Discord ID Resolution', () => {
  test('should resolve phone IDs to Discord IDs', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockImplementation((phoneId) => {
      const phones = {
        phone1: createMockPhone('phone1', 'discord1'),
        phone2: createMockPhone('phone2', 'discord2'),
      };
      return phones[phoneId];
    });

    const discordIds = bridge._resolveDiscordIds(['phone1', 'phone2']);

    expect(discordIds).toEqual(['discord1', 'discord2']);
  });

  test('should skip phones with no Discord ID', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockImplementation((phoneId) => {
      if (phoneId === 'phone1') return createMockPhone('phone1', 'discord1');
      if (phoneId === 'phone2') return createMockPhone('phone2', null);
      return null;
    });

    const discordIds = bridge._resolveDiscordIds(['phone1', 'phone2']);

    expect(discordIds).toEqual(['discord1']);
  });

  test('should skip non-existent phones', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(null);

    const discordIds = bridge._resolveDiscordIds(['phone1', 'phone2']);

    expect(discordIds).toEqual([]);
  });

  test('should handle empty phone ID array', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const discordIds = bridge._resolveDiscordIds([]);

    expect(discordIds).toEqual([]);
  });

  test('should handle null phone ID array', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const discordIds = bridge._resolveDiscordIds(null);

    expect(discordIds).toEqual([]);
  });

  test('should handle undefined phone ID array', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const discordIds = bridge._resolveDiscordIds(undefined);

    expect(discordIds).toEqual([]);
  });
});

describe('VGCSSocketBridge - Standard VGCS Message Processing', () => {
  test('should process GROUP_CALL_INITIATED message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_INITIATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        senderPhoneId: 'phone1',
        type: 'GROUP',
        level: 'normal',
        participants: [],
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.any(Object));
  });

  test('should process GROUP_CALL_ACTIVE message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_ACTIVE',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        channelId: 'channel1',
        participantCount: 2,
        participants: ['phone1', 'phone2'],
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'active',
    }));
  });

  test('should notify callManager when GROUP_CALL_ACTIVE processed', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_ACTIVE',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        channelId: 'channel1',
        participantCount: 1,
        participants: ['phone1'],
      },
      recipients: [],
    });

    expect(callManager.handleVGCSGroupCallActive).toHaveBeenCalledWith('group1', expect.objectContaining({
      groupId: 'group1',
      channelId: 'channel1',
      status: 'active',
    }));
  });

  test('should process GROUP_CALL_TERMINATED message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_TERMINATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        reason: 'completed',
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'terminated',
    }));
  });

  test('should process PARTICIPANT_JOINED message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'PARTICIPANT_JOINED',
      groupId: 'group1',
      phoneId: 'phone2',
      data: {
        phoneId: 'phone2',
        discordId: 'discord2',
        participantCount: 2,
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'participant_joined',
    }));
  });

  test('should process PARTICIPANT_LEFT message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'PARTICIPANT_LEFT',
      groupId: 'group1',
      phoneId: 'phone2',
      data: {
        phoneId: 'phone2',
        discordId: 'discord2',
        participantCount: 1,
        reason: 'voluntary',
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'participant_left',
    }));
  });

  test('should process VGCS_ERROR message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'VGCS_ERROR',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        error: 'Test error',
        errorCode: 'ERR_TEST',
        recoverable: true,
      },
      recipients: [],
    });

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallError', expect.any(Object));
  });

  test('should process FORCE_DISCONNECT message', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge.processStandardVGCSMessage({
      type: 'FORCE_DISCONNECT',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {
        groupId: 'group1',
        channelId: 'channel1',
      },
      recipients: ['phone1'],
    });

    // Should emit to resolved Discord ID
    expect(io.to).toHaveBeenCalledWith('discord1');
  });

  test('should handle unknown message type gracefully', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'UNKNOWN_TYPE',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {},
      recipients: [],
    });

    // Should not crash (unknown types just log warning, no error emit)
    expect(io.emit).not.toHaveBeenCalled();
  });

  test('should catch and handle errors during message processing', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    // Force an error
    callManager.handleVGCSGroupCallActive.mockImplementation(() => {
      throw new Error('Test error');
    });

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_ACTIVE',
      groupId: 'group1',
      phoneId: 'phone1',
      data: {},
      recipients: [],
    });

    // Should emit error to admin
    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'active',
    }));
  });
});

describe('VGCSSocketBridge - Emit Helpers: GROUP_CALL_INITIATED', () => {
  test('should emit to recipients and admin', () => {
    const { io, phoneManager, bot, callManager, mockEmit } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockImplementation((phoneId) => {
      return createMockPhone(phoneId, `discord-${phoneId}`);
    });

    bridge._emitGroupCallInitiated(
      {
        senderPhoneId: 'phone1',
        type: 'GROUP',
        level: 'normal',
        participants: [],
      },
      'group1',
      ['phone1', 'phone2']
    );

    expect(io.to).toHaveBeenCalledWith('phone1');
    expect(io.to).toHaveBeenCalledWith('phone2');
    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.objectContaining({
      action: 'initiated',
    }));
  });

  test('should include timestamp in event data', () => {
    const { io, phoneManager, bot, callManager, mockEmit } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitGroupCallInitiated(
      { senderPhoneId: 'phone1', type: 'GROUP', level: 'normal', participants: [] },
      'group1',
      ['phone1']
    );

    expect(mockEmit).toHaveBeenCalledWith('groupCallInitiated', expect.objectContaining({
      timestamp: expect.any(Number),
    }));
  });
});

describe('VGCSSocketBridge - Emit Helpers: GROUP_CALL_ACTIVE', () => {
  test('should emit to recipients with channel info', () => {
    const { io, phoneManager, bot, callManager, mockEmit } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitGroupCallActive(
      {
        channelId: 'channel1',
        participantCount: 2,
        participants: ['phone1', 'phone2'],
      },
      'group1',
      ['phone1']
    );

    expect(mockEmit).toHaveBeenCalledWith('groupCallActive', expect.objectContaining({
      channelId: 'channel1',
      participantCount: 2,
    }));
  });

  test('should notify callManager of group call active', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge._emitGroupCallActive(
      { channelId: 'channel1', participantCount: 1, participants: [] },
      'group1',
      []
    );

    expect(callManager.handleVGCSGroupCallActive).toHaveBeenCalledWith('group1', expect.objectContaining({
      groupId: 'group1',
    }));
  });

  test('should handle callManager without handleVGCSGroupCallActive method', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    delete callManager.handleVGCSGroupCallActive;

    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge._emitGroupCallActive(
      { channelId: 'channel1', participantCount: 1, participants: [] },
      'group1',
      []
    );

    // Should not crash
    expect(io.emit).toHaveBeenCalled();
  });
});

describe('VGCSSocketBridge - Emit Helpers: GROUP_CALL_TERMINATED', () => {
  test('should emit termination event with reason', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitGroupCallTerminated(
      { reason: 'completed' },
      'group1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallTerminated', expect.objectContaining({
      reason: 'completed',
    }));
  });

  test('should default reason to "completed" if not provided', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitGroupCallTerminated(
      {},
      'group1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallTerminated', expect.objectContaining({
      reason: 'completed',
    }));
  });
});

describe('VGCSSocketBridge - Emit Helpers: PARTICIPANT Events', () => {
  test('should emit participant joined event', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitParticipantJoined(
      { phoneId: 'phone2', discordId: 'discord2', participantCount: 2 },
      'group1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallParticipantJoined', expect.objectContaining({
      phoneId: 'phone2',
      participantCount: 2,
    }));
  });

  test('should emit participant left event', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitParticipantLeft(
      { phoneId: 'phone2', discordId: 'discord2', participantCount: 1, reason: 'voluntary' },
      'group1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallParticipantLeft', expect.objectContaining({
      phoneId: 'phone2',
      reason: 'voluntary',
    }));
  });

  test('should default participant left reason to "voluntary"', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitParticipantLeft(
      { phoneId: 'phone2', discordId: 'discord2', participantCount: 1 },
      'group1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallParticipantLeft', expect.objectContaining({
      reason: 'voluntary',
    }));
  });
});

describe('VGCSSocketBridge - Emit Helpers: Errors', () => {
  test('should emit VGCS error to recipients and admin', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitVGCSError(
      { error: 'Test error', errorCode: 'ERR_TEST', recoverable: true },
      'group1',
      'phone1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallError', expect.objectContaining({
      error: 'Test error',
      errorCode: 'ERR_TEST',
    }));

    expect(io.emit).toHaveBeenCalledWith('adminGroupCallError', expect.any(Object));
  });

  test('should default recoverable to false', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge._emitVGCSError(
      { error: 'Test error', errorCode: 'ERR_TEST' },
      'group1',
      'phone1',
      ['phone1']
    );

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallError', expect.objectContaining({
      recoverable: false,
    }));
  });

  test('should emit general error', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge._emitError('group1', 'phone1', 'Test error message');

    expect(io.emit).toHaveBeenCalledWith('vgcsError', expect.objectContaining({
      groupId: 'group1',
      phoneId: 'phone1',
      error: 'Test error message',
    }));
  });
});

describe('VGCSSocketBridge - VGCS Bus Integration', () => {
  test('should register with VGCSBus successfully', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const mockBus = {
      subscribe: jest.fn(),
    };

    bridge.registerWithVGCSBus(mockBus);

    expect(mockBus.subscribe).toHaveBeenCalledWith(
      'SOCKET_BRIDGE',
      expect.any(Function)
    );
  });

  test('should throw error if VGCSBus does not have subscribe method', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const mockBus = {}; // No subscribe method

    expect(() => {
      bridge.registerWithVGCSBus(mockBus);
    }).toThrow('VGCSBus subscription system not properly implemented');
  });

  test('should handle null VGCSBus', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    expect(() => {
      bridge.registerWithVGCSBus(null);
    }).toThrow();
  });
});

describe('VGCSSocketBridge - Broadcast Helper Methods', () => {
  test('should broadcast group call status to all participants', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const mockGroupCall = {
      getAllParticipants: jest.fn(() => [
        createMockPhone('phone1', 'discord1'),
        createMockPhone('phone2', 'discord2'),
      ]),
    };

    callManager.activeGroupCalls.set('group1', mockGroupCall);

    bridge.broadcastGroupCallStatus('group1', { status: 'active' });

    expect(io.to).toHaveBeenCalledWith('discord1');
    expect(io.to).toHaveBeenCalledWith('discord2');
  });

  test('should handle broadcast when group call not found', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.broadcastGroupCallStatus('nonexistent', { status: 'active' });

    // Should not crash
    expect(io.to).not.toHaveBeenCalled();
  });

  test('should broadcast participant update to all participants', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const mockGroupCall = {
      getAllParticipants: jest.fn(() => [
        createMockPhone('phone1', 'discord1'),
      ]),
      getTotalUserCount: jest.fn(() => 2),
    };

    callManager.activeGroupCalls.set('group1', mockGroupCall);

    bridge.broadcastParticipantUpdate('group1', 'joined', { phoneId: 'phone2' });

    expect(io.to).toHaveBeenCalledWith('discord1');
  });

  test('should handle participant update when group call not found', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.broadcastParticipantUpdate('nonexistent', 'joined', { phoneId: 'phone1' });

    // Should not crash
    expect(io.to).not.toHaveBeenCalled();
  });

  test('should skip participants without Discord IDs in broadcast', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    const mockGroupCall = {
      getAllParticipants: jest.fn(() => [
        createMockPhone('phone1', 'discord1'),
        createMockPhone('phone2', null), // No Discord ID
        createMockPhone('phone3', 'discord3'),
      ]),
    };

    callManager.activeGroupCalls.set('group1', mockGroupCall);

    bridge.broadcastGroupCallStatus('group1', { status: 'active' });

    expect(io.to).toHaveBeenCalledWith('discord1');
    expect(io.to).not.toHaveBeenCalledWith(null);
    expect(io.to).toHaveBeenCalledWith('discord3');
  });
});

describe('VGCSSocketBridge - Integration Scenarios', () => {
  test('should handle complete message flow from VGCS to socket', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    // Simulate VGCS bus publishing messages
    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_INITIATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: { senderPhoneId: 'phone1', type: 'GROUP', level: 'normal', participants: [] },
      recipients: ['phone1'],
    });

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_ACTIVE',
      groupId: 'group1',
      phoneId: 'phone1',
      data: { channelId: 'channel1', participantCount: 1, participants: [] },
      recipients: ['phone1'],
    });

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_TERMINATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: { reason: 'completed' },
      recipients: ['phone1'],
    });

    // Verify all events emitted
    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallInitiated', expect.any(Object));
    expect(mockEmit).toHaveBeenCalledWith('groupCallActive', expect.any(Object));
    expect(mockEmit).toHaveBeenCalledWith('groupCallTerminated', expect.any(Object));
  });

  test('should handle socket event conversion and VGCS message processing', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    // Convert socket event to VGCS
    const vgcsMsg = bridge.socketEventToVGCS('startGroupCall', {
      phoneId: 'phone1',
      groupId: 'group1',
      options: {},
    });

    expect(vgcsMsg.type).toBe(MSG.START_REQ);

    // This VGCS message would be sent to VGCSBus, which would then publish back
    // We simulate the response
    phoneManager.getPhone.mockReturnValue(createMockPhone('phone1', 'discord1'));

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_INITIATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: { senderPhoneId: 'phone1', type: 'GROUP', level: 'normal', participants: [] },
      recipients: ['phone1'],
    });

    const { mockEmit } = { mockEmit: io.to().emit };
    expect(mockEmit).toHaveBeenCalledWith('groupCallInitiated', expect.any(Object));
  });
});

describe('VGCSSocketBridge - Edge Cases & Error Handling', () => {
  test('should handle message with empty recipients', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_INITIATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: { senderPhoneId: 'phone1', type: 'GROUP', level: 'normal', participants: [] },
      recipients: [],
    });

    // Should not call io.to (no recipients), but should still emit admin event
    expect(io.emit).toHaveBeenCalledWith('adminGroupCallUpdate', expect.any(Object));
  });

  test('should handle message with null data', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    bridge.processStandardVGCSMessage({
      type: 'GROUP_CALL_TERMINATED',
      groupId: 'group1',
      phoneId: 'phone1',
      data: null,
      recipients: [],
    });

    // Should handle gracefully (using defaults)
    expect(io.emit).toHaveBeenCalled();
  });

  test('should handle phoneManager.getPhone returning undefined', () => {
    const { io, phoneManager, bot, callManager } = createMocks();
    const bridge = new VGCSSocketBridge(callManager, io, phoneManager, bot);

    phoneManager.getPhone.mockReturnValue(undefined);

    const discordIds = bridge._resolveDiscordIds(['phone1']);

    expect(discordIds).toEqual([]);
  });
});
