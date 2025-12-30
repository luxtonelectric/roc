import CallManager from '../src/callManager.js';
import PhoneManager from '../src/phonemanager.js';
import Player from '../src/model/player.js';
import Phone from '../src/model/phone.js';
import { createIoMock } from './e2e/helpers/ioMock.js';

function makeSimulationLoaderStub() {
  return { loadSimulation: () => null };
}

describe('CallManager - shared phone queue updates', () => {
  test('sends callQueueUpdate to subscribers for shared phone', () => {
    const phoneManager = new PhoneManager(makeSimulationLoaderStub());
    const sharedPhone = phoneManager.generatePhoneForPerson('shared1', 'Shared', Phone.TYPES.FIXED);
    sharedPhone.setShared(true);
    sharedPhone.subscribe('adminA');
    sharedPhone.subscribe('adminB');

    // create admin phones and assign players
    const adminPhoneA = phoneManager.generatePhoneForPerson('a1', 'Admin A', Phone.TYPES.MOBILE);
    const adminPhoneB = phoneManager.generatePhoneForPerson('b1', 'Admin B', Phone.TYPES.MOBILE);
    phoneManager.assignPhone(adminPhoneA, new Player(null, 'adminA', null));
    phoneManager.assignPhone(adminPhoneB, new Player(null, 'adminB', null));

    const ioMock = createIoMock();
    const cm = new CallManager(phoneManager, null, ioMock, null);

    cm.sendCallQueueUpdateToPhones([sharedPhone]);

    const eventsA = ioMock.events.filter(e => e.to === 'adminA' && e.ev === 'callQueueUpdate');
    const eventsB = ioMock.events.filter(e => e.to === 'adminB' && e.ev === 'callQueueUpdate');

    expect(eventsA.length).toBeGreaterThan(0);
    expect(eventsB.length).toBeGreaterThan(0);

    // Events should include phoneId corresponding to the admin's own phone
    expect(eventsA[0].data.phoneId).toBe('a1');
    expect(eventsB[0].data.phoneId).toBe('b1');
  });
});
