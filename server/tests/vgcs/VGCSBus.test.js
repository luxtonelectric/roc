// @ts-nocheck
import { jest } from '@jest/globals';
import VGCSBus from '../../src/vgcs/VGCSBus.js';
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
 * Create mock mobile station client
 */
function createMockClient(id) {
  return {
    id,
    onMessage: jest.fn(),
    getStateInfo: jest.fn(() => ({ id, state: 'ACTIVE' })),
  };
}

describe('VGCSBus - Constructor & Initialization', () => {
  test('should initialize with empty state', () => {
    const bus = new VGCSBus();

    expect(bus.clients.size).toBe(0);
    expect(bus.controllers.size).toBe(0);
    expect(bus.networks.size).toBe(0);
    expect(bus.groupSubscriptions.size).toBe(0);
    expect(bus.online.size).toBe(0);
    expect(bus.subscribers.size).toBe(0);
  });

  test('should initialize all required Maps and Sets', () => {
    const bus = new VGCSBus();

    expect(bus.clients).toBeInstanceOf(Map);
    expect(bus.controllers).toBeInstanceOf(Set);
    expect(bus.networks).toBeInstanceOf(Map);
    expect(bus.groupSubscriptions).toBeInstanceOf(Map);
    expect(bus.online).toBeInstanceOf(Set);
    expect(bus.subscribers).toBeInstanceOf(Map);
  });
});

describe('VGCSBus - Client Registration', () => {
  test('should register client and add to online set', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);

    expect(bus.clients.has('ms1')).toBe(true);
    expect(bus.clients.get('ms1')).toBe(client);
    expect(bus.online.has('ms1')).toBe(true);
  });

  test('should allow multiple clients to register', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');
    const client3 = createMockClient('ms3');

    bus.registerClient(client1);
    bus.registerClient(client2);
    bus.registerClient(client3);

    expect(bus.clients.size).toBe(3);
    expect(bus.online.size).toBe(3);
  });

  test('should allow re-registration of same client (update reference)', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms1'); // Same ID

    bus.registerClient(client1);
    bus.registerClient(client2);

    expect(bus.clients.size).toBe(1);
    expect(bus.clients.get('ms1')).toBe(client2); // Latest registration
  });
});

describe('VGCSBus - Client Unregistration', () => {
  test('should unregister client and remove from online set', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);
    bus.unregisterClient('ms1');

    expect(bus.clients.has('ms1')).toBe(false);
    expect(bus.online.has('ms1')).toBe(false);
  });

  test('should remove client from all group subscriptions on unregister', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);
    bus._ensureGroup('group1').add('ms1');
    bus._ensureGroup('group2').add('ms1');

    bus.unregisterClient('ms1');

    expect(bus.groupSubscriptions.get('group1')?.has('ms1')).toBeFalsy();
    expect(bus.groupSubscriptions.get('group2')?.has('ms1')).toBeFalsy();
  });

  test('should clean up empty groups when last subscriber unregisters', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);
    bus._ensureGroup('group1').add('ms1');

    bus.unregisterClient('ms1');

    expect(bus.groupSubscriptions.has('group1')).toBe(false);
  });

  test('should handle unregistering non-existent client gracefully', () => {
    const bus = new VGCSBus();

    bus.unregisterClient('nonexistent');

    expect(bus.clients.size).toBe(0);
  });
});

describe('VGCSBus - Controller Management', () => {
  test('should add controller ID', () => {
    const bus = new VGCSBus();

    bus.addController('controller1');

    expect(bus.controllers.has('controller1')).toBe(true);
    expect(bus.isController('controller1')).toBe(true);
  });

  test('should remove controller ID', () => {
    const bus = new VGCSBus();

    bus.addController('controller1');
    bus.removeController('controller1');

    expect(bus.controllers.has('controller1')).toBe(false);
    expect(bus.isController('controller1')).toBe(false);
  });

  test('should support multiple controllers', () => {
    const bus = new VGCSBus();

    bus.addController('c1');
    bus.addController('c2');
    bus.addController('c3');

    expect(bus.controllers.size).toBe(3);
  });

  test('should handle adding duplicate controller', () => {
    const bus = new VGCSBus();

    bus.addController('c1');
    bus.addController('c1');

    expect(bus.controllers.size).toBe(1);
  });
});

describe('VGCSBus - Online Status Management', () => {
  test('should set online status to true', () => {
    const bus = new VGCSBus();

    bus.setOnlineStatus('ms1', true);

    expect(bus.isOnline('ms1')).toBe(true);
  });

  test('should set online status to false', () => {
    const bus = new VGCSBus();

    bus.setOnlineStatus('ms1', true);
    bus.setOnlineStatus('ms1', false);

    expect(bus.isOnline('ms1')).toBe(false);
  });

  test('should return false for non-existent client', () => {
    const bus = new VGCSBus();

    expect(bus.isOnline('nonexistent')).toBe(false);
  });
});

describe('VGCSBus - Subscribe/Publish System', () => {
  test('should allow subscription to topic', () => {
    const bus = new VGCSBus();
    const callback = jest.fn();

    bus.subscribe('SOCKET_BRIDGE', callback);

    expect(bus.subscribers.has('SOCKET_BRIDGE')).toBe(true);
    expect(bus.subscribers.get('SOCKET_BRIDGE').has(callback)).toBe(true);
  });

  test('should publish message to all subscribers on topic', () => {
    const bus = new VGCSBus();
    const callback1 = jest.fn();
    const callback2 = jest.fn();

    bus.subscribe('SOCKET_BRIDGE', callback1);
    bus.subscribe('SOCKET_BRIDGE', callback2);

    const message = {
      type: 'GROUP_CALL_INITIATED',
      groupId: 'group1',
      phoneId: 'ms1',
      data: { test: 'data' },
      recipients: ['discord1'],
    };

    bus.publish('SOCKET_BRIDGE', message);

    expect(callback1).toHaveBeenCalledWith(message);
    expect(callback2).toHaveBeenCalledWith(message);
  });

  test('should not publish to subscribers of different topic', () => {
    const bus = new VGCSBus();
    const callback1 = jest.fn();
    const callback2 = jest.fn();

    bus.subscribe('TOPIC_A', callback1);
    bus.subscribe('TOPIC_B', callback2);

    bus.publish('TOPIC_A', { type: 'TEST', data: {} });

    expect(callback1).toHaveBeenCalled();
    expect(callback2).not.toHaveBeenCalled();
  });

  test('should handle publish when no subscribers exist', () => {
    const bus = new VGCSBus();

    bus.publish('NONEXISTENT_TOPIC', { type: 'TEST', data: {} });

    // Should not throw
    expect(bus.subscribers.size).toBe(0);
  });

  test('should handle errors in subscriber callbacks gracefully', () => {
    const bus = new VGCSBus();
    const errorCallback = jest.fn(() => {
      throw new Error('Subscriber error');
    });
    const goodCallback = jest.fn();

    bus.subscribe('TEST', errorCallback);
    bus.subscribe('TEST', goodCallback);

    bus.publish('TEST', { type: 'TEST', data: {} });

    // Both callbacks should be invoked despite error
    expect(errorCallback).toHaveBeenCalled();
    expect(goodCallback).toHaveBeenCalled();
  });

  test('should unsubscribe callback from topic', () => {
    const bus = new VGCSBus();
    const callback = jest.fn();

    bus.subscribe('TEST', callback);
    bus.unsubscribe('TEST', callback);

    bus.publish('TEST', { type: 'TEST', data: {} });

    expect(callback).not.toHaveBeenCalled();
  });

  test('should remove topic when last subscriber unsubscribes', () => {
    const bus = new VGCSBus();
    const callback = jest.fn();

    bus.subscribe('TEST', callback);
    bus.unsubscribe('TEST', callback);

    expect(bus.subscribers.has('TEST')).toBe(false);
  });

  test('should handle unsubscribing non-existent callback', () => {
    const bus = new VGCSBus();
    const callback = jest.fn();

    bus.unsubscribe('TEST', callback);

    // Should not throw
    expect(bus.subscribers.has('TEST')).toBe(false);
  });
});

describe('VGCSBus - Message Routing: sendFrom (MS → Network)', () => {
  test('should route START_REQ to network and create network instance', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    expect(bus.networks.has('group1')).toBe(true);
    expect(bus.groupSubscriptions.has('group1')).toBe(true);
  });

  test('should route JOIN_REQ to existing network', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');
    bus.registerClient(client);

    // Create network first
    bus.sendFrom('ms_sender', {
      type: MSG.START_REQ,
      fromMs: 'ms_sender',
      groupId: 'group1',
      options: {},
    });

    // Join request
    bus.sendFrom('ms1', {
      type: MSG.JOIN_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
    });

    expect(bus.groupSubscriptions.get('group1').has('ms1')).toBe(true);
  });

  test('should route LEAVE to network', () => {
    const bus = new VGCSBus();
    const sender = createMockClient('ms_sender');
    const participant = createMockClient('ms1');
    bus.registerClient(sender);
    bus.registerClient(participant);

    bus.sendFrom('ms_sender', {
      type: MSG.START_REQ,
      fromMs: 'ms_sender',
      groupId: 'group1',
      options: {},
    });

    bus.sendFrom('ms1', {
      type: MSG.LEAVE,
      fromMs: 'ms1',
      groupId: 'group1',
    });

    // Network should still exist because sender is still online
    expect(bus.networks.has('group1')).toBe(true);
  });

  test('should route TERMINATE to network and clean up', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    bus.sendFrom('ms1', {
      type: MSG.TERMINATE,
      fromMs: 'ms1',
      groupId: 'group1',
    });

    // Network instance should be removed after termination
    expect(bus.networks.has('group1')).toBe(false);
  });

  test('should handle message without groupId gracefully', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      // Missing groupId
    });

    // Should not crash
    expect(bus.networks.size).toBe(0);
  });

  test('should handle unknown message type gracefully', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: 'UNKNOWN_MESSAGE',
      fromMs: 'ms1',
      groupId: 'group1',
    });

    // Network is created by _getNetworkForGroup even for unknown messages
    // (this is a potential bug in the implementation but reflects current behavior)
    expect(bus.networks.size).toBe(1);
  });
});

describe('VGCSBus - Message Routing: sendTo (Network → MS)', () => {
  test('should route message to specific client', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);

    bus.sendTo('ms1', {
      type: MSG.CHANNEL_ASSIGN,
      groupId: 'group1',
    });

    expect(client.onMessage).toHaveBeenCalledWith({
      type: MSG.CHANNEL_ASSIGN,
      groupId: 'group1',
    });
  });

  test('should handle sendTo for non-existent client', () => {
    const bus = new VGCSBus();

    bus.sendTo('nonexistent', {
      type: MSG.RELEASE,
      groupId: 'group1',
    });

    // Should not crash
    expect(bus.clients.size).toBe(0);
  });

  test('should route different message types correctly', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');
    bus.registerClient(client);

    const messageTypes = [
      MSG.NOTIFICATION,
      MSG.START_ACK,
      MSG.JOIN_ACCEPT,
      MSG.CHANNEL_ASSIGN,
      MSG.RELEASE,
      MSG.WITHDRAWN,
    ];

    messageTypes.forEach((type) => {
      client.onMessage.mockClear();
      bus.sendTo('ms1', { type, groupId: 'group1' });
      expect(client.onMessage).toHaveBeenCalledWith(
        expect.objectContaining({ type })
      );
    });
  });
});

describe('VGCSBus - Message Routing: broadcast (Network → All Subscribers)', () => {
  test('should broadcast message to all group subscribers', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');
    const client3 = createMockClient('ms3');

    bus.registerClient(client1);
    bus.registerClient(client2);
    bus.registerClient(client3);

    bus._ensureGroup('group1').add('ms1');
    bus._ensureGroup('group1').add('ms2');

    bus.broadcast('group1', {
      type: MSG.RELEASE,
      groupId: 'group1',
      reason: 'terminated',
    });

    expect(client1.onMessage).toHaveBeenCalled();
    expect(client2.onMessage).toHaveBeenCalled();
    expect(client3.onMessage).not.toHaveBeenCalled(); // Not subscribed
  });

  test('should broadcast NOTIFICATION to all clients in area', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');

    bus.registerClient(client1);
    bus.registerClient(client2);

    bus.broadcast('group1', {
      type: MSG.NOTIFICATION,
      groupId: 'group1',
      priority: 'normal',
    });

    // NOTIFICATION broadcasts to all clients
    expect(client1.onMessage).toHaveBeenCalled();
    expect(client2.onMessage).toHaveBeenCalled();

    // Both should be subscribed to group after notification
    expect(bus.groupSubscriptions.get('group1').has('ms1')).toBe(true);
    expect(bus.groupSubscriptions.get('group1').has('ms2')).toBe(true);
  });

  test('should handle broadcast when no subscribers exist', () => {
    const bus = new VGCSBus();

    bus.broadcast('group1', {
      type: MSG.RELEASE,
      groupId: 'group1',
    });

    // Should not crash
    expect(bus.groupSubscriptions.has('group1')).toBeFalsy();
  });
});

describe('VGCSBus - Group Management', () => {
  test('should create group when ensured', () => {
    const bus = new VGCSBus();

    const group = bus._ensureGroup('group1');

    expect(group).toBeInstanceOf(Set);
    expect(bus.groupSubscriptions.has('group1')).toBe(true);
  });

  test('should return existing group when ensured', () => {
    const bus = new VGCSBus();

    const group1 = bus._ensureGroup('group1');
    const group2 = bus._ensureGroup('group1');

    expect(group1).toBe(group2);
  });

  test('should support multiple groups', () => {
    const bus = new VGCSBus();

    bus._ensureGroup('group1');
    bus._ensureGroup('group2');
    bus._ensureGroup('group3');

    expect(bus.groupSubscriptions.size).toBe(3);
  });
});

describe('VGCSBus - Network Instance Management', () => {
  test('should create network instance for group on demand', () => {
    const bus = new VGCSBus();

    const network = bus._getNetworkForGroup('group1');

    expect(network).toBeDefined();
    expect(bus.networks.has('group1')).toBe(true);
  });

  test('should return same network instance for same group', () => {
    const bus = new VGCSBus();

    const network1 = bus._getNetworkForGroup('group1');
    const network2 = bus._getNetworkForGroup('group1');

    expect(network1).toBe(network2);
  });

  test('should remove network instance and group subscriptions', () => {
    const bus = new VGCSBus();

    bus._getNetworkForGroup('group1');
    bus._ensureGroup('group1').add('ms1');

    bus._removeNetworkForGroup('group1');

    expect(bus.networks.has('group1')).toBe(false);
    expect(bus.groupSubscriptions.has('group1')).toBe(false);
  });

  test('should handle removing non-existent network gracefully', () => {
    const bus = new VGCSBus();

    bus._removeNetworkForGroup('nonexistent');

    expect(bus.networks.size).toBe(0);
  });
});

describe('VGCSBus - Force Terminate (Admin Function)', () => {
  test('should force terminate group call', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');

    bus.registerClient(client1);
    bus.registerClient(client2);

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    bus._ensureGroup('group1').add('ms1');
    bus._ensureGroup('group1').add('ms2');

    bus.forceTerminate('group1', 'admin-override');

    expect(bus.networks.has('group1')).toBe(false);
    expect(bus.groupSubscriptions.has('group1')).toBe(false);
  });

  test('should handle force terminate of non-existent group', () => {
    const bus = new VGCSBus();

    bus.forceTerminate('nonexistent', 'test');

    // Should not crash
    expect(bus.networks.size).toBe(0);
  });
});

describe('VGCSBus - State Introspection', () => {
  test('should return network state for specific group', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    const state = bus.getNetworkState('group1');

    expect(state).toHaveProperty('state');
    expect(state).toHaveProperty('groupId');
  });

  test('should return aggregate network state when no groupId provided', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    bus.sendFrom('ms2', {
      type: MSG.START_REQ,
      fromMs: 'ms2',
      groupId: 'group2',
      options: {},
    });

    const state = bus.getNetworkState();

    expect(state.activeNetworks).toBe(2);
    expect(state.networks).toHaveProperty('group1');
    expect(state.networks).toHaveProperty('group2');
  });

  test('should return all client states', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');

    bus.registerClient(client1);
    bus.registerClient(client2);

    const states = bus.getAllClientStates();

    expect(states.length).toBe(2);
    expect(client1.getStateInfo).toHaveBeenCalled();
    expect(client2.getStateInfo).toHaveBeenCalled();
  });

  test('should return group subscriptions', () => {
    const bus = new VGCSBus();

    bus._ensureGroup('group1').add('ms1');
    bus._ensureGroup('group1').add('ms2');
    bus._ensureGroup('group2').add('ms3');

    const subscriptions = bus.getGroupSubscriptions();

    expect(subscriptions).toEqual({
      group1: ['ms1', 'ms2'],
      group2: ['ms3'],
    });
  });

  test('should return statistics', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');

    bus.registerClient(client1);
    bus.registerClient(client2);
    bus.addController('c1');

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    bus._ensureGroup('group1').add('ms2');

    const stats = bus.getStatistics();

    expect(stats.totalClients).toBe(2);
    expect(stats.onlineClients).toBe(2);
    expect(stats.controllers).toBe(1);
    expect(stats.activeGroups).toBe(1);
    expect(stats.activeNetworks).toBe(1);
    expect(stats.networks).toHaveLength(1);
  });
});

describe('VGCSBus - _getAllOnlineDiscordIds Helper', () => {
  test('should return all online phone IDs', () => {
    const bus = new VGCSBus();
    const client1 = createMockClient('ms1');
    const client2 = createMockClient('ms2');
    const client3 = createMockClient('ms3');

    bus.registerClient(client1);
    bus.registerClient(client2);
    bus.registerClient(client3);

    bus.setOnlineStatus('ms2', false); // ms2 offline

    const ids = bus._getAllOnlineDiscordIds();

    expect(ids).toContain('ms1');
    expect(ids).not.toContain('ms2');
    expect(ids).toContain('ms3');
  });

  test('should return empty array when no clients online', () => {
    const bus = new VGCSBus();

    const ids = bus._getAllOnlineDiscordIds();

    expect(ids).toEqual([]);
  });
});

describe('VGCSBus - Complex Scenarios', () => {
  test('should handle complete group call lifecycle', () => {
    const bus = new VGCSBus();
    const sender = createMockClient('sender');
    const p1 = createMockClient('p1');
    const p2 = createMockClient('p2');

    bus.registerClient(sender);
    bus.registerClient(p1);
    bus.registerClient(p2);

    // Start call
    bus.sendFrom('sender', {
      type: MSG.START_REQ,
      fromMs: 'sender',
      groupId: 'group1',
      options: {},
    });

    expect(bus.networks.has('group1')).toBe(true);

    // Participants join
    bus.sendFrom('p1', {
      type: MSG.JOIN_REQ,
      fromMs: 'p1',
      groupId: 'group1',
    });

    bus.sendFrom('p2', {
      type: MSG.JOIN_REQ,
      fromMs: 'p2',
      groupId: 'group1',
    });

    expect(bus.groupSubscriptions.get('group1').size).toBeGreaterThan(0);

    // Terminate
    bus.sendFrom('sender', {
      type: MSG.TERMINATE,
      fromMs: 'sender',
      groupId: 'group1',
    });

    expect(bus.networks.has('group1')).toBe(false);
  });

  test('should handle multiple concurrent group calls', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    bus.sendFrom('ms2', {
      type: MSG.START_REQ,
      fromMs: 'ms2',
      groupId: 'group2',
      options: {},
    });

    bus.sendFrom('ms3', {
      type: MSG.START_REQ,
      fromMs: 'ms3',
      groupId: 'group3',
      options: {},
    });

    expect(bus.networks.size).toBe(3);
    expect(bus.groupSubscriptions.size).toBe(3);
  });

  test('should isolate group subscriptions correctly', () => {
    const bus = new VGCSBus();
    const c1 = createMockClient('ms1');
    const c2 = createMockClient('ms2');
    const c3 = createMockClient('ms3');

    bus.registerClient(c1);
    bus.registerClient(c2);
    bus.registerClient(c3);

    bus._ensureGroup('group1').add('ms1');
    bus._ensureGroup('group1').add('ms2');
    bus._ensureGroup('group2').add('ms2');
    bus._ensureGroup('group2').add('ms3');

    // Broadcast to group1
    bus.broadcast('group1', {
      type: MSG.RELEASE,
      groupId: 'group1',
      reason: 'test',
    });

    expect(c1.onMessage).toHaveBeenCalled();
    expect(c2.onMessage).toHaveBeenCalled();
    expect(c3.onMessage).not.toHaveBeenCalled();

    c1.onMessage.mockClear();
    c2.onMessage.mockClear();

    // Broadcast to group2
    bus.broadcast('group2', {
      type: MSG.RELEASE,
      groupId: 'group2',
      reason: 'test',
    });

    expect(c1.onMessage).not.toHaveBeenCalled();
    expect(c2.onMessage).toHaveBeenCalled();
    expect(c3.onMessage).toHaveBeenCalled();
  });
});

describe('VGCSBus - Invariants', () => {
  test('INVARIANT: client should only be registered once', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);
    bus.registerClient(client);

    expect(bus.clients.size).toBe(1);
  });

  test('INVARIANT: unregistered clients should not receive messages', () => {
    const bus = new VGCSBus();
    const client = createMockClient('ms1');

    bus.registerClient(client);
    bus.unregisterClient('ms1');

    bus.sendTo('ms1', { type: MSG.RELEASE, groupId: 'group1' });

    expect(client.onMessage).not.toHaveBeenCalled();
  });

  test('INVARIANT: network instance should exist for active group', () => {
    const bus = new VGCSBus();

    bus.sendFrom('ms1', {
      type: MSG.START_REQ,
      fromMs: 'ms1',
      groupId: 'group1',
      options: {},
    });

    expect(bus.networks.has('group1')).toBe(true);
  });

  test('INVARIANT: group should not exist after network removed', () => {
    const bus = new VGCSBus();

    bus._getNetworkForGroup('group1');
    bus._removeNetworkForGroup('group1');

    expect(bus.networks.has('group1')).toBe(false);
    expect(bus.groupSubscriptions.has('group1')).toBe(false);
  });
});
