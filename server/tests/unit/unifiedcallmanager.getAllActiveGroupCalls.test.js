import { jest } from '@jest/globals';
import UnifiedCallManager from '../../src/UnifiedCallManager.js';
import GroupCallRequest from '../../src/model/groupcallrequest.js';
import CallRequest from '../../src/model/callrequest.js';
import Phone from '../../src/model/phone.js';
import BaseCall from '../../src/model/BaseCall.js';

describe('UnifiedCallManager.getAllActiveGroupCalls', () => {
  test('returns only GroupCallRequest instances even when other calls have group type', () => {
    const phoneManager = {}; // Not used by this test
    const bot = {};
    const ucm = new UnifiedCallManager(phoneManager, bot, null, null);

    const sender = new Phone('p-sender', 'Sender', Phone.TYPES.MOBILE);
    const receiver = new Phone('p-recv', 'Receiver', Phone.TYPES.MOBILE);

    const realGroup = new GroupCallRequest(sender, 'group-1', BaseCall.TYPES.GROUP);
    const fakeGroupLike = new CallRequest(sender, receiver); // P2P call
    // Intentionally change its type to GROUP to simulate malformed entry
    fakeGroupLike.type = BaseCall.TYPES.GROUP;

    // Add both a real GroupCallRequest and a mis-typed CallRequest into requested/active maps
    ucm.requestedCalls.set(realGroup.id, realGroup);
    ucm.requestedCalls.set(fakeGroupLike.id, fakeGroupLike);
    ucm.activeCalls.set(`${fakeGroupLike.id}-active`, fakeGroupLike);

    const groupCalls = ucm.getAllActiveGroupCalls();

    expect(Array.isArray(groupCalls)).toBe(true);
    expect(groupCalls.length).toBe(1);
    expect(groupCalls[0]).toBeInstanceOf(GroupCallRequest);
    expect(groupCalls[0].id).toBe(realGroup.id);
  });

  test('returns empty array when no GroupCallRequest instances are present', () => {
    const ucm = new UnifiedCallManager({}, {}, null, null);
    const sender = new Phone('s1', 'S', Phone.TYPES.MOBILE);
    const cr = new CallRequest(sender, new Phone('r1', 'R', Phone.TYPES.MOBILE));
    cr.type = BaseCall.TYPES.GROUP;
    ucm.requestedCalls.set(cr.id, cr);

    const groups = ucm.getAllActiveGroupCalls();
    expect(groups).toEqual([]);
  });
});
