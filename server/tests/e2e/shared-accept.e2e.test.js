import { jest } from '@jest/globals';
import UnifiedCallManager from '../../src/UnifiedCallManager.js';
import ROCManager from '../../src/ROCManager.js';
import DiscordBot from '../../src/bot.js';
import PhoneManager from '../../src/phonemanager.js';
import Phone from '../../src/model/phone.js';
import Player from '../../src/model/player.js';
import Location from '../../src/model/location.js';
import CallRequest from '../../src/model/callrequest.js';
import { createFakeDiscordClient } from './helpers/fakeDiscordClient.js';
import { createIoMock } from './helpers/ioMock.js';
import { adminSockets } from '../../src/adminSockets.js';
import { callSockets } from '../../src/callSockets.js';

describe('Shared phone accept-first-wins flow', () => {
  let phoneManager, fakeClient, ioMock, bot, roc, ucm, socketA, socketB;

  // Reusable fake socket factory for tests
  const makeFakeSocket = (id) => {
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


  beforeEach(async () => {
    const simulationLoaderStub = { loadSimulation: () => null, getSimulationMetadata: () => [] };
    phoneManager = new PhoneManager(simulationLoaderStub);

    // Create shared phone and two admin phones
    const sharedPhone = new Phone('shared1', 'Shared Phone', Phone.TYPES.FIXED, new Location('sim1', 'shared'));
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
    bot.privateCallChannels = [{ id: 'pcc-1', reserved: false, inUse: false }];
    jest.spyOn(bot, 'setUserVoiceChannel');

    roc = new ROCManager(ioMock, bot, phoneManager, null, null, null);
    // Ensure ROCManager config authorizes both test admins
    roc.config = { superUsers: ['discordA', 'discordB'] };

    // Create fake sockets with join support and trigger method
    const makeFakeSocket = (id) => {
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

    // Create fake sockets (admin sockets only for now)
    socketA = makeFakeSocket('socketA');
    socketB = makeFakeSocket('socketB');

    // Attach admin socket handlers so we can use subscribe via socket events
    adminSockets(socketA, roc, phoneManager, roc.config);
    adminSockets(socketB, roc, phoneManager, roc.config);

    // Ensure both admins appear in Discord voice so registerUser will succeed
    fakeClient.__helpers.setMemberVoiceChannel('discordA', 'vc-A');
    fakeClient.__helpers.setMemberVoiceChannel('discordB', 'vc-B');

    // Register both admins (this sets socket.discordId and joins rooms)
    await roc.registerUser(socketA, 'discordA', 'admin');
    await roc.registerUser(socketB, 'discordB', 'admin');

    // Now create the UnifiedCallManager and attach call handlers where needed
    ucm = new UnifiedCallManager(phoneManager, bot, ioMock, roc);
    roc.setCallManager(ucm);
    bot.setGameManager(roc);

    // Attach call handlers for admin sockets (so they can accept calls)
    callSockets(socketA, ucm, roc);
    callSockets(socketB, ucm, roc);

    // Subscribe both admins to shared phone via socket calls
    await new Promise(resolve => socketA.trigger('subscribePhone', { phoneId: 'shared1' }, (res) => resolve(res)));
    await new Promise(resolve => socketB.trigger('subscribePhone', { phoneId: 'shared1' }, (res) => resolve(res)));

    // Ensure subscriptions registered
    expect(sharedPhone.hasSubscriber('discordA')).toBe(true);
    expect(sharedPhone.hasSubscriber('discordB')).toBe(true);


  });

  afterEach(async () => {
    // Cleanup calls and timers
    for (const callId of Array.from(ucm.activeCalls.keys())) {
      try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
    }
    for (const callId of Array.from(ucm.requestedCalls.keys())) {
      try { await ucm.terminateCall(null, callId, 'TEST_CLEANUP'); } catch (e) {}
    }
    for (const ms of ucm.mobileStations.values()) {
      if (ms._presentTimer) clearTimeout(ms._presentTimer);
      if (ms._idleTimer) clearTimeout(ms._idleTimer);
    }
  });

  test('when one subscriber accepts the call it is removed from other subscribers queues', async () => {
    const shared = phoneManager.getPhone('shared1');
    const aPhone = phoneManager.getPhone('a1');
    const bPhone = phoneManager.getPhone('b1');

    // Simulate a player placing a P2P call to the shared phone via socket
    // Create and register player with a phone
    fakeClient.__helpers.setMemberVoiceChannel('player1', 'vc-player');
    const playerSocket = makeFakeSocket('socketPlayer');
    // Attach call handlers for player
    callSockets(playerSocket, ucm, roc);

    // Add player to ROC and register socket (ensure player is not an admin)
    await roc.registerUser(playerSocket, 'player1', 'player');

    // Create sender phone and assign to player
    const senderPhone = phoneManager.generatePhoneForPerson('s1', 'Sender Phone', Phone.TYPES.MOBILE);
    const player = new Player(null, 'player1', null);
    phoneManager.assignPhone(senderPhone, player);
    // Expose player socket in roc users map
    roc.users.player1 = { socket: playerSocket, discordId: 'player1', voiceChannelId: 'vc-player', updateVoiceChannel(channel) { this.voiceChannelId = channel } };

    // Place the call via socket
    const callId = await new Promise(resolve => playerSocket.trigger('placeCall', {
      sender: 's1',
      receiver: 'shared1',
      type: 'p2p',
      level: 'normal'
    }, (res) => resolve(res)));

    expect(callId).toBeTruthy();
    expect(ucm.requestedCalls.has(callId)).toBe(true);

    // Both admins should have received callQueueUpdate events for their own phones (via ioMock)
    const eventsA = ioMock.events.filter(e => e.to === 'discordA' && e.ev === 'callQueueUpdate');
    const eventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callQueueUpdate');

    expect(eventsA.length).toBeGreaterThan(0);
    expect(eventsB.length).toBeGreaterThan(0);

    // Find the call data sent to admin A and accept it via their socket acceptCall
    const lastA = eventsA[eventsA.length - 1];
    const qA = lastA.data.queue || [];
    const queuedCall = qA.find(c => c.id === callId);
    expect(queuedCall).toBeDefined();

    const acceptResult = await new Promise(resolve => socketA.trigger('acceptCall', { id: callId }, (res) => resolve(res)));
    expect(acceptResult).toBe(true);

    // After acceptance, update queues for original receivers (this will use the new receiver info)
    ucm.updatePhoneCallQueues([shared]);

    // Admin B should no longer have the call in their most recent queue event
    const updatedEventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callQueueUpdate');
    // Look at the last event sent to B and ensure its queue does not include the call id
    const lastB = updatedEventsB[updatedEventsB.length - 1];
    expect(lastB).toBeDefined();
    const found = (lastB.data.queue || []).find(c => c.id === callId);
    expect(found).toBeUndefined();
  });
});
