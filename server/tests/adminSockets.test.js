import { jest } from '@jest/globals';
import { adminSockets } from '../src/adminSockets.js';

describe('adminSockets subscribe/unsubscribe endpoints', () => {
  test('getAdminPhones and subscribe/unsubscribe flow', (done) => {
    const mockPhone = { id: 'shared1', toAdminView: () => ({ id: 'shared1' }), hasSubscriber: jest.fn().mockReturnValue(false) };
    const phoneManager = {
      getAdminPhoneList: jest.fn().mockReturnValue([mockPhone]),
      getPhone: jest.fn().mockReturnValue(mockPhone),
      subscribePhone: jest.fn(),
      unsubscribePhone: jest.fn()
    };
    const gameManager = { updateAdminUI: jest.fn(), sendGameUpdateToPlayers: jest.fn() };
    const config = { superUsers: ['admin1'] };

    // simple socket mock
    const handlers = new Map();
    const socket = {
      id: 'socket-admin',
      discordId: 'admin1',
      on: (ev, h) => handlers.set(ev, h),
      trigger: async (ev, msg, cb) => handlers.get(ev)(msg, cb)
    };

    adminSockets(socket, gameManager, phoneManager, config);

    // getAdminPhones
    socket.trigger('getAdminPhones', {}, (res) => {
      expect(res.success).toBe(true);
      expect(res.phones).toBeDefined();

      // subscribePhone
      socket.trigger('subscribePhone', { phoneId: 'shared1' }, (r2) => {
        expect(r2.success).toBe(true);
        expect(phoneManager.subscribePhone).toHaveBeenCalledWith(mockPhone, 'admin1');

        // unsubscribePhone
        socket.trigger('unsubscribePhone', { phoneId: 'shared1' }, (r3) => {
          expect(r3.success).toBe(true);
          expect(phoneManager.unsubscribePhone).toHaveBeenCalledWith(mockPhone, 'admin1');
          done();
        });
      });
    });
  });
});