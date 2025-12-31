import { jest } from '@jest/globals';
import EventEmitter from 'events';
import { Events } from 'discord.js';
import DiscordBot from '../src/bot.js';

// Silence console
console.info = jest.fn();
console.warn = jest.fn();
console.error = jest.fn();

describe('DiscordBot event handlers', () => {
  let mockClient;
  let bot;

  beforeEach(() => {
    mockClient = new EventEmitter();
    // Provide properties used by handlers
    mockClient.user = { tag: 'test-bot#1234' };

    bot = new DiscordBot('token', '!', 'guildId', mockClient);
  });

  test('onMessage replies to ping command', () => {
    bot.attachEventHandlers();

    const reply = jest.fn();
    const message = { content: '!ping', reply };

    mockClient.emit(Events.MessageCreate, message);

    expect(reply).toHaveBeenCalledWith('Pong!');

    bot.detachEventHandlers();
  });

  test('ready handler calls updateVoiceChannels', async () => {
    bot.attachEventHandlers();

    bot.updateVoiceChannels = jest.fn().mockResolvedValue();

    mockClient.emit(Events.ClientReady);

    // Allow async handler to run
    await new Promise(resolve => setImmediate(resolve));

    expect(bot.updateVoiceChannels).toHaveBeenCalled();

    bot.detachEventHandlers();
  });

  test('detachEventHandlers removes listeners', () => {
    const spyReady = jest.fn();
    bot.onClientReady = spyReady;

    bot.attachEventHandlers();
    bot.detachEventHandlers();

    mockClient.emit(Events.ClientReady);

    expect(spyReady).not.toHaveBeenCalled();
  });
});

describe('DiscordBot - Private Call Channel Management', () => {
  let mockClient;
  let bot;

  beforeEach(() => {
    mockClient = new EventEmitter();
    mockClient.user = { tag: 'test-bot#1234' };
    bot = new DiscordBot('token', '!', 'guildId', mockClient);
  });

  describe('getAvailableCallChannel - business logic', () => {
    test('should return channel ID and set reserved flag with timestamp', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: false, inUse: false },
        { id: 'pcc-2', reserved: false, inUse: false }
      ];

      const channelId = bot.getAvailableCallChannel();

      expect(channelId).toBe('pcc-1');
      expect(bot.privateCallChannels[0].reserved).toBe(true);
      expect(bot.privateCallChannels[0].reservedAt).toBeDefined();
      expect(typeof bot.privateCallChannels[0].reservedAt).toBe('number');
    });

    test('should return null when no channels available', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false },
        { id: 'pcc-2', reserved: false, inUse: true }
      ];

      const channelId = bot.getAvailableCallChannel();

      expect(channelId).toBeNull();
    });

    test('EDGE: should handle empty channel list', () => {
      bot.privateCallChannels = [];

      const channelId = bot.getAvailableCallChannel();

      expect(channelId).toBeNull();
    });

    test('BOUNDARY: should select first available when multiple exist', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false },
        { id: 'pcc-2', reserved: false, inUse: false },
        { id: 'pcc-3', reserved: false, inUse: false }
      ];

      const channelId = bot.getAvailableCallChannel();

      expect(channelId).toBe('pcc-2');
      expect(bot.privateCallChannels[1].reserved).toBe(true);
      expect(bot.privateCallChannels[2].reserved).toBe(false); // pcc-3 remains unreserved
    });
  });

  describe('releasePrivateCallChannelReservation - business logic', () => {
    test('should clear reserved flag and remove reservedAt timestamp', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false, reservedAt: Date.now() }
      ];

      bot.releasePrivateCallChannelReservation('pcc-1');

      expect(bot.privateCallChannels[0].reserved).toBe(false);
      expect(bot.privateCallChannels[0].reservedAt).toBeUndefined();
      expect(bot.privateCallChannels[0].inUse).toBe(false);
    });

    test('EDGE: should handle release of non-reserved channel gracefully', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: false, inUse: false }
      ];

      expect(() => bot.releasePrivateCallChannelReservation('pcc-1')).not.toThrow();
      // Should be a no-op
      expect(bot.privateCallChannels[0].reserved).toBe(false);
    });

    test('EDGE: should handle invalid channel ID gracefully', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false, reservedAt: Date.now() }
      ];

      expect(() => bot.releasePrivateCallChannelReservation('non-existent')).not.toThrow();
      // pcc-1 should remain unchanged
      expect(bot.privateCallChannels[0].reserved).toBe(true);
    });
  });

  describe('releaseStaleReservedChannels - business logic', () => {
    test('should release channels older than TTL', () => {
      const oldTimestamp = Date.now() - 65000; // 65 seconds ago
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false, reservedAt: oldTimestamp },
        { id: 'pcc-2', reserved: true, inUse: false, reservedAt: Date.now() }
      ];

      const released = bot.releaseStaleReservedChannels(60000); // 60s TTL

      expect(released).toEqual(['pcc-1']);
      expect(bot.privateCallChannels[0].reserved).toBe(false);
      expect(bot.privateCallChannels[0].reservedAt).toBeUndefined();
      expect(bot.privateCallChannels[1].reserved).toBe(true); // Recent, not released
    });

    test('INVARIANT: should not release channels that are inUse', () => {
      const oldTimestamp = Date.now() - 65000;
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: true, reservedAt: oldTimestamp }
      ];

      const released = bot.releaseStaleReservedChannels(60000);

      expect(released).toEqual([]);
      expect(bot.privateCallChannels[0].reserved).toBe(true); // Still reserved
    });

    test('INVARIANT: should not release channels missing reservedAt timestamp', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false } // No reservedAt
      ];

      const released = bot.releaseStaleReservedChannels(60000);

      expect(released).toEqual([]);
      expect(bot.privateCallChannels[0].reserved).toBe(true);
    });

    test('BOUNDARY: should release multiple stale channels', () => {
      const oldTimestamp = Date.now() - 65000;
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false, reservedAt: oldTimestamp },
        { id: 'pcc-2', reserved: true, inUse: false, reservedAt: oldTimestamp },
        { id: 'pcc-3', reserved: true, inUse: false, reservedAt: Date.now() }
      ];

      const released = bot.releaseStaleReservedChannels(60000);

      expect(released).toEqual(['pcc-1', 'pcc-2']);
      expect(bot.privateCallChannels[0].reserved).toBe(false);
      expect(bot.privateCallChannels[1].reserved).toBe(false);
      expect(bot.privateCallChannels[2].reserved).toBe(true);
    });

    test('EDGE: should handle empty channel list', () => {
      bot.privateCallChannels = [];

      const released = bot.releaseStaleReservedChannels(60000);

      expect(released).toEqual([]);
    });

    test('should respect custom TTL parameter', () => {
      const timestamp = Date.now() - 5000; // 5 seconds ago
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false, reservedAt: timestamp }
      ];

      // With 3s TTL, should be released
      const released = bot.releaseStaleReservedChannels(3000);

      expect(released).toEqual(['pcc-1']);
      expect(bot.privateCallChannels[0].reserved).toBe(false);
    });
  });

  describe('_hasAvailableChannel - internal helper', () => {
    test('should return true when available channel exists', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false },
        { id: 'pcc-2', reserved: false, inUse: false }
      ];

      expect(bot._hasAvailableChannel()).toBe(true);
    });

    test('should return false when no available channels', () => {
      bot.privateCallChannels = [
        { id: 'pcc-1', reserved: true, inUse: false },
        { id: 'pcc-2', reserved: false, inUse: true }
      ];

      expect(bot._hasAvailableChannel()).toBe(false);
    });

    test('EDGE: should return false for empty list', () => {
      bot.privateCallChannels = [];

      expect(bot._hasAvailableChannel()).toBe(false);
    });
  });
});
