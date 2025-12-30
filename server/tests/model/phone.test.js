import Player from '../../src/model/player';
import Phone from '../../src/model/phone';
import Location from '../../src/model/location';

test('getId', () => {
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  expect(phone.getId()).toBe('id');
})

test('getDiscordId', () => {
  const player = new Player(null,'discordID','');
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  phone.setPlayer(player);
  
  const phoneNoPlayer = new Phone('id','name',Phone.TYPES.FIXED);
  expect(phone.getDiscordId()).toBe('discordID');
  expect(phoneNoPlayer.getDiscordId()).toBe(null);
})

test('check isType',() => {
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  expect(phone.isType(Phone.TYPES.FIXED)).toBe(true)
  expect(phone.isType(Phone.TYPES.MOBILE)).toBe(false)
  expect(phone.isType(Phone.TYPES.TRAIN)).toBe(false)
  expect(phone.isType('random string')).toBe(false)
})

test('check phone location', () => {
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  const location = new Location('simID','panelId')
  phone.setLocation(location)
  expect(phone.getLocation()).toBe(location);
})

// New tests for shared/subscribable phones

test('shared flag default and subscription methods', () => {
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  // default not shared
  expect(typeof phone.isShared).toBe('function');
  expect(phone.isShared()).toBe(false);

  phone.setShared(true);
  expect(phone.isShared()).toBe(true);

  // subscribe/unsubscribe
  phone.subscribe('adminA');
  phone.subscribe('adminB');
  expect(phone.getSubscribers().length).toBe(2);
  expect(phone.hasSubscriber('adminA')).toBe(true);
  expect(phone.hasSubscriber('adminB')).toBe(true);

  phone.unsubscribe('adminA');
  expect(phone.hasSubscriber('adminA')).toBe(false);
  expect(phone.getSubscribers().length).toBe(1);
});

test('toAdminView includes shared and subscriberCount', () => {
  const phone = new Phone('id','name',Phone.TYPES.FIXED);
  phone.setShared(true);
  phone.subscribe('adminA');
  const view = phone.toAdminView();
  expect(view.shared).toBe(true);
  expect(view.subscriberCount).toBe(1);
});