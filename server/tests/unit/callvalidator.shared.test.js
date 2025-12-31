import { jest } from '@jest/globals';
import CallValidator from '../../src/CallValidator.js';
import BaseCall from '../../src/model/BaseCall.js';

describe('CallValidator shared phone behavior', () => {
  test('allows shared sender when origin admin provided and admin is in voice', async () => {
    const senderPhone = { getId: () => 'shared1', isShared: () => true, getDiscordId: () => null };
    const receiverPhone = { getId: () => 'receiver1', isShared: () => false, getDiscordId: () => 'user1' };
    const phoneManager = { getPhone: (id) => (id === 'shared1' ? senderPhone : id === 'receiver1' ? receiverPhone : null) };

    const bot = {
      getUserVoiceChannel: async (discordId) => {
        if (discordId === 'admin1' || discordId === 'user1') return { channelId: 'vc' };
        return null;
      }
    };

    const validator = new CallValidator(phoneManager, bot);

    const req = {
      senderPhoneId: 'shared1',
      callType: BaseCall.TYPES.P2P,
      callLevel: BaseCall.LEVELS.NORMAL,
      receiver: 'receiver1',
      options: { originAdminDiscordId: 'admin1' }
    };

    await expect(validator.validatePhones(req)).resolves.toBeUndefined();
  });

  test('rejects shared sender when origin admin not provided', async () => {
    const senderPhone = { getId: () => 'shared1', isShared: () => true, getDiscordId: () => null };
    const receiverPhone = { getId: () => 'receiver1', isShared: () => false, getDiscordId: () => 'user1' };
    const phoneManager = { getPhone: (id) => (id === 'shared1' ? senderPhone : id === 'receiver1' ? receiverPhone : null) };
    const bot = { getUserVoiceChannel: async () => ({ channelId: 'vc' }) };

    const validator = new CallValidator(phoneManager, bot);

    const req = {
      senderPhoneId: 'shared1',
      callType: BaseCall.TYPES.P2P,
      callLevel: BaseCall.LEVELS.NORMAL,
      receiver: 'receiver1',
      options: {}
    };

    await expect(validator.validatePhones(req)).rejects.toThrow('Sender phone is shared and origin admin is not specified');
  });

  test('allows shared receiver without discord assignment', async () => {
    const senderPhone = { getId: () => 's1', isShared: () => false, getDiscordId: () => 'user-s' };
    const receiverPhone = { getId: () => 'shared-r', isShared: () => true, getDiscordId: () => null };
    const phoneManager = { getPhone: (id) => (id === 's1' ? senderPhone : id === 'shared-r' ? receiverPhone : null) };
    const bot = { getUserVoiceChannel: async () => ({ channelId: 'vc' }) };

    const validator = new CallValidator(phoneManager, bot);
    const req = {
      senderPhoneId: 's1',
      callType: BaseCall.TYPES.P2P,
      callLevel: BaseCall.LEVELS.NORMAL,
      receiver: 'shared-r',
      options: {}
    };

    await expect(validator.validatePhones(req)).resolves.toBeUndefined();
  });
});
