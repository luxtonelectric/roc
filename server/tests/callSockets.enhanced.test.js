// @ts-nocheck
/**
 * Enhanced callSockets Tests
 * Focus: Validation, error handling, edge cases
 * 
 * Business Contracts:
 * 1. All call operations must validate sender phone existence
 * 2. Receiver validation depends on call type (P2P requires receiver, REC may not)
 * 3. Callbacks must always be invoked (success or failure)
 * 4. Errors must not throw - must be caught and reported via callback
 * 5. Socket ID must be passed to UnifiedCallManager for user resolution
 * 6. Admin operations require authorization check
 */

import { jest } from '@jest/globals';
import { callSockets } from '../src/callSockets.js';
import BaseCall from '../src/model/BaseCall.js';

// Mock chalk
jest.mock('chalk', () => ({
  red: jest.fn((msg) => msg)
}));

// Suppress console during tests
beforeAll(() => {
  console.log = jest.fn();
  console.info = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
});

describe('callSockets - Validation & Error Handling', () => {
  let socket;
  let unifiedCallManager;
  let rocManager;
  let handlers;

  beforeEach(() => {
    handlers = new Map();
    socket = {
      id: 'socket-123',
      on: jest.fn((event, handler) => handlers.set(event, handler)),
      emit: jest.fn(),
      trigger: async (event, msg, callback) => {
        const handler = handlers.get(event);
        if (handler) return await handler(msg, callback);
        throw new Error(`No handler for ${event}`);
      }
    };

    unifiedCallManager = {
      placeCall: jest.fn(() => Promise.resolve('call-123')),
      acceptCall: jest.fn(() => Promise.resolve(true)),
      rejectCall: jest.fn(() => Promise.resolve(true)),
      leaveCall: jest.fn(() => Promise.resolve(true)),
      terminateCall: jest.fn(() => Promise.resolve(true)),
      requestPhoneQueueUpdate: jest.fn(),
      phoneToCallMap: new Map(),
      activeCalls: new Map(),
      getAllActiveGroupCalls: jest.fn(() => []),
      vgcsBus: {
        forceTerminate: jest.fn()
      }
    };

    rocManager = {
      findUserBySocketId: jest.fn(),
      isAdmin: jest.fn()
    };
  });

  describe('INVARIANT: Callbacks must always be invoked', () => {
    test('placeCall should invoke callback on success', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        type: 'p2p'
      }, callback);

      expect(callback).toHaveBeenCalledWith('call-123');
    });

    test('placeCall should invoke callback with false on error', async () => {
      unifiedCallManager.placeCall.mockRejectedValue(new Error('Invalid phone'));
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'invalid',
        receiver: 'phone-2',
        type: 'p2p'
      }, callback);

      expect(callback).toHaveBeenCalledWith(false);
      expect(console.error).toHaveBeenCalled();
    });

    test('acceptCall should pass callback to manager', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('acceptCall', { id: 'call-123' }, callback);

      expect(unifiedCallManager.acceptCall).toHaveBeenCalledWith('socket-123', 'call-123', callback);
    });

    test('acceptCall should invoke callback with false on error', async () => {
      unifiedCallManager.acceptCall.mockRejectedValue(new Error('Call not found'));
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('acceptCall', { id: 'invalid' }, callback);

      expect(callback).toHaveBeenCalledWith(false);
    });

    test('rejectCall should pass callback to manager', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('rejectCall', { id: 'call-123' }, callback);

      expect(unifiedCallManager.rejectCall).toHaveBeenCalledWith('socket-123', 'call-123', callback);
    });

    test('rejectCall should invoke callback on error', async () => {
      unifiedCallManager.rejectCall.mockRejectedValue(new Error('Reject failed'));
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('rejectCall', { id: 'call-123' }, callback);

      expect(callback).toHaveBeenCalledWith({ success: false });
    });

    test('leaveCall should invoke callback on success', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('leaveCall', { id: 'call-123' }, callback);

      expect(callback).toHaveBeenCalledWith({ success: true });
    });

    test('leaveCall should invoke callback on error', async () => {
      unifiedCallManager.leaveCall.mockRejectedValue(new Error('Leave failed'));
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('leaveCall', { id: 'call-123' }, callback);

      expect(callback).toHaveBeenCalledWith({ success: false });
    });
  });

  describe('BUSINESS RULE: Receiver validation by call type', () => {
    test('placeCall should reject P2P call without receiver', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        type: 'p2p'
        // Missing receiver
      }, callback);

      // Should not attempt to place call
      expect(unifiedCallManager.placeCall).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith(false);
      expect(console.error).toHaveBeenCalled();
    });

    test('placeCall should allow REC call without receiver', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        type: BaseCall.TYPES.REC
        // No receiver needed for REC
      }, callback);

      // Should attempt to place call even without receiver
      expect(unifiedCallManager.placeCall).toHaveBeenCalled();
    });

    test('placeCall should accept legacy "target" property as receiver', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        target: 'phone-2', // Legacy property name
        type: 'p2p'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          receiver: 'phone-2'
        })
      );
    });

    test('placeCall should prefer "receiver" over "target"', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        target: 'phone-3', // Should be ignored
        type: 'p2p'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          receiver: 'phone-2'
        })
      );
    });
  });

  describe('BUSINESS RULE: Sender phone extraction', () => {
    test('placeCall should extract sender from object', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: { id: 'phone-1', name: 'Phone One' },
        receiver: 'phone-2',
        type: 'p2p'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          senderPhoneId: 'phone-1'
        })
      );
    });

    test('placeCall should accept sender as string', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        type: 'p2p'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          senderPhoneId: 'phone-1'
        })
      );
    });
  });

  describe('INVARIANT: Socket ID must be passed to call manager', () => {
    test('placeCall should include socketId in options', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        type: 'p2p'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          options: { socketId: 'socket-123' }
        })
      );
    });

    test('acceptCall should pass socketId', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('acceptCall', { id: 'call-123' }, callback);

      expect(unifiedCallManager.acceptCall).toHaveBeenCalledWith('socket-123', 'call-123', callback);
    });

    test('rejectCall should pass socketId', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('rejectCall', { id: 'call-123' }, callback);

      expect(unifiedCallManager.rejectCall).toHaveBeenCalledWith('socket-123', 'call-123', callback);
    });
  });

  describe('EDGE CASE: Group call operations', () => {
    test('startGroupCall should use default call type if not specified', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('startGroupCall', {
        senderPhoneId: 'phone-1'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          callType: 'group'
        })
      );
    });

    test('startGroupCall should use default level if not specified', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('startGroupCall', {
        senderPhoneId: 'phone-1'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          callLevel: 'normal'
        })
      );
    });

    test('startGroupCall should use default receiver if not specified', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('startGroupCall', {
        senderPhoneId: 'phone-1'
      }, callback);

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          receiver: 'DEFAULT_GROUP'
        })
      );
    });

    test('joinGroupCall should use acceptCall', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('joinGroupCall', { groupId: 'group-123' }, callback);

      expect(unifiedCallManager.acceptCall).toHaveBeenCalledWith('socket-123', 'group-123');
    });

    test('leaveGroupCall should resolve callId from phoneId', async () => {
      unifiedCallManager.phoneToCallMap.set('phone-1', 'call-123');
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('leaveGroupCall', { phoneId: 'phone-1' }, callback);

      expect(unifiedCallManager.leaveCall).toHaveBeenCalledWith('socket-123', 'call-123');
    });

    test('leaveGroupCall should throw if callId cannot be determined', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('leaveGroupCall', { phoneId: 'unknown' }, callback);

      expect(callback).toHaveBeenCalledWith({ success: false });
      expect(console.error).toHaveBeenCalled();
    });

    test('terminateGroupCall should resolve callId from phoneId', async () => {
      unifiedCallManager.phoneToCallMap.set('phone-1', 'call-123');
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('terminateGroupCall', { phoneId: 'phone-1' }, callback);

      expect(unifiedCallManager.terminateCall).toHaveBeenCalledWith('socket-123', 'call-123');
    });

    test('acceptGroupCall should extract callId from callRequest object', async () => {
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('acceptGroupCall', {
        callRequest: { id: 'call-123', groupId: 'group-1' }
      }, callback);

      expect(unifiedCallManager.acceptCall).toHaveBeenCalledWith('socket-123', 'call-123');
    });
  });

  describe('BUSINESS RULE: Admin authorization for force terminate', () => {
    test('forceTerminateGroupCall should reject unauthorized users', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'user-123' });
      rocManager.isAdmin.mockReturnValue(false);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { groupId: 'group-1' }, callback);

      expect(unifiedCallManager.vgcsBus.forceTerminate).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Unauthorized' });
    });

    test('forceTerminateGroupCall should allow authorized admins', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { groupId: 'group-1' }, callback);

      expect(unifiedCallManager.vgcsBus.forceTerminate).toHaveBeenCalledWith('group-1', 'admin-termination');
      expect(callback).toHaveBeenCalledWith({ success: true });
    });

    test('forceTerminateGroupCall should reject if no user found', async () => {
      rocManager.findUserBySocketId.mockReturnValue(null);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { groupId: 'group-1' }, callback);

      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Unauthorized' });
    });

    test('forceTerminateGroupCall should require groupId', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', {}, callback);

      expect(callback).toHaveBeenCalledWith({ success: false, error: 'Missing groupId' });
    });

    test('forceTerminateGroupCall should accept alternative groupId properties', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { id: 'group-1' }, callback);

      expect(unifiedCallManager.vgcsBus.forceTerminate).toHaveBeenCalledWith('group-1', 'admin-termination');
    });

    test('forceTerminateGroupCall should use custom reason if provided', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', {
        groupId: 'group-1',
        reason: 'emergency-stop'
      }, callback);

      expect(unifiedCallManager.vgcsBus.forceTerminate).toHaveBeenCalledWith('group-1', 'emergency-stop');
    });

    test('forceTerminateGroupCall should terminate matching call objects', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      
      const mockCalls = [
        { id: 'call-1', groupId: 'group-1', type: 'GROUP' },
        { id: 'call-2', groupId: 'group-2', type: 'GROUP' }
      ];
      unifiedCallManager.getAllActiveGroupCalls.mockReturnValue(mockCalls);
      
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { groupId: 'group-1' }, callback);

      expect(unifiedCallManager.terminateCall).toHaveBeenCalledWith(null, 'call-1', 'ADMIN_FORCE_TERMINATE');
      expect(unifiedCallManager.terminateCall).not.toHaveBeenCalledWith(null, 'call-2', expect.anything());
    });

    test('forceTerminateGroupCall should continue on individual call termination errors', async () => {
      rocManager.findUserBySocketId.mockReturnValue({ discordId: 'admin-123' });
      rocManager.isAdmin.mockReturnValue(true);
      
      const mockCalls = [{ id: 'call-1', groupId: 'group-1', type: 'GROUP' }];
      unifiedCallManager.getAllActiveGroupCalls.mockReturnValue(mockCalls);
      unifiedCallManager.terminateCall.mockRejectedValue(new Error('Terminate failed'));
      
      callSockets(socket, unifiedCallManager, rocManager);
      const callback = jest.fn();

      await socket.trigger('forceTerminateGroupCall', { groupId: 'group-1' }, callback);

      // Should still succeed even if individual call termination fails
      expect(callback).toHaveBeenCalledWith({ success: true });
    });
  });

  describe('EDGE CASE: requestPhoneQueueUpdate', () => {
    test('should call unifiedCallManager with phone ID', () => {
      callSockets(socket, unifiedCallManager, rocManager);

      socket.trigger('requestPhoneQueueUpdate', { id: 'phone-1' });

      expect(unifiedCallManager.requestPhoneQueueUpdate).toHaveBeenCalledWith('phone-1');
    });

    test('should handle errors gracefully', () => {
      unifiedCallManager.requestPhoneQueueUpdate.mockImplementation(() => {
        throw new Error('Queue update failed');
      });
      callSockets(socket, unifiedCallManager, rocManager);

      // Should not throw
      expect(() => socket.trigger('requestPhoneQueueUpdate', { id: 'phone-1' })).not.toThrow();
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('EDGE CASE: requestGroupCallUpdate', () => {
    test('should emit group call updates', () => {
      const mockCalls = new Map([
        ['call-1', { id: 'call-1', type: 'GROUP', groupId: 'group-1' }],
        ['call-2', { id: 'call-2', type: 'REC', groupId: 'rec-1' }],
        ['call-3', { id: 'call-3', type: 'p2p' }] // Should be filtered out
      ]);
      unifiedCallManager.activeCalls = mockCalls;
      
      callSockets(socket, unifiedCallManager, rocManager);

      socket.trigger('requestGroupCallUpdate', {});

      expect(socket.emit).toHaveBeenCalledWith('groupCallUpdate', 
        expect.arrayContaining([
          expect.objectContaining({ id: 'call-1', type: 'GROUP' }),
          expect.objectContaining({ id: 'call-2', type: 'REC' })
        ])
      );
      
      // Should only contain 2 calls (GROUP and REC, not P2P)
      const emittedCalls = socket.emit.mock.calls[0][1];
      expect(emittedCalls).toHaveLength(2);
    });

    test('should handle empty active calls', () => {
      unifiedCallManager.activeCalls = new Map();
      callSockets(socket, unifiedCallManager, rocManager);

      socket.trigger('requestGroupCallUpdate', {});

      expect(socket.emit).toHaveBeenCalledWith('groupCallUpdate', []);
    });

    test('should handle errors gracefully', () => {
      // Make activeCalls undefined to trigger error
      delete unifiedCallManager.activeCalls;
      callSockets(socket, unifiedCallManager, rocManager);

      // Should not throw
      expect(() => socket.trigger('requestGroupCallUpdate', {})).not.toThrow();
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('REGRESSION: Optional callback handling', () => {
    test('placeCall should not throw when callback is undefined', async () => {
      callSockets(socket, unifiedCallManager, rocManager);

      await expect(socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        type: 'p2p'
      })).resolves.not.toThrow();
    });

    test('acceptCall should not throw when callback is undefined', async () => {
      callSockets(socket, unifiedCallManager, rocManager);

      await expect(socket.trigger('acceptCall', { id: 'call-123' })).resolves.not.toThrow();
    });

    test('operations should work when callback is not a function', async () => {
      callSockets(socket, unifiedCallManager, rocManager);

      // Pass non-function callback
      await expect(socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2',
        type: 'p2p'
      }, 'not-a-function')).resolves.not.toThrow();
    });
  });

  describe('REGRESSION: Default values', () => {
    test('placeCall should default callType to p2p if not specified', async () => {
      callSockets(socket, unifiedCallManager, rocManager);

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2'
        // type not specified
      }, jest.fn());

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          callType: 'p2p'
        })
      );
    });

    test('placeCall should default callLevel to normal if not specified', async () => {
      callSockets(socket, unifiedCallManager, rocManager);

      await socket.trigger('placeCall', {
        sender: 'phone-1',
        receiver: 'phone-2'
        // level not specified
      }, jest.fn());

      expect(unifiedCallManager.placeCall).toHaveBeenCalledWith(
        expect.objectContaining({
          callLevel: 'normal'
        })
      );
    });
  });
});
