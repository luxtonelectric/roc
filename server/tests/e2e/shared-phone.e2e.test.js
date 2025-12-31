import { jest } from '@jest/globals';
import UnifiedCallManager from '../../src/UnifiedCallManager.js';
import ROCManager from '../../src/ROCManager.js';
import DiscordBot from '../../src/bot.js';
import PhoneManager from '../../src/phonemanager.js';
import Phone from '../../src/model/phone.js';
import Player from '../../src/model/player.js';
import Location from '../../src/model/location.js';
import { createFakeDiscordClient } from './helpers/fakeDiscordClient.js';
import { createIoMock } from './helpers/ioMock.js';
import { adminSockets } from '../../src/adminSockets.js';
import { callSockets } from '../../src/callSockets.js';

// Shared socket factory
const makeFakeSocket = (id, ioMock) => {
  const handlers = new Map();
  const joinedRooms = new Set();
  return {
    id,
    disconnected: false,
    on: (ev, handler) => handlers.set(ev, handler),
    emit: (ev, data) => ioMock.events.push({ to: id, ev, data }),
    join: (room) => joinedRooms.add(room),
    trigger: async (ev, msg, callback) => {
      const handler = handlers.get(ev);
      if (!handler) throw new Error(`No handler registered for event: ${ev}`);
      return await handler(msg, callback);
    }
  };
};

describe('Shared phone behavior (combined e2e)', () => {
  describe('Admins with assigned phones (inbound call notifications)', () => {
    let phoneManager, fakeClient, ioMock, bot, roc, ucm, socketA, socketB;

    beforeEach(async () => {
      const simulationLoaderStub = { loadSimulation: () => null, getSimulationMetadata: () => [] };
      phoneManager = new PhoneManager(simulationLoaderStub);

      // Create shared phone and two admin phones
      const sharedPhone = new Phone('kingsx_control', 'KingsX Control', Phone.TYPES.FIXED, new Location('sim1', 'kingsx'));
      sharedPhone.setShared(true);
      phoneManager.phones.push(sharedPhone);

      const adminPhoneA = new Phone('a1', 'Admin A', Phone.TYPES.MOBILE);
      const adminPhoneB = new Phone('b1', 'Admin B', Phone.TYPES.MOBILE);
      phoneManager.phones.push(adminPhoneA, adminPhoneB);

      const playerA = new Player(null, 'discordA', null);
      const playerB = new Player(null, 'discordB', null);

      phoneManager.assignPhone(adminPhoneA, playerA);
      phoneManager.assignPhone(adminPhoneB, playerB);

      // Setup fake discord client and ioMock
      fakeClient = createFakeDiscordClient();
      ioMock = createIoMock();

      bot = new DiscordBot('token', '!', 'GUILD_ID', fakeClient);
      jest.spyOn(bot, 'setUserVoiceChannel');

      roc = new ROCManager(ioMock, bot, phoneManager, null, null, null);
      // Ensure ROCManager config authorizes both test admins
      roc.config = { superUsers: ['discordA', 'discordB'] };

      socketA = makeFakeSocket('socketA', ioMock);
      socketB = makeFakeSocket('socketB', ioMock);

      // Attach admin socket handlers so we can use subscribe via socket events
      adminSockets(socketA, roc, phoneManager, roc.config);
      adminSockets(socketB, roc, phoneManager, roc.config);

      // Ensure both admins appear in Discord voice so registerUser will succeed
      fakeClient.__helpers.setMemberVoiceChannel('discordA', 'vc-A');
      fakeClient.__helpers.setMemberVoiceChannel('discordB', 'vc-B');

      // Register both admins (this sets socket.discordId and joins rooms)
      await roc.registerUser(socketA, 'discordA', 'admin');
      await roc.registerUser(socketB, 'discordB', 'admin');

      // Create the UnifiedCallManager and attach call handlers
      ucm = new UnifiedCallManager(phoneManager, bot, ioMock, roc);
      roc.setCallManager(ucm);
      bot.setGameManager(roc);

      // Attach call handlers for admin sockets (so they can accept calls)
      callSockets(socketA, ucm, roc);
      callSockets(socketB, ucm, roc);

      // Subscribe both admins to shared phone via socket calls
      await new Promise(resolve => socketA.trigger('subscribePhone', { phoneId: 'kingsx_control' }, (res) => resolve(res)));
      await new Promise(resolve => socketB.trigger('subscribePhone', { phoneId: 'kingsx_control' }, (res) => resolve(res)));

      // Ensure subscriptions registered
      expect(sharedPhone.hasSubscriber('discordA')).toBe(true);
      expect(sharedPhone.hasSubscriber('discordB')).toBe(true);
    });

    afterEach(async () => {
      // Cleanup active/requested calls
      for (const callId of Array.from(ucm.activeCalls.keys())) {
        try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
      }
      for (const callId of Array.from(ucm.requestedCalls.keys())) {
        try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
      }
    });

    test('player placing P2P call to shared phone notifies subscribers with callUpdate', async () => {
      const shared = phoneManager.getPhone('kingsx_control');

      // Create and register player with a phone
      fakeClient.__helpers.setMemberVoiceChannel('player1', 'vc-player');
      const playerSocket = (() => {
        const handlers = new Map();
        return {
          id: 'socketPlayer',
          disconnected: false,
          on: (ev, handler) => handlers.set(ev, handler),
          emit: (ev, data) => ioMock.events.push({ to: 'player1', ev, data }),
          trigger: async (ev, msg, callback) => {
            const handler = handlers.get(ev);
            if (!handler) throw new Error(`No handler registered for event: ${ev}`);
            return await handler(msg, callback);
          }
        };
      })();

      callSockets(playerSocket, ucm, roc);

      await roc.registerUser(playerSocket, 'player1', 'player');

      // Create sender phone and assign to player
      const senderPhone = phoneManager.generatePhoneForPerson('s1', 'Sender Phone', Phone.TYPES.MOBILE);
      const player = new Player(null, 'player1', null);
      phoneManager.assignPhone(senderPhone, player);
      roc.users.player1 = { socket: playerSocket, discordId: 'player1', voiceChannelId: 'vc-player', updateVoiceChannel(channel) { this.voiceChannelId = channel } };

      // Place the call via socket
      const callId = await new Promise(resolve => playerSocket.trigger('placeCall', {
        sender: 's1',
        receiver: 'kingsx_control',
        type: 'p2p',
        level: 'normal'
      }, (res) => resolve(res)));

      expect(callId).toBeTruthy();

      // Look for 'callUpdate' events to subscribers
      const eventsA = ioMock.events.filter(e => e.to === 'discordA' && e.ev === 'callUpdate');
      const eventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callUpdate');

      expect(eventsA.length).toBeGreaterThan(0);
      expect(eventsB.length).toBeGreaterThan(0);

      // Ensure the call ID appears in the emitted call data
      const foundA = eventsA.find(e => e.data && e.data.id === callId);
      const foundB = eventsB.find(e => e.data && e.data.id === callId);
      expect(foundA).toBeDefined();
      expect(foundB).toBeDefined();
    });
  });

  describe('Admins without assigned phones (shared queues)', () => {
    let phoneManager, fakeClient, ioMock, bot, roc, ucm, socketA, socketB;

    beforeEach(async () => {
      const simulationLoaderStub = { loadSimulation: () => null, getSimulationMetadata: () => [] };
      phoneManager = new PhoneManager(simulationLoaderStub);

      // Create shared phone only (no admin phones assigned)
      const sharedPhone = new Phone('kingsx_control', 'KingsX Control', Phone.TYPES.FIXED, new Location('sim1', 'kingsx'));
      sharedPhone.setShared(true);
      phoneManager.phones.push(sharedPhone);

      // Setup fake discord client and ioMock
      fakeClient = createFakeDiscordClient();
      ioMock = createIoMock();

      bot = new DiscordBot('token', '!', 'GUILD_ID', fakeClient);
      // Ensure a PCC is available for accepting calls
      bot.privateCallChannels = [{ id: 'pcc-1', reserved: false, inUse: false }];
      jest.spyOn(bot, 'setUserVoiceChannel');

      roc = new ROCManager(ioMock, bot, phoneManager, null, null, null);
      // Ensure ROCManager config authorizes both test admins
      roc.config = { superUsers: ['discordA', 'discordB'] };

      socketA = makeFakeSocket('socketA', ioMock);
      socketB = makeFakeSocket('socketB', ioMock);

      // Attach admin socket handlers so we can use subscribe via socket events
      adminSockets(socketA, roc, phoneManager, roc.config);
      adminSockets(socketB, roc, phoneManager, roc.config);

      // Ensure both admins appear in Discord voice so registerUser will succeed
      fakeClient.__helpers.setMemberVoiceChannel('discordA', 'vc-A');
      fakeClient.__helpers.setMemberVoiceChannel('discordB', 'vc-B');

      // Register both admins (this sets socket.discordId and joins rooms)
      await roc.registerUser(socketA, 'discordA', 'admin');
      await roc.registerUser(socketB, 'discordB', 'admin');

      // Create the UnifiedCallManager and attach call handlers
      ucm = new UnifiedCallManager(phoneManager, bot, ioMock, roc);
      roc.setCallManager(ucm);
      bot.setGameManager(roc);

      // Attach call handlers for admin sockets (so they can accept calls)
      callSockets(socketA, ucm, roc);
      callSockets(socketB, ucm, roc);

      // Subscribe both admins to shared phone via socket calls
      await new Promise(resolve => socketA.trigger('subscribePhone', { phoneId: 'kingsx_control' }, (res) => resolve(res)));
      await new Promise(resolve => socketB.trigger('subscribePhone', { phoneId: 'kingsx_control' }, (res) => resolve(res)));

      // Ensure subscriptions registered
      expect(sharedPhone.hasSubscriber('discordA')).toBe(true);
      expect(sharedPhone.hasSubscriber('discordB')).toBe(true);
    });

    afterEach(async () => {
      for (const callId of Array.from(ucm.activeCalls.keys())) {
        try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
      }
      for (const callId of Array.from(ucm.requestedCalls.keys())) {
        try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
      }
    });

    test('admins without phones receive callQueueUpdate for shared phone', async () => {
      // Create and register player with a phone
      fakeClient.__helpers.setMemberVoiceChannel('player1', 'vc-player');
      const playerSocket = (() => {
        const handlers = new Map();
        return {
          id: 'socketPlayer',
          disconnected: false,
          on: (ev, handler) => handlers.set(ev, handler),
          emit: (ev, data) => ioMock.events.push({ to: 'player1', ev, data }),
          trigger: async (ev, msg, callback) => {
            const handler = handlers.get(ev);
            if (!handler) throw new Error(`No handler registered for event: ${ev}`);
            return await handler(msg, callback);
          }
        };
      })();

      callSockets(playerSocket, ucm, roc);
      await roc.registerUser(playerSocket, 'player1', 'player');

      // Create sender phone and assign to player
      const senderPhone = phoneManager.generatePhoneForPerson('s1', 'Sender Phone', Phone.TYPES.MOBILE);
      const player = new Player(null, 'player1', null);
      phoneManager.assignPhone(senderPhone, player);
      roc.users.player1 = { socket: playerSocket, discordId: 'player1', voiceChannelId: 'vc-player', updateVoiceChannel(channel) { this.voiceChannelId = channel } };

      // Place the call via socket
      const callId = await new Promise(resolve => playerSocket.trigger('placeCall', {
        sender: 's1',
        receiver: 'kingsx_control',
        type: 'p2p',
        level: 'normal'
      }, (res) => resolve(res)));

      expect(callId).toBeTruthy();

      // Look for 'callQueueUpdate' events to subscribers for the shared phone
      const eventsA = ioMock.events.filter(e => e.to === 'discordA' && e.ev === 'callQueueUpdate');
      const eventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callQueueUpdate');

      // Expect at least one update to each admin containing phoneId 'kingsx_control'
      expect(eventsA.find(e => e.data && e.data.phoneId === 'kingsx_control')).toBeDefined();
      expect(eventsB.find(e => e.data && e.data.phoneId === 'kingsx_control')).toBeDefined();
    });

    test('admin without phone can accept shared phone P2P call and remove it from other subscribers queues', async () => {
      // Create and register player with a phone
      fakeClient.__helpers.setMemberVoiceChannel('player1', 'vc-player');
      const playerSocket = (() => {
        const handlers = new Map();
        return {
          id: 'socketPlayer',
          disconnected: false,
          on: (ev, handler) => handlers.set(ev, handler),
          emit: (ev, data) => ioMock.events.push({ to: 'player1', ev, data }),
          trigger: async (ev, msg, callback) => {
            const handler = handlers.get(ev);
            if (!handler) throw new Error(`No handler registered for event: ${ev}`);
            return await handler(msg, callback);
          }
        };
      })();

      callSockets(playerSocket, ucm, roc);
      await roc.registerUser(playerSocket, 'player1', 'player');

      // Create sender phone and assign to player
      const senderPhone = phoneManager.generatePhoneForPerson('s1', 'Sender Phone', Phone.TYPES.MOBILE);
      const player = new Player(null, 'player1', null);
      phoneManager.assignPhone(senderPhone, player);
      roc.users.player1 = { socket: playerSocket, discordId: 'player1', voiceChannelId: 'vc-player', updateVoiceChannel(channel) { this.voiceChannelId = channel } };

      // Place the call via socket
      const callId = await new Promise(resolve => playerSocket.trigger('placeCall', {
        sender: 's1',
        receiver: 'kingsx_control',
        type: 'p2p',
        level: 'normal'
      }, (res) => resolve(res)));

      expect(callId).toBeTruthy();

      // Admin A accepts the call
      const acceptResult = await new Promise(resolve => socketA.trigger('acceptCall', { id: callId }, (res) => resolve(res)));
      expect(acceptResult).toBe(true);

      // After acceptance, update queues for shared phone (server should have done this but ensure it)
      ucm.updatePhoneCallQueues([phoneManager.getPhone('kingsx_control')]);

      // Ensure admin B no longer has the call in their most recent queue event
      const updatedEventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callQueueUpdate');
      const lastB = updatedEventsB[updatedEventsB.length - 1];
      expect(lastB).toBeDefined();
      const found = (lastB.data.queue || []).find(c => c.id === callId);
      expect(found).toBeUndefined();
    });
  });
});
