import CallRequest from '../../src/model/callrequest.js';
import Phone from '../../src/model/phone.js';
import Player from '../../src/model/player.js';

describe('CallRequest - shared receiver matching', () => {
  test('shared phone receiver matches subscriber phones via discord id', () => {
    const shared = new Phone('shared', 'Shared', Phone.TYPES.FIXED);
    shared.setShared(true);
    shared.subscribe('adminA');

    const adminPhone = new Phone('a1', 'AdminA', Phone.TYPES.MOBILE);
    adminPhone.setPlayer(new Player(null, 'adminA', null));

    const sender = new Phone('s1', 'Sender', Phone.TYPES.MOBILE);

    const call = new CallRequest(sender, shared);

    expect(call.isForPhone(adminPhone)).toBe(true);
  });
});
