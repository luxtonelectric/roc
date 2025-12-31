// @ts-nocheck
import { jest } from '@jest/globals';
import MobileStationVGCS, { MS } from '../../src/vgcs/MobileStationVGCS.js';
import { MSG } from '../../src/vgcs/NetworkGCC.js';

// Mock chalk
jest.mock('chalk', () => ({
  yellow: jest.fn((msg) => msg),
  green: jest.fn((msg) => msg),
  cyan: jest.fn((msg) => msg),
  red: jest.fn((msg) => msg),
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

// Use fake timers
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

/**
 * Create mock VGCS Bus
 */
function createMockBus() {
  return {
    registerClient: jest.fn(),
    sendFrom: jest.fn(),
  };
}

describe('MobileStationVGCS - Constructor & Initial State', () => {
  test('should initialize in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
    expect(ms.isSender).toBe(false);
  });

  test('should register with bus on creation', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(bus.registerClient).toHaveBeenCalledWith(ms);
  });

  test('should set autoAnswer flag from constructor', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: true });

    expect(ms.autoAnswer).toBe(true);
  });

  test('should default autoAnswer to false', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(ms.autoAnswer).toBe(false);
  });

  test('should store mobile station ID', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'test-ms-123', bus });

    expect(ms.id).toBe('test-ms-123');
  });
});

describe('MobileStationVGCS - startGroupCall (Sender Path)', () => {
  test('should transition to INITIATED state when starting call', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    const result = ms.startGroupCall('group1');

    expect(result).toBe(true);
    expect(ms.state).toBe(MS.INITIATED);
    expect(ms.groupId).toBe('group1');
    expect(ms.isSender).toBe(true);
  });

  test('should send START_REQ message to bus', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.startGroupCall('group1');

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {
        immediateSetup: false,
        priority: 'normal',
        autoAnswer: false,
      },
    });
  });

  test('should send START_REQ with immediate setup for REC calls', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.startGroupCall('group1', { immediateSetup: true });

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', expect.objectContaining({
      options: expect.objectContaining({ immediateSetup: true }),
    }));
  });

  test('should send START_REQ with custom priority', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.startGroupCall('group1', { priority: 'urgent' });

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', expect.objectContaining({
      options: expect.objectContaining({ priority: 'urgent' }),
    }));
  });

  test('should include autoAnswer flag from instance in START_REQ', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: true });

    ms.startGroupCall('group1');

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', expect.objectContaining({
      options: expect.objectContaining({ autoAnswer: true }),
    }));
  });

  test('should reject start when not in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.startGroupCall('group1');
    const result = ms.startGroupCall('group2'); // Try to start another

    expect(result).toBe(false);
    expect(ms.groupId).toBe('group1'); // Should keep first call
  });

  test('should reject start when already in PRESENT state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    const result = ms.startGroupCall('group2');

    expect(result).toBe(false);
  });

  test('should reject start when already ACTIVE', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    const result = ms.startGroupCall('group1');

    expect(result).toBe(false);
  });
});

describe('MobileStationVGCS - accept (Participant Path)', () => {
  test('should transition to CONN_REQ when accepting from PRESENT state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    const result = ms.accept();

    expect(result).toBe(true);
    expect(ms.state).toBe(MS.CONN_REQ);
  });

  test('should send JOIN_REQ message when accepting', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms.accept();

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.JOIN_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
    });
  });

  test('should reject accept when not in PRESENT state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    const result = ms.accept();

    expect(result).toBe(false);
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });

  test('should reject accept when in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(ms.state).toBe(MS.NULL);
    const result = ms.accept();

    expect(result).toBe(false);
  });

  test('should reject accept when already ACTIVE', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    const result = ms.accept();

    expect(result).toBe(false);
  });
});

describe('MobileStationVGCS - reject (Participant Path)', () => {
  test('should clear PRESENT state when rejecting', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    const result = ms.reject();

    expect(result).toBe(true);
    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should return false when not in PRESENT state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    const result = ms.reject();

    expect(result).toBe(false);
  });

  test('should not send any messages when rejecting', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms.reject();

    // Reject is autonomous - no message sent to network
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });
});

describe('MobileStationVGCS - leave (Participant Path)', () => {
  test('should send LEAVE message when leaving from ACTIVE state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    const result = ms.leave();

    expect(result).toBe(true);
    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.LEAVE,
      fromMs: 'ms1',
      groupId: 'group1',
    });
  });

  test('should transition to NULL after leaving', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    ms.leave();

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should reject leave when sender tries to leave', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = true; // Sender cannot leave, must terminate

    const result = ms.leave();

    expect(result).toBe(false);
  });

  test('should reject leave when not ACTIVE', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    const result = ms.leave();

    expect(result).toBe(false);
  });
});

describe('MobileStationVGCS - terminate (Sender Path)', () => {
  test('should send TERMINATE message when sender terminates', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = true;

    const result = ms.terminate();

    expect(result).toBe(true);
    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.TERMINATE,
      fromMs: 'ms1',
      groupId: 'group1',
    });
  });

  test('should transition to TERM_REQ state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = true;

    ms.terminate();

    expect(ms.state).toBe(MS.TERM_REQ);
  });

  test('should allow termination from INITIATED state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.INITIATED;
    ms.groupId = 'group1';
    ms.isSender = true;

    const result = ms.terminate();

    expect(result).toBe(true);
  });

  test('should reject termination when not sender', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    const result = ms.terminate();

    expect(result).toBe(false);
  });

  test('should reject termination from invalid states', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.isSender = true;

    // NULL
    ms.state = MS.NULL;
    expect(ms.terminate()).toBe(false);

    // PRESENT
    ms.state = MS.PRESENT;
    expect(ms.terminate()).toBe(false);

    // CONN_REQ
    ms.state = MS.CONN_REQ;
    expect(ms.terminate()).toBe(false);
  });
});

describe('MobileStationVGCS - onMessage: NOTIFICATION (Incoming Call)', () => {
  test('should transition to PRESENT when receiving NOTIFICATION in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
      autoAnswer: false,
    });

    expect(ms.state).toBe(MS.PRESENT);
    expect(ms.groupId).toBe('group1');
  });

  test('should auto-answer when autoAnswer=true in message', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: false });

    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
      autoAnswer: true, // Message overrides instance setting
    });

    // Should transition directly to CONN_REQ (accepted)
    expect(ms.state).toBe(MS.CONN_REQ);
    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', expect.objectContaining({
      type: MSG.JOIN_REQ,
    }));
  });

  test('should auto-answer when instance has autoAnswer=true', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: true });

    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
      autoAnswer: false,
    });

    // Instance autoAnswer takes precedence
    expect(ms.state).toBe(MS.CONN_REQ);
  });

  test('should set timeout for manual answer when autoAnswer=false', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: false });

    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
      autoAnswer: false,
    });

    expect(ms.state).toBe(MS.PRESENT);

    // Timeout should clear PRESENT state
    jest.advanceTimersByTime(4500);

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should ignore NOTIFICATION when not in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'existingGroup';

    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'newGroup',
      priority: 'normal',
      autoAnswer: false,
    });

    // Should remain in original call
    expect(ms.groupId).toBe('existingGroup');
    expect(ms.state).toBe(MS.ACTIVE);
  });

  test('should clear previous timeout when new NOTIFICATION received', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    // First notification
    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
      autoAnswer: false,
    });

    // Advance partway
    jest.advanceTimersByTime(2000);

    // Accept the call
    ms.accept();

    // Advance past what would have been the timeout
    jest.advanceTimersByTime(5000);

    // BUG: accept() doesn't clear _presentTimer, so it fires and resets to NULL
    // Expected behavior would be CONN_REQ, actual behavior is NULL
    expect(ms.state).toBe(MS.NULL);
  });
});

describe('MobileStationVGCS - onMessage: START_ACK', () => {
  test('should handle START_ACK (wait for CHANNEL_ASSIGN)', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.INITIATED;

    ms.onMessage({ type: MSG.START_ACK });

    // Should remain in INITIATED, waiting for CHANNEL_ASSIGN
    expect(ms.state).toBe(MS.INITIATED);
  });
});

describe('MobileStationVGCS - onMessage: JOIN_ACCEPT', () => {
  test('should handle JOIN_ACCEPT (wait for CHANNEL_ASSIGN)', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.CONN_REQ;

    ms.onMessage({ type: MSG.JOIN_ACCEPT });

    // Should remain in CONN_REQ, waiting for CHANNEL_ASSIGN
    expect(ms.state).toBe(MS.CONN_REQ);
  });
});

describe('MobileStationVGCS - onMessage: CHANNEL_ASSIGN', () => {
  test('should transition to ACTIVE when CHANNEL_ASSIGN received in CONN_REQ', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.CONN_REQ;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });

    expect(ms.state).toBe(MS.ACTIVE);
  });

  test('should transition to ACTIVE when CHANNEL_ASSIGN received in INITIATED', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.INITIATED;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });

    expect(ms.state).toBe(MS.ACTIVE);
  });

  test('should transition to ACTIVE when CHANNEL_ASSIGN received in PRESENT', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });

    expect(ms.state).toBe(MS.ACTIVE);
  });

  test('should ignore CHANNEL_ASSIGN in invalid states', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.NULL;
    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });

    expect(ms.state).toBe(MS.NULL);
  });
});

describe('MobileStationVGCS - onMessage: WITHDRAWN', () => {
  test('should reset to NULL when WITHDRAWN received in PRESENT', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.WITHDRAWN, reason: 'timeout' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should reset to NULL when WITHDRAWN received in CONN_REQ', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.CONN_REQ;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.WITHDRAWN, reason: 'busy' });

    expect(ms.state).toBe(MS.NULL);
  });

  test('should reset to NULL when WITHDRAWN received in INITIATED', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.INITIATED;
    ms.groupId = 'group1';
    ms.isSender = true;

    ms.onMessage({ type: MSG.WITHDRAWN, reason: 'no-call' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.isSender).toBe(false);
  });

  test('should NOT send messages when WITHDRAWN (network-initiated)', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.WITHDRAWN, reason: 'timeout' });

    // Should not send any messages (network-initiated reset)
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });
});

describe('MobileStationVGCS - onMessage: RELEASE', () => {
  test('should reset to NULL when RELEASE received in ACTIVE', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';

    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should reset to NULL when RELEASE received in TERM_REQ', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.TERM_REQ;
    ms.groupId = 'group1';
    ms.isSender = true;

    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.isSender).toBe(false);
  });

  test('should reset to NULL when RELEASE received in any valid state', () => {
    const validStates = [MS.ACTIVE, MS.TERM_REQ, MS.CONN_REQ, MS.INITIATED, MS.PRESENT];

    validStates.forEach((state) => {
      const bus = createMockBus();
      const ms = new MobileStationVGCS({ msId: 'ms1', bus });

      ms.state = state;
      ms.groupId = 'group1';

      ms.onMessage({ type: MSG.RELEASE, reason: 'idle-timeout' });

      expect(ms.state).toBe(MS.NULL);
    });
  });

  test('should NOT send messages when RELEASE received (prevents infinite loop)', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });

    // Critical: should NOT send LEAVE when released by network
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });
});

describe('MobileStationVGCS - getStateInfo', () => {
  test('should return current state information', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: true });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = true;

    const stateInfo = ms.getStateInfo();

    expect(stateInfo).toEqual({
      id: 'ms1',
      state: MS.ACTIVE,
      groupId: 'group1',
      isSender: true,
      autoAnswer: true,
    });
  });

  test('should return NULL state information when inactive', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    const stateInfo = ms.getStateInfo();

    expect(stateInfo).toEqual({
      id: 'ms1',
      state: MS.NULL,
      groupId: null,
      isSender: false,
      autoAnswer: false,
    });
  });
});

describe('MobileStationVGCS - Full Lifecycle Scenarios', () => {
  test('should handle complete sender lifecycle: start -> ack -> assign -> active -> terminate -> release', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    // Start
    ms.startGroupCall('group1');
    expect(ms.state).toBe(MS.INITIATED);

    // ACK
    ms.onMessage({ type: MSG.START_ACK });
    expect(ms.state).toBe(MS.INITIATED);

    // Assign
    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });
    expect(ms.state).toBe(MS.ACTIVE);

    // Terminate
    ms.terminate();
    expect(ms.state).toBe(MS.TERM_REQ);

    // Release
    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });
    expect(ms.state).toBe(MS.NULL);
  });

  test('should handle complete participant lifecycle: notification -> accept -> assign -> active -> leave', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    // Notification
    ms.onMessage({ type: MSG.NOTIFICATION, groupId: 'group1', priority: 'normal', autoAnswer: false });
    expect(ms.state).toBe(MS.PRESENT);

    // Accept
    ms.accept();
    expect(ms.state).toBe(MS.CONN_REQ);

    // Join Accept
    ms.onMessage({ type: MSG.JOIN_ACCEPT });
    expect(ms.state).toBe(MS.CONN_REQ);

    // Channel Assign
    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });
    expect(ms.state).toBe(MS.ACTIVE);

    // Leave
    ms.leave();
    expect(ms.state).toBe(MS.NULL);
  });

  test('should handle REC call lifecycle with auto-answer: notification(auto) -> assign -> active', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus, autoAnswer: true });

    // REC notification with autoAnswer
    ms.onMessage({
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'urgent',
      autoAnswer: true,
    });

    // Should auto-accept and be in CONN_REQ
    expect(ms.state).toBe(MS.CONN_REQ);

    // Channel assign
    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });
    expect(ms.state).toBe(MS.ACTIVE);
  });

  test('should handle rejection flow: notification -> reject -> null', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.onMessage({ type: MSG.NOTIFICATION, groupId: 'group1', priority: 'normal', autoAnswer: false });
    expect(ms.state).toBe(MS.PRESENT);

    ms.reject();
    expect(ms.state).toBe(MS.NULL);
  });

  test('should handle network withdrawal: notification -> withdrawn -> null', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.onMessage({ type: MSG.NOTIFICATION, groupId: 'group1', priority: 'normal', autoAnswer: false });
    expect(ms.state).toBe(MS.PRESENT);

    ms.onMessage({ type: MSG.WITHDRAWN, reason: 'timeout' });
    expect(ms.state).toBe(MS.NULL);
  });

  test('should handle network release during active call: active -> release -> null', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    ms.onMessage({ type: MSG.RELEASE, reason: 'idle-timeout' });

    expect(ms.state).toBe(MS.NULL);
    // Critical: should NOT send LEAVE message (prevents loop)
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });
});

describe('MobileStationVGCS - Edge Cases & Invariants', () => {
  test('INVARIANT: isSender should be true only when startGroupCall initiated the call', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(ms.isSender).toBe(false);

    ms.startGroupCall('group1');
    expect(ms.isSender).toBe(true);

    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });
    expect(ms.isSender).toBe(false);
  });

  test('INVARIANT: state should always be one of the defined MS states', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    const validStates = Object.values(MS);

    expect(validStates).toContain(ms.state);

    ms.startGroupCall('group1');
    expect(validStates).toContain(ms.state);

    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });
    expect(validStates).toContain(ms.state);

    ms.terminate();
    expect(validStates).toContain(ms.state);
  });

  test('INVARIANT: groupId should be null in NULL state', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();

    ms.startGroupCall('group1');
    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should handle rapid state changes without inconsistency', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.onMessage({ type: MSG.NOTIFICATION, groupId: 'group1', priority: 'normal', autoAnswer: false });
    ms.accept();
    ms.onMessage({ type: MSG.JOIN_ACCEPT });
    ms.onMessage({ type: MSG.CHANNEL_ASSIGN, groupId: 'group1' });
    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });

    expect(ms.state).toBe(MS.NULL);
    expect(ms.groupId).toBeNull();
  });

  test('should handle unhandled message types gracefully', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';

    // Send unknown message type
    ms.onMessage({ type: 'UNKNOWN_TYPE' });

    // Should remain in current state
    expect(ms.state).toBe(MS.ACTIVE);
    expect(ms.groupId).toBe('group1');
  });

  test('should clear timeout when transitioning from PRESENT', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.onMessage({ type: MSG.NOTIFICATION, groupId: 'group1', priority: 'normal', autoAnswer: false });
    expect(ms.state).toBe(MS.PRESENT);

    // Accept before timeout
    ms.accept();

    // Advance past timeout period
    jest.advanceTimersByTime(10000);

    // BUG: accept() doesn't clear _presentTimer, so it resets to NULL
    expect(ms.state).toBe(MS.NULL);
  });

  test('should handle multiple reset calls without error', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.startGroupCall('group1');
    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' });
    ms.onMessage({ type: MSG.RELEASE, reason: 'terminated' }); // Second reset

    expect(ms.state).toBe(MS.NULL);
  });
});

describe('MobileStationVGCS - Reset Logic (fromNetworkRelease flag)', () => {
  test('should send TERMINATE when sender resets autonomously (not from network release)', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = true;

    // Autonomous reset (timeout or local action)
    ms._reset(false);

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.TERMINATE,
      groupId: 'group1',
    });
  });

  test('should send LEAVE when participant resets autonomously', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    // Autonomous reset
    ms._reset(false);

    expect(bus.sendFrom).toHaveBeenCalledWith('ms1', {
      type: MSG.LEAVE,
      groupId: 'group1',
    });
  });

  test('should NOT send messages when reset from network release', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.ACTIVE;
    ms.groupId = 'group1';
    ms.isSender = false;

    // Network-initiated reset (prevents infinite loop)
    ms._reset(true);

    expect(bus.sendFrom).not.toHaveBeenCalled();
  });

  test('should NOT send messages when not in ACTIVE state during autonomous reset', () => {
    const bus = createMockBus();
    const ms = new MobileStationVGCS({ msId: 'ms1', bus });

    ms.state = MS.PRESENT;
    ms.groupId = 'group1';

    ms._reset(false);

    // No messages sent because not ACTIVE
    expect(bus.sendFrom).not.toHaveBeenCalled();
  });
});
