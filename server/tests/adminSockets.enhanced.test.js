// @ts-nocheck
/**
 * Enhanced adminSockets Tests
 * Focus: Authorization, error handling, edge cases
 * 
 * Business Contracts:
 * 1. All admin operations require superUser authorization
 * 2. Authorization must be checked BEFORE any operation executes
 * 3. Errors must be caught and returned with success: false
 * 4. Callbacks must always be invoked (even on error)
 * 5. Non-authorized users must not trigger side effects
 * 6. Admin UI updates must occur after successful operations
 */

import { jest } from '@jest/globals';
import { adminSockets } from '../src/adminSockets.js';

// Mock chalk
jest.mock('chalk', () => ({
  red: jest.fn((msg) => msg),
  redBright: jest.fn((msg) => msg),
  blue: jest.fn((msg) => msg)
}));

// Suppress console during tests
beforeAll(() => {
  console.log = jest.fn();
  console.info = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
});

describe('adminSockets - Authorization & Error Handling', () => {
  let socket;
  let gameManager;
  let phoneManager;
  let config;
  let handlers;

  beforeEach(() => {
    handlers = new Map();
    socket = {
      id: 'socket-123',
      discordId: 'user-123',
      on: jest.fn((event, handler) => handlers.set(event, handler)),
      trigger: (event, msg, callback) => {
        const handler = handlers.get(event);
        if (handler) return handler(msg, callback);
        throw new Error(`No handler for ${event}`);
      }
    };

    gameManager = {
      registerUser: jest.fn().mockResolvedValue(void 0),
      getAvailableVoiceChannels: jest.fn().mockResolvedValue([]),
      getAvailableSimulations: jest.fn().mockResolvedValue([]),
      addHost: jest.fn().mockResolvedValue(void 0),
      updateHost: jest.fn().mockResolvedValue(void 0),
      deleteHost: jest.fn().mockResolvedValue(void 0),
      enableHost: jest.fn().mockResolvedValue(void 0),
      disableHost: jest.fn().mockResolvedValue(void 0),
      enableInterfaceGateway: jest.fn().mockResolvedValue(void 0),
      disableInterfaceGateway: jest.fn().mockResolvedValue(void 0),
      enableConnections: jest.fn(),
      disableConnections: jest.fn(),
      releasePanel: jest.fn(),
      kickUserFromCall: jest.fn(),
      sendGameUpdateToPlayers: jest.fn(),
      updateAdminUI: jest.fn(),
      findUserBySocketId: jest.fn()
    };

    phoneManager = {
      generatePhoneForPerson: jest.fn(),
      getPhone: jest.fn(),
      assignPhone: jest.fn(),
      unassignPhone: jest.fn(),
      getAdminPhoneList: jest.fn().mockReturnValue([]),
      subscribePhone: jest.fn(),
      unsubscribePhone: jest.fn()
    };

    config = {
      superUsers: ['admin-user']
    };
  });

  describe('INVARIANT: Authorization must be checked BEFORE operations', () => {
    describe('adminLogin endpoint', () => {
      test('should allow login for superUser', async () => {
        socket.discordId = 'admin-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('adminLogin', { discordId: 'admin-user' }, callback);

        expect(gameManager.registerUser).toHaveBeenCalledWith(socket, 'admin-user', 'admin');
        expect(callback).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
      });

      test('should deny login for non-superUser', async () => {
        socket.discordId = 'regular-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('adminLogin', { discordId: 'regular-user' }, callback);

        expect(gameManager.registerUser).not.toHaveBeenCalled();
        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Access denied' });
      });

      test('should handle registration errors gracefully', async () => {
        socket.discordId = 'admin-user';
        gameManager.getAvailableVoiceChannels.mockRejectedValue(new Error('Voice channel fetch failed'));
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('adminLogin', { discordId: 'admin-user' }, callback);

        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Voice channel fetch failed' });
      });
    });

    describe('addHost endpoint', () => {
      test('should reject non-authorized user BEFORE addHost', async () => {
        socket.discordId = 'regular-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('addHost', { sim: 'test' }, callback);

        // INVARIANT: addHost should NOT be called for unauthorized users
        expect(gameManager.addHost).not.toHaveBeenCalled();
        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
      });

      test('should allow authorized user to add host', async () => {
        socket.discordId = 'admin-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('addHost', { sim: 'test' }, callback);

        expect(gameManager.addHost).toHaveBeenCalledWith({ sim: 'test' });
        expect(callback).toHaveBeenCalledWith({ success: true });
      });

      test('should handle addHost errors with callback', async () => {
        socket.discordId = 'admin-user';
        gameManager.addHost.mockRejectedValue(new Error('Host already exists'));
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('addHost', { sim: 'duplicate' }, callback);

        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Host already exists' });
      });
    });

    describe('updateHost endpoint', () => {
      test('should reject unauthorized updates', async () => {
        socket.discordId = 'hacker';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('updateHost', { originalSimId: 'test', sim: 'test' }, callback);

        expect(gameManager.updateHost).not.toHaveBeenCalled();
        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
      });

      test('should allow authorized updates', async () => {
        socket.discordId = 'admin-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('updateHost', { originalSimId: 'old', sim: 'new', host: 'localhost' }, callback);

        expect(gameManager.updateHost).toHaveBeenCalledWith('old', { sim: 'new', host: 'localhost' });
        expect(callback).toHaveBeenCalledWith({ success: true });
      });

      test('should handle update errors', async () => {
        socket.discordId = 'admin-user';
        gameManager.updateHost.mockRejectedValue(new Error('Update failed'));
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('updateHost', { originalSimId: 'test', sim: 'test' }, callback);

        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Update failed' });
      });
    });

    describe('deleteHost endpoint', () => {
      test('should reject unauthorized deletes', async () => {
        socket.discordId = 'bad-actor';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('deleteHost', { simId: 'test' }, callback);

        expect(gameManager.deleteHost).not.toHaveBeenCalled();
        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
      });

      test('should allow authorized deletes', async () => {
        socket.discordId = 'admin-user';
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('deleteHost', { simId: 'test' }, callback);

        expect(gameManager.deleteHost).toHaveBeenCalledWith('test');
        expect(callback).toHaveBeenCalledWith({ success: true });
      });

      test('should handle delete errors', async () => {
        socket.discordId = 'admin-user';
        gameManager.deleteHost.mockRejectedValue(new Error('Host not found'));
        adminSockets(socket, gameManager, phoneManager, config);

        const callback = jest.fn();
        await socket.trigger('deleteHost', { simId: 'missing' }, callback);

        expect(callback).toHaveBeenCalledWith({ success: false, error: 'Host not found' });
      });
    });
  });

  describe('INVARIANT: Phone subscription authorization', () => {
    test('getAdminPhones should reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('getAdminPhones', {}, callback);

      expect(phoneManager.getAdminPhoneList).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('getAdminPhones should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      const mockPhones = [{ id: 'phone1' }, { id: 'phone2' }];
      phoneManager.getAdminPhoneList.mockReturnValue(mockPhones);
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('getAdminPhones', {}, callback);

      expect(phoneManager.getAdminPhoneList).toHaveBeenCalledWith('admin-user');
      expect(callback).toHaveBeenCalledWith({ success: true, phones: mockPhones });
    });

    test('subscribePhone should reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('subscribePhone', { phoneId: 'phone1' }, callback);

      expect(phoneManager.subscribePhone).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('subscribePhone should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      const mockPhone = { id: 'phone1' };
      phoneManager.getPhone.mockReturnValue(mockPhone);
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('subscribePhone', { phoneId: 'phone1' }, callback);

      expect(phoneManager.subscribePhone).toHaveBeenCalledWith(mockPhone, 'admin-user');
      expect(gameManager.updateAdminUI).toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: true });
    });

    test('subscribePhone should handle phone not found', async () => {
      socket.discordId = 'admin-user';
      phoneManager.getPhone.mockReturnValue(null);
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('subscribePhone', { phoneId: 'missing' }, callback);

      expect(phoneManager.subscribePhone).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Phone not found' });
    });

    test('unsubscribePhone should reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('unsubscribePhone', { phoneId: 'phone1' }, callback);

      expect(phoneManager.unsubscribePhone).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('unsubscribePhone should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      const mockPhone = { id: 'phone1' };
      phoneManager.getPhone.mockReturnValue(mockPhone);
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('unsubscribePhone', { phoneId: 'phone1' }, callback);

      expect(phoneManager.unsubscribePhone).toHaveBeenCalledWith(mockPhone, 'admin-user');
      expect(gameManager.updateAdminUI).toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: true });
    });
  });

  describe('INVARIANT: Interface Gateway operations', () => {
    test('enableInterfaceGateway should reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('enableInterfaceGateway', { simId: 'test' }, callback);

      expect(gameManager.enableInterfaceGateway).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('enableInterfaceGateway should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('enableInterfaceGateway', { simId: 'test' }, callback);

      expect(gameManager.enableInterfaceGateway).toHaveBeenCalledWith('test');
      expect(callback).toHaveBeenCalledWith({ success: true });
    });

    test('enableInterfaceGateway should update admin UI on error', async () => {
      socket.discordId = 'admin-user';
      gameManager.enableInterfaceGateway.mockImplementation(() => {
        throw new Error('Connection failed');
      });
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('enableInterfaceGateway', { simId: 'test' }, callback);

      // INVARIANT: Admin UI must be updated to reflect actual state on error
      expect(gameManager.updateAdminUI).toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Connection failed' });
    });

    test('disableInterfaceGateway should reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('disableInterfaceGateway', { simId: 'test' }, callback);

      expect(gameManager.disableInterfaceGateway).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('disableInterfaceGateway should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('disableInterfaceGateway', { simId: 'test' }, callback);

      expect(gameManager.disableInterfaceGateway).toHaveBeenCalledWith('test');
      expect(callback).toHaveBeenCalledWith({ success: true });
    });

    test('disableInterfaceGateway should update admin UI on error', async () => {
      socket.discordId = 'admin-user';
      gameManager.disableInterfaceGateway.mockImplementation(() => {
        throw new Error('Disable failed');
      });
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('disableInterfaceGateway', { simId: 'test' }, callback);

      expect(gameManager.updateAdminUI).toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Disable failed' });
    });
  });

  describe('INVARIANT: Host enable/disable operations', () => {
    test('enableHost should silently reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      // No callback - silent failure
      await socket.trigger('enableHost', { simId: 'test' });

      // INVARIANT: Operation should not execute for unauthorized users
      expect(gameManager.enableHost).not.toHaveBeenCalled();
    });

    test('enableHost should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      adminSockets(socket, gameManager, phoneManager, config);

      await socket.trigger('enableHost', { simId: 'test' });

      expect(gameManager.enableHost).toHaveBeenCalledWith('test');
    });

    test('disableHost should silently reject unauthorized users', async () => {
      socket.discordId = 'unauthorized';
      adminSockets(socket, gameManager, phoneManager, config);

      await socket.trigger('disableHost', { simId: 'test' });

      expect(gameManager.disableHost).not.toHaveBeenCalled();
    });

    test('disableHost should allow authorized users', async () => {
      socket.discordId = 'admin-user';
      adminSockets(socket, gameManager, phoneManager, config);

      await socket.trigger('disableHost', { simId: 'test' });

      expect(gameManager.disableHost).toHaveBeenCalledWith('test');
    });
  });

  describe('EDGE CASE: Phone management operations', () => {
    test('createPhone should handle missing parameters', async () => {
      adminSockets(socket, gameManager, phoneManager, config);

      // Should not throw - error logged internally
      expect(() => socket.trigger('createPhone', {})).not.toThrow();
      
      // Error should be logged
      expect(console.error).toHaveBeenCalled();
    });

    test('createPhone should trigger UI updates on success', async () => {
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('createPhone', {
        number: '123',
        name: 'Test Phone',
        type: 'mobile',
        location: { simId: 'test', panelId: 'panel1' }
      });

      expect(phoneManager.generatePhoneForPerson).toHaveBeenCalled();
      expect(gameManager.sendGameUpdateToPlayers).toHaveBeenCalled();
      expect(gameManager.updateAdminUI).toHaveBeenCalled();
    });

    test('claimPhone should require both phone and user to exist', async () => {
      const mockPhone = { id: 'phone1' };
      const mockUser = { discordId: 'user-123' };
      phoneManager.getPhone.mockReturnValue(mockPhone);
      gameManager.findUserBySocketId.mockReturnValue(mockUser);
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('claimPhone', { phoneId: 'phone1' });

      expect(phoneManager.assignPhone).toHaveBeenCalledWith(mockPhone, mockUser);
      expect(gameManager.sendGameUpdateToPlayers).toHaveBeenCalled();
    });

    test('claimPhone should handle missing phone', async () => {
      phoneManager.getPhone.mockReturnValue(null);
      gameManager.findUserBySocketId.mockReturnValue({ discordId: 'user' });
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('claimPhone', { phoneId: 'missing' });

      expect(phoneManager.assignPhone).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    });

    test('claimPhone should handle missing user', async () => {
      phoneManager.getPhone.mockReturnValue({ id: 'phone1' });
      gameManager.findUserBySocketId.mockReturnValue(null);
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('claimPhone', { phoneId: 'phone1' });

      expect(phoneManager.assignPhone).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    });

    test('unclaimPhone should unassign existing phone', async () => {
      const mockPhone = { id: 'phone1' };
      phoneManager.getPhone.mockReturnValue(mockPhone);
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('unclaimPhone', { phoneId: 'phone1' });

      expect(phoneManager.unassignPhone).toHaveBeenCalledWith(mockPhone);
      expect(gameManager.sendGameUpdateToPlayers).toHaveBeenCalled();
      expect(gameManager.updateAdminUI).toHaveBeenCalled();
    });

    test('unclaimPhone should handle missing phone', async () => {
      phoneManager.getPhone.mockReturnValue(null);
      adminSockets(socket, gameManager, phoneManager, config);

      socket.trigger('unclaimPhone', { phoneId: 'missing' });

      expect(phoneManager.unassignPhone).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('EDGE CASE: Callback handling', () => {
    test('should handle operations with callbacks properly', async () => {
      socket.discordId = 'admin-user';
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('addHost', { sim: 'test' }, callback);
      expect(gameManager.addHost).toHaveBeenCalled();
      expect(callback).toHaveBeenCalled();
    });

    test('getAvailableVoiceChannels should handle errors', async () => {
      gameManager.getAvailableVoiceChannels.mockRejectedValue(new Error('Discord API error'));
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('getAvailableVoiceChannels', {}, callback);

      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Discord API error' });
    });

    test('getAvailableSimulations should handle errors', async () => {
      gameManager.getAvailableSimulations.mockRejectedValue(new Error('Sim load error'));
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('getAvailableSimulations', {}, callback);

      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Sim load error' });
    });
  });

  describe('REGRESSION: Authorization boundary conditions', () => {
    test('should reject empty superUsers array', async () => {
      socket.discordId = 'admin-user';
      config.superUsers = [];
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('addHost', { sim: 'test' }, callback);

      expect(gameManager.addHost).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });

    test('should handle null discordId on socket', async () => {
      socket.discordId = null;
      config.superUsers = ['admin-user'];
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('addHost', { sim: 'test' }, callback);

      expect(gameManager.addHost).not.toHaveBeenCalled();
    });

    test('should handle undefined discordId on socket', async () => {
      delete socket.discordId;
      config.superUsers = ['admin-user'];
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('addHost', { sim: 'test' }, callback);

      expect(gameManager.addHost).not.toHaveBeenCalled();
    });

    test('should be case-sensitive for superUser matching', async () => {
      socket.discordId = 'Admin-User'; // Different case
      config.superUsers = ['admin-user'];
      adminSockets(socket, gameManager, phoneManager, config);

      const callback = jest.fn();
      await socket.trigger('addHost', { sim: 'test' }, callback);

      // Should NOT match due to case difference
      expect(gameManager.addHost).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Not authorized' });
    });
  });
});
