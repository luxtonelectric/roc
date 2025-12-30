import PhoneManager from '../src/phonemanager.js';
import Phone from '../src/model/phone.js';

function makeLoaderStub() { return { loadSimulation: () => null, getSimulationMetadata: () => [] } }

describe('PhoneManager subscriptions (admin-facing)', () => {
  test('subscribe/unsubscribe and getAdminPhoneList', () => {
    const pm = new PhoneManager(makeLoaderStub());
    const phone = pm.generatePhoneForPerson('shared1', 'Shared Phone', Phone.TYPES.FIXED);
    phone.setShared(true);

    expect(pm.subscribePhone(phone, 'adminA')).toBe(true);
    expect(phone.hasSubscriber('adminA')).toBe(true);

    const adminList = pm.getAdminPhoneList('adminA');
    const entry = adminList.find(p => p.id === 'shared1');
    expect(entry).toBeTruthy();
    expect(entry.isSubscribed).toBe(true);

    expect(pm.unsubscribePhone(phone, 'adminA')).toBe(true);
    expect(phone.hasSubscriber('adminA')).toBe(false);
  });

  test('generatePhoneForPerson accepts shared flag', () => {
    const pm = new PhoneManager(makeLoaderStub());
    const phone = pm.generatePhoneForPerson('s2', 'Shared via API', Phone.TYPES.MOBILE, null, false, true);
    expect(phone.isShared()).toBe(true);
  });
});