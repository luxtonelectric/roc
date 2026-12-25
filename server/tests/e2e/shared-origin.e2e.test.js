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

describe('Shared phone origin flow (admin places outbound call from shared phone)', () => {
  let phoneManager, fakeClient, ioMock, bot, roc, ucm, socketA, socketB, socketC, socketR1, socketR2;

  beforeEach(async () => {
    const simulationLoaderStub = { loadSimulation: () => null, getSimulationMetadata: () => [] };
    phoneManager = new PhoneManager(simulationLoaderStub);

    // Create shared phone and three admin phones + two receivers
    const sharedPhone = new Phone('shared1', 'Shared Phone', Phone.TYPES.FIXED, new Location('sim1', 'shared'));
    sharedPhone.setShared(true);
    phoneManager.phones.push(sharedPhone);

    const adminPhoneA = new Phone('a1', 'Admin A', Phone.TYPES.MOBILE);
    const adminPhoneB = new Phone('b1', 'Admin B', Phone.TYPES.MOBILE);
    const adminPhoneC = new Phone('c1', 'Admin C', Phone.TYPES.MOBILE);
    phoneManager.phones.push(adminPhoneA, adminPhoneB, adminPhoneC);

    // Receivers for concurrent test
    const receiver1 = new Phone('r1', 'Receiver 1', Phone.TYPES.MOBILE);
    const receiver2 = new Phone('r2', 'Receiver 2', Phone.TYPES.MOBILE);
    phoneManager.phones.push(receiver1, receiver2);

    const playerA = new Player(null, 'discordA', null);
    const playerB = new Player(null, 'discordB', null);
    const playerC = new Player(null, 'discordC', null);
    const playerR1 = new Player(null, 'playerR1', null);
    const playerR2 = new Player(null, 'playerR2', null);

    phoneManager.assignPhone(adminPhoneA, playerA);
    phoneManager.assignPhone(adminPhoneB, playerB);
    phoneManager.assignPhone(adminPhoneC, playerC);
    phoneManager.assignPhone(receiver1, playerR1);
    phoneManager.assignPhone(receiver2, playerR2);

    // Setup fake discord client and ioMock
    fakeClient = createFakeDiscordClient();
    ioMock = createIoMock();

    bot = new DiscordBot('token', '!', 'GUILD_ID', fakeClient);
    bot.privateCallChannels = [
      { id: 'pcc-1', reserved: false, inUse: false },
      { id: 'pcc-2', reserved: false, inUse: false }
    ];
    jest.spyOn(bot, 'setUserVoiceChannel');

    roc = new ROCManager(ioMock, bot, phoneManager, null, null, null);
    // Ensure ROCManager config authorizes test admins
    roc.config = { superUsers: ['discordA', 'discordB', 'discordC'] };

    // Create fake sockets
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

    // Create sockets
    socketA = makeFakeSocket('socketA'); // origin admin
    socketB = makeFakeSocket('socketB'); // receiver admin
    socketC = makeFakeSocket('socketC'); // second origin admin
    socketR1 = makeFakeSocket('socketR1'); // receiver 1 socket
    socketR2 = makeFakeSocket('socketR2'); // receiver 2 socket

    // Attach admin sockets
    adminSockets(socketA, roc, phoneManager, roc.config);
    adminSockets(socketB, roc, phoneManager, roc.config);
    adminSockets(socketC, roc, phoneManager, roc.config);

    // Make sure users appear in Discord voice
    fakeClient.__helpers.setMemberVoiceChannel('discordA', 'vc-A');
    fakeClient.__helpers.setMemberVoiceChannel('discordB', 'vc-B');
    fakeClient.__helpers.setMemberVoiceChannel('discordC', 'vc-C');
    fakeClient.__helpers.setMemberVoiceChannel('playerR1', 'vc-R1');
    fakeClient.__helpers.setMemberVoiceChannel('playerR2', 'vc-R2');

    // Register admins and receivers
    await roc.registerUser(socketA, 'discordA', 'admin');
    await roc.registerUser(socketB, 'discordB', 'admin');
    await roc.registerUser(socketC, 'discordC', 'admin');
    await roc.registerUser(socketR1, 'playerR1', 'player');
    await roc.registerUser(socketR2, 'playerR2', 'player');

    // Attach call handlers so they can place/accept calls
    ucm = new UnifiedCallManager(phoneManager, bot, ioMock, roc);
    roc.setCallManager(ucm);
    bot.setGameManager(roc);
    callSockets(socketA, ucm, roc);
    callSockets(socketB, ucm, roc);
    callSockets(socketC, ucm, roc);
    callSockets(socketR1, ucm, roc);
    callSockets(socketR2, ucm, roc);

    // Subscribe admin A and C to the shared phone via socket
    await new Promise(resolve => socketA.trigger('subscribePhone', { phoneId: 'shared1' }, (res) => resolve(res)));
    await new Promise(resolve => socketC.trigger('subscribePhone', { phoneId: 'shared1' }, (res) => resolve(res)));

    // Sanity check subscription
    expect(sharedPhone.hasSubscriber('discordA')).toBe(true);
    expect(sharedPhone.hasSubscriber('discordC')).toBe(true);
  });

  test('admin can originate a P2P call from shared phone and is moved when receiver accepts', async () => {
    // Place call from admin A using shared phone to admin B's phone
    const callId = await new Promise(resolve => socketA.trigger('placeCall', {
      sender: 'shared1',
      receiver: 'b1',
      type: 'p2p',
      level: 'normal'
    }, (res) => resolve(res)));

    expect(callId).toBeTruthy();
    expect(ucm.requestedCalls.has(callId)).toBe(true);

    // Ensure receiver (discordB) received a callUpdate notification
    const eventsB = ioMock.events.filter(e => e.to === 'discordB' && e.ev === 'callUpdate');
    expect(eventsB.length).toBeGreaterThan(0);

    // Accept call via admin B
    const acceptResult = await new Promise(resolve => socketB.trigger('acceptCall', { id: callId }, (res) => resolve(res)));
    expect(acceptResult).toBe(true);

    // After acceptance, UnifiedCallManager should have moved origin admin (discordA) to channel
    expect(bot.setUserVoiceChannel).toHaveBeenCalledWith('discordA', expect.any(String));
    expect(bot.setUserVoiceChannel).toHaveBeenCalledWith('discordB', expect.any(String));

    // Call should be active (moved from requested to active)
    expect(ucm.activeCalls.has(callId)).toBe(true);
  });

  test('concurrent origins: two admins place calls from same shared phone to different receivers', async () => {
    // Place two calls concurrently from adminA and adminC to r1 and r2
    const callPromiseA = new Promise(resolve => socketA.trigger('placeCall', {
      sender: 'shared1', receiver: 'r1', type: 'p2p', level: 'normal'
    }, (res) => resolve(res)));

    const callPromiseC = new Promise(resolve => socketC.trigger('placeCall', {
      sender: 'shared1', receiver: 'r2', type: 'p2p', level: 'normal'
    }, (res) => resolve(res)));

    const [callIdA, callIdC] = await Promise.all([callPromiseA, callPromiseC]);
    expect(callIdA).toBeTruthy();
    expect(callIdC).toBeTruthy();

    // Both receivers receive callUpdate events
    const evR1 = ioMock.events.filter(e => e.to === 'playerR1' && e.ev === 'callUpdate');
    const evR2 = ioMock.events.filter(e => e.to === 'playerR2' && e.ev === 'callUpdate');
    expect(evR1.length).toBeGreaterThan(0);
    expect(evR2.length).toBeGreaterThan(0);

    // Accept both calls via receivers
    const resA = await new Promise(resolve => socketR1.trigger('acceptCall', { id: callIdA }, (res) => resolve(res)));
    const resC = await new Promise(resolve => socketR2.trigger('acceptCall', { id: callIdC }, (res) => resolve(res)));
    expect(resA).toBe(true);
    expect(resC).toBe(true);

    // Origin admins should have been moved for their respective calls
    expect(bot.setUserVoiceChannel).toHaveBeenCalledWith('discordA', expect.any(String));
    expect(bot.setUserVoiceChannel).toHaveBeenCalledWith('discordC', expect.any(String));

    // Both calls should be active
    expect(ucm.activeCalls.has(callIdA)).toBe(true);
    expect(ucm.activeCalls.has(callIdC)).toBe(true);
  });

});
