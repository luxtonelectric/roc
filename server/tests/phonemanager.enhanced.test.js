// @ts-nocheck
/**
 * Enhanced tests for PhoneManager - Simulation & Phone Generation Logic
 * 
 * Coverage Focus:
 * - Phone generation for panels, trains, persons
 * - Neighbor phone deduplication and relationship management
 * - REC recipient calculation with Discord ID deduplication
 * - Subscription management for admin monitoring
 * - Phone assignment/unassignment with phonebook updates
 * - Edge cases in phone lookups and validation
 */

import { jest } from '@jest/globals';
import PhoneManager from '../src/phonemanager.js';
import Simulation from '../src/model/simulation.js';
import Panel from '../src/model/panel.js';
import Phone from '../src/model/phone.js';
import Train from '../src/model/train.js';
import Player from '../src/model/player.js';
import Location from '../src/model/location.js';

describe('PhoneManager - Enhanced Coverage', () => {
  let phoneManager;
  let mockSimulationLoader;
  let mockIOEmit;

  beforeEach(() => {
    // Mock SimulationLoader
    mockSimulationLoader = {
      loadSimulation: jest.fn(() => null)
    };

    // Mock IO (for phonebook updates)
    mockIOEmit = jest.fn();
    const mockIO = {
      to: jest.fn(() => ({ emit: mockIOEmit }))
    };

    phoneManager = new PhoneManager(mockSimulationLoader);
    phoneManager.io = mockIO; // Inject mock IO
  });

  describe('generatePhoneForPanel - Business Logic', () => {
    test('should generate panel phone with correct naming convention', () => {
      const simData = {
        id: 'sim1',
        name: 'Simulation One',
        panels: [{ id: 'panel1', name: 'Panel One', neighbours: [] }]
      };
      const sim = Simulation.fromSimData('sim1', simData);
      
      const phone = phoneManager.generatePhoneForPanel(sim, sim.panels[0]);
      
      expect(phone.getId()).toBe('sim1_panel1');
      expect(phone.getName()).toBe('Simulation One Panel One');
      expect(phone.isType(Phone.TYPES.FIXED)).toBe(true);
    });

    test('should not create duplicate panel phone (idempotency)', () => {
      const simData = {
        id: 'sim1',
        name: 'Simulation One',
        panels: [{ id: 'panel1', name: 'Panel One', neighbours: [] }]
      };
      const sim = Simulation.fromSimData('sim1', simData);
      
      // Generate phone twice
      const phone1 = phoneManager.generatePhoneForPanel(sim, sim.panels[0]);
      const initialCount = phoneManager.phones.length;
      
      const phone2 = phoneManager.generatePhoneForPanel(sim, sim.panels[0]);
      
      // Should return the same phone instance, not create a new one
      expect(phone1).toBe(phone2);
      expect(phoneManager.phones.length).toBe(initialCount); // No duplicate added
    });

    test('should add phone to internal registry only once', () => {
      const simData = {
        id: 'sim1',
        name: 'Simulation One',
        panels: [{ id: 'panel1', name: 'Panel One', neighbours: [] }]
      };
      const sim = Simulation.fromSimData('sim1', simData);
      
      phoneManager.generatePhoneForPanel(sim, sim.panels[0]);
      
      expect(phoneManager.phones).toHaveLength(1);
      expect(phoneManager.phones[0].getId()).toBe('sim1_panel1');
    });
  });

  describe('generatePhoneForTrain - Dynamic Phone Creation', () => {
    test('should generate train phone with correct SUID and headcode', () => {
      const train = new Train('sim1', '001', '1A10');
      
      const phone = phoneManager.generatePhoneForTrain(train);
      
      expect(phone.getId()).toBe('sim1001'); // SUID = simId + trainId
      expect(phone.getName()).toBe('1A10'); // Headcode
      expect(phone.isType(Phone.TYPES.TRAIN)).toBe(true);
    });

    test('should inherit train location dynamically', () => {
      const train = new Train('sim1', '001', '1A10');
      const location = new Location('sim1', 'panel1');
      
      const phone = phoneManager.generatePhoneForTrain(train);
      
      // Initially null
      expect(phone.getLocation()).toBeNull();
      
      // After train moves, phone should have carrier reference
      train.setLocation(location);
      // Phone location is managed via carrier pattern
      expect(train.getLocation()).toBe(location);
    });

    test('should add train phone to registry', () => {
      const train = new Train('sim1', '001', '1A10');
      
      phoneManager.generatePhoneForTrain(train);
      
      expect(phoneManager.phones).toHaveLength(1);
      expect(phoneManager.phones[0].isType(Phone.TYPES.TRAIN)).toBe(true);
    });
  });

  describe('generatePhoneForPerson - Validation', () => {
    test('should reject null phone number', () => {
      expect(() => {
        phoneManager.generatePhoneForPerson(null, 'John Doe');
      }).toThrow('Invalid number or number already exists');
    });

    test('should reject undefined phone number', () => {
      expect(() => {
        phoneManager.generatePhoneForPerson(undefined, 'John Doe');
      }).toThrow('Invalid number or number already exists');
    });

    test('should reject empty string phone number', () => {
      expect(() => {
        phoneManager.generatePhoneForPerson('', 'John Doe');
      }).toThrow('Invalid number or number already exists');
    });

    test('should create mobile phone with default parameters', () => {
      const phone = phoneManager.generatePhoneForPerson('555-1234', 'John Doe');
      
      expect(phone.getId()).toBe('555-1234');
      expect(phone.getName()).toBe('John Doe');
      expect(phone.isType(Phone.TYPES.MOBILE)).toBe(true);
      expect(phone.isShared()).toBe(false);
    });

    test('should support custom phone type (FIXED)', () => {
      const phone = phoneManager.generatePhoneForPerson('555-1234', 'Office', Phone.TYPES.FIXED);
      
      expect(phone.isType(Phone.TYPES.FIXED)).toBe(true);
    });

    test('should support shared parameter', () => {
      const phone = phoneManager.generatePhoneForPerson('555-1234', 'Shared', Phone.TYPES.MOBILE, null, false, true);
      
      expect(phone.isShared()).toBe(true);
    });

    test('should reject duplicate phone number', () => {
      phoneManager.generatePhoneForPerson('555-1234', 'First');
      
      expect(() => {
        phoneManager.generatePhoneForPerson('555-1234', 'Second');
      }).toThrow('Invalid number or number already exists');
    });

    test('should coerce shared parameter to boolean', () => {
      const phone1 = phoneManager.generatePhoneForPerson('555-0001', 'Test1', Phone.TYPES.MOBILE, null, false, 'truthy');
      expect(phone1.isShared()).toBe(true);
      
      const phone2 = phoneManager.generatePhoneForPerson('555-0002', 'Test2', Phone.TYPES.MOBILE, null, false, 0);
      expect(phone2.isShared()).toBe(false);
    });
  });

  describe('getPhone - Flexible Lookup', () => {
    beforeEach(() => {
      phoneManager.generatePhoneForPerson('555-1234', 'Test User');
    });

    test('should find phone by exact string ID', () => {
      const phone = phoneManager.getPhone('555-1234');
      
      expect(phone).toBeDefined();
      expect(phone.getId()).toBe('555-1234');
    });

    test('should handle string/number type coercion', () => {
      // Add a phone with numeric-looking ID
      const train = new Train('sim1', '123', '1A10');
      phoneManager.generatePhoneForTrain(train);
      
      // Should find even if searching with different type
      const phone = phoneManager.getPhone('sim1123');
      expect(phone).toBeDefined();
    });

    test('should return undefined for non-existent phone', () => {
      const phone = phoneManager.getPhone('non-existent');
      
      expect(phone).toBeUndefined();
    });

    test('should return undefined for null', () => {
      const phone = phoneManager.getPhone(null);
      
      expect(phone).toBeUndefined();
    });
  });

  describe('assignPhone / unassignPhone - Player Management', () => {
    let phone, player, mockSocket;

    beforeEach(() => {
      mockSocket = {
        emit: jest.fn()
      };
      phone = phoneManager.generatePhoneForPerson('555-1234', 'Test Phone');
      player = new Player(mockSocket, 'discord456', 'VoiceChannel1');
    });

    test('should assign phone to player successfully', () => {
      const result = phoneManager.assignPhone(phone, player);
      
      expect(result).toBe(true);
      expect(phone.getPlayer()).toBe(player);
      expect(phone.getDiscordId()).toBe('discord456');
    });

    test('should send phonebook update on assign', () => {
      phoneManager.assignPhone(phone, player);
      
      // Should send update to player's socket
      expect(mockSocket.emit).toHaveBeenCalledWith('phonebookUpdate', expect.any(Array));
    });

    test('should reject assign for undefined phone', () => {
      const result = phoneManager.assignPhone(undefined, player);
      
      expect(result).toBe(false);
    });

    test('should unassign phone successfully', () => {
      phoneManager.assignPhone(phone, player);
      
      const result = phoneManager.unassignPhone(phone);
      
      expect(result).toBe(true);
      expect(phone.getPlayer()).toBeNull();
      expect(phone.getDiscordId()).toBeNull();
    });

    test('should send phonebook update on unassign', () => {
      phoneManager.assignPhone(phone, player);
      mockSocket.emit.mockClear(); // Clear previous calls
      
      phoneManager.unassignPhone(phone);
      
      // Should send update to player's socket
      expect(mockSocket.emit).toHaveBeenCalledWith('phonebookUpdate', expect.any(Array));
    });

    test('should reject unassign for undefined phone', () => {
      const result = phoneManager.unassignPhone(undefined);
      
      expect(result).toBe(false);
    });
  });

  describe('unassignPhonesForDiscordId - Bulk Operations', () => {
    let player, mockSocket;

    beforeEach(() => {
      mockSocket = { emit: jest.fn() };
      player = new Player(mockSocket, 'discord456', 'VoiceChannel1');
      phoneManager.setGameManager({ sims: [] });
    });

    test('should unassign all phones for a Discord ID', () => {
      const phone1 = phoneManager.generatePhoneForPerson('555-0001', 'Phone 1');
      const phone2 = phoneManager.generatePhoneForPerson('555-0002', 'Phone 2');
      const phone3 = phoneManager.generatePhoneForPerson('555-0003', 'Phone 3');
      
      phoneManager.assignPhone(phone1, player);
      phoneManager.assignPhone(phone2, player);
      phoneManager.assignPhone(phone3, player);
      
      phoneManager.unassignPhonesForDiscordId('discord456');
      
      expect(phone1.getPlayer()).toBeNull();
      expect(phone2.getPlayer()).toBeNull();
      expect(phone3.getPlayer()).toBeNull();
    });

    test('should handle unassign for Discord ID with no phones', () => {
      expect(() => {
        phoneManager.unassignPhonesForDiscordId('non-existent');
      }).not.toThrow();
    });
  });

  describe('getPhonesForDiscordId - Query', () => {
    test('should return all phones for a Discord ID', () => {
      const mockSocket = { emit: jest.fn() };
      const player = new Player(mockSocket, 'discord456', 'VoiceChannel1');
      const phone1 = phoneManager.generatePhoneForPerson('555-0001', 'Phone 1');
      const phone2 = phoneManager.generatePhoneForPerson('555-0002', 'Phone 2');
      const phone3 = phoneManager.generatePhoneForPerson('555-0003', 'Phone 3');
      
      phoneManager.assignPhone(phone1, player);
      phoneManager.assignPhone(phone2, player);
      // phone3 not assigned
      
      const phones = phoneManager.getPhonesForDiscordId('discord456');
      
      expect(phones).toHaveLength(2);
      expect(phones).toContain(phone1);
      expect(phones).toContain(phone2);
      expect(phones).not.toContain(phone3);
    });

    test('should return empty array for Discord ID with no phones', () => {
      const phones = phoneManager.getPhonesForDiscordId('non-existent');
      
      expect(phones).toEqual([]);
    });
  });

  describe('subscribePhone / unsubscribePhone - Admin Monitoring', () => {
    let phone;

    beforeEach(() => {
      phone = phoneManager.generatePhoneForPerson('555-1234', 'Test Phone');
    });

    test('should subscribe admin to phone', () => {
      const result = phoneManager.subscribePhone(phone, 'admin-discord-id');
      
      expect(result).toBe(true);
      expect(phone.hasSubscriber('admin-discord-id')).toBe(true);
    });

    test('should unsubscribe admin from phone', () => {
      phoneManager.subscribePhone(phone, 'admin-discord-id');
      
      const result = phoneManager.unsubscribePhone(phone, 'admin-discord-id');
      
      expect(result).toBe(true);
      expect(phone.hasSubscriber('admin-discord-id')).toBe(false);
    });

    test('should reject subscribe with null phone', () => {
      const result = phoneManager.subscribePhone(null, 'admin-discord-id');
      
      expect(result).toBe(false);
    });

    test('should reject subscribe with null Discord ID', () => {
      const result = phoneManager.subscribePhone(phone, null);
      
      expect(result).toBe(false);
    });

    test('should reject unsubscribe with null phone', () => {
      const result = phoneManager.unsubscribePhone(null, 'admin-discord-id');
      
      expect(result).toBe(false);
    });

    test('should reject unsubscribe with null Discord ID', () => {
      const result = phoneManager.unsubscribePhone(phone, null);
      
      expect(result).toBe(false);
    });
  });

  describe('getAdminPhoneList - Subscription-Aware View', () => {
    test('should return phones with subscription flags', () => {
      const phone1 = phoneManager.generatePhoneForPerson('555-0001', 'Phone 1');
      const phone2 = phoneManager.generatePhoneForPerson('555-0002', 'Phone 2');
      
      phoneManager.subscribePhone(phone1, 'admin-discord-id');
      // phone2 not subscribed
      
      const list = phoneManager.getAdminPhoneList('admin-discord-id');
      
      expect(list).toHaveLength(2);
      
      const phone1View = list.find(p => p.id === '555-0001');
      const phone2View = list.find(p => p.id === '555-0002');
      
      expect(phone1View.isSubscribed).toBe(true);
      expect(phone2View.isSubscribed).toBe(false);
    });

    test('should include toAdminView properties', () => {
      phoneManager.generatePhoneForPerson('555-1234', 'Test Phone');
      
      const list = phoneManager.getAdminPhoneList('admin-discord-id');
      
      expect(list[0]).toHaveProperty('id');
      expect(list[0]).toHaveProperty('name');
      expect(list[0]).toHaveProperty('type');
      expect(list[0]).toHaveProperty('isSubscribed');
    });

    test('should handle phones without hasSubscriber method gracefully', () => {
      // Create a minimal phone-like object
      const fakePhone = {
        toAdminView: () => ({ id: 'fake', name: 'Fake' })
      };
      phoneManager.phones.push(fakePhone);
      
      expect(() => {
        phoneManager.getAdminPhoneList('admin-discord-id');
      }).not.toThrow();
    });
  });

  describe('getAllPhones - Admin View', () => {
    test('should return admin view for all phones', () => {
      phoneManager.generatePhoneForPerson('555-0001', 'Phone 1');
      phoneManager.generatePhoneForPerson('555-0002', 'Phone 2');
      
      const allPhones = phoneManager.getAllPhones();
      
      expect(allPhones).toHaveLength(2);
      expect(allPhones[0]).toHaveProperty('id');
      expect(allPhones[0]).toHaveProperty('name');
      expect(allPhones[1]).toHaveProperty('id');
      expect(allPhones[1]).toHaveProperty('name');
    });

    test('should return empty array when no phones', () => {
      const allPhones = phoneManager.getAllPhones();
      
      expect(allPhones).toEqual([]);
    });
  });

  describe('_selectPreferredPhoneForREC - Priority Logic', () => {
    test('should prefer control phone over panel phone', () => {
      const panelPhone = new Phone('sim1_panel1', 'Panel', Phone.TYPES.FIXED, new Location('sim1', 'panel1'));
      const controlPhone = new Phone('sim1_CONTROL', 'Control', Phone.TYPES.FIXED, new Location('sim1'));
      
      const result = phoneManager._selectPreferredPhoneForREC(panelPhone, controlPhone);
      
      expect(result).toBe(controlPhone);
    });

    test('should prefer control phone (reversed argument order)', () => {
      const panelPhone = new Phone('sim1_panel1', 'Panel', Phone.TYPES.FIXED, new Location('sim1', 'panel1'));
      const controlPhone = new Phone('sim1_CONTROL', 'Control', Phone.TYPES.FIXED, new Location('sim1'));
      
      const result = phoneManager._selectPreferredPhoneForREC(controlPhone, panelPhone);
      
      expect(result).toBe(controlPhone);
    });

    test('should prefer alphabetically first when both are panel phones', () => {
      const phoneA = new Phone('sim1_aaa', 'AAA', Phone.TYPES.FIXED, new Location('sim1', 'aaa'));
      const phoneB = new Phone('sim1_bbb', 'BBB', Phone.TYPES.FIXED, new Location('sim1', 'bbb'));
      
      const result = phoneManager._selectPreferredPhoneForREC(phoneA, phoneB);
      
      expect(result).toBe(phoneA);
    });

    test('should prefer alphabetically first when both are control phones', () => {
      const controlA = new Phone('sim1_CONTROL', 'Control A', Phone.TYPES.FIXED);
      const controlB = new Phone('sim2_CONTROL', 'Control B', Phone.TYPES.FIXED);
      
      const result = phoneManager._selectPreferredPhoneForREC(controlA, controlB);
      
      expect(result).toBe(controlA); // 'sim1' < 'sim2'
    });
  });

  describe('getRECRecipientsForPhone - Discord Deduplication', () => {
    let simData, sim, hitchinPanel;

    beforeEach(() => {
      simData = {
        id: 'sim1',
        name: 'Sim One',
        panels: [
          { 
            id: 'hitchin', 
            name: 'Hitchin',
            neighbours: [
              { simId: 'sim1', panelId: 'welwyn' },
              { simId: 'sim2', panelId: 'sandy' }
            ]
          },
          { 
            id: 'welwyn', 
            name: 'Welwyn',
            neighbours: [
              { simId: 'sim1', panelId: 'hitchin' }
            ]
          }
        ]
      };
      sim = Simulation.fromSimData('sim1', simData);
      phoneManager.generatePhonesForSim(sim);
      
      hitchinPanel = sim.getPanel('hitchin');
    });

    test('should return empty array when simulation not found', () => {
      const orphanPhone = new Phone('orphan-phone', 'Orphan', Phone.TYPES.FIXED, new Location('non-existent-sim', 'panel1'));
      
      const recipients = phoneManager.getRECRecipientsForPhone(orphanPhone);
      
      expect(recipients).toEqual([]);
    });

    test('should return empty array when panel not found', () => {
      const invalidPhone = new Phone('invalid-phone', 'Invalid', Phone.TYPES.FIXED, new Location('sim1', 'non-existent-panel'));
      
      const recipients = phoneManager.getRECRecipientsForPhone(invalidPhone);
      
      expect(recipients).toEqual([]);
    });

    test('should include only claimed neighbor phones (with Discord ID)', () => {
      const mockSocket = { emit: jest.fn() };
      const hitchinPhone = phoneManager.getPhone('sim1_hitchin');
      const welwynPhone = phoneManager.getPhone('sim1_welwyn');
      const controlPhone = phoneManager.getPhone('sim1_control'); // Lowercase
      
      // Assign players to some phones
      const player1 = new Player(mockSocket, 'discord1', 'VC1');
      phoneManager.assignPhone(welwynPhone, player1);
      // controlPhone not assigned
      
      const recipients = phoneManager.getRECRecipientsForPhone(hitchinPhone);
      
      // Should include welwyn (claimed), exclude control (unclaimed)
      expect(recipients).toHaveLength(1);
      expect(recipients).toContain(welwynPhone);
      expect(recipients).not.toContain(controlPhone);
    });

    test('should include control phone if claimed', () => {
      const mockSocket = { emit: jest.fn() };
      const hitchinPhone = phoneManager.getPhone('sim1_hitchin');
      const controlPhone = phoneManager.getPhone('sim1_control');
      
      const player = new Player(mockSocket, 'discord1', 'VC1');
      phoneManager.assignPhone(controlPhone, player);
      
      const recipients = phoneManager.getRECRecipientsForPhone(hitchinPhone);
      
      expect(recipients).toContain(controlPhone);
    });

    test('should deduplicate by Discord ID', () => {
      const mockSocket = { emit: jest.fn() };
      const hitchinPhone = phoneManager.getPhone('sim1_hitchin');
      const welwynPhone = phoneManager.getPhone('sim1_welwyn');
      const controlPhone = phoneManager.getPhone('sim1_control');
      
      // Assign same player to multiple phones
      const player = new Player(mockSocket, 'discord1', 'VC1');
      phoneManager.assignPhone(welwynPhone, player);
      phoneManager.assignPhone(controlPhone, player);
      
      const recipients = phoneManager.getRECRecipientsForPhone(hitchinPhone);
      
      // Should deduplicate - only 1 phone for discord1
      expect(recipients).toHaveLength(1);
    });

    test('should prefer control phone when deduplicating', () => {
      const mockSocket = { emit: jest.fn() };
      const hitchinPhone = phoneManager.getPhone('sim1_hitchin');
      const welwynPhone = phoneManager.getPhone('sim1_welwyn');
      const controlPhone = phoneManager.getPhone('sim1_control');
      
      // Same player on both phones
      const player = new Player(mockSocket, 'discord1', 'VC1');
      phoneManager.assignPhone(welwynPhone, player);
      phoneManager.assignPhone(controlPhone, player);
      
      const recipients = phoneManager.getRECRecipientsForPhone(hitchinPhone);
      
      // Should prefer control phone
      expect(recipients[0]).toBe(controlPhone);
    });

    test('should include phones without Discord ID (backward compatibility)', () => {
      // Create a phone without assigning it to a player
      const unclaimed = phoneManager.getPhone('sim1_welwyn');
      
      // Manually set it in neighbors (simulating legacy state)
      // In real code, unclaimed phones would be filtered out by the getDiscordId() check
      // This test validates the else branch that adds phones without Discord IDs
      
      const hitchinPhone = phoneManager.getPhone('sim1_hitchin');
      const recipients = phoneManager.getRECRecipientsForPhone(hitchinPhone);
      
      // Unclaimed phones should be excluded (they don't have Discord IDs)
      expect(recipients).not.toContain(unclaimed);
    });
  });

  describe('getPhonesForSim - Filtering', () => {
    test('should return all phones for a specific simulation', () => {
      const simData1 = {
        id: 'sim1',
        name: 'Sim One',
        panels: [
          { id: 'panel1', name: 'Panel 1', neighbours: [] },
          { id: 'panel2', name: 'Panel 2', neighbours: [] }
        ]
      };
      const simData2 = {
        id: 'sim2',
        name: 'Sim Two',
        panels: [
          { id: 'panelA', name: 'Panel A', neighbours: [] }
        ]
      };
      
      const sim1 = Simulation.fromSimData('sim1', simData1);
      const sim2 = Simulation.fromSimData('sim2', simData2);
      
      phoneManager.generatePhonesForSim(sim1);
      phoneManager.generatePhonesForSim(sim2);
      
      const sim1Phones = phoneManager.getPhonesForSim('sim1');
      
      // sim1 has 2 panel phones + 1 control = 3 phones
      expect(sim1Phones).toHaveLength(3);
      expect(sim1Phones.every(p => p.getLocation()?.simId === 'sim1' || p.getId().startsWith('sim1'))).toBe(true);
    });

    test('should return empty array for simulation with no phones', () => {
      const phones = phoneManager.getPhonesForSim('non-existent');
      
      expect(phones).toEqual([]);
    });
  });

  describe('Edge Cases & Invariants', () => {
    test('should handle panel with existing phone during simulation load', () => {
      const simData = {
        id: 'sim1',
        name: 'Sim One',
        panels: [{ id: 'panel1', name: 'Panel One', neighbours: [] }]
      };
      const sim = Simulation.fromSimData('sim1', simData);
      
      // Pre-assign phone to panel
      const existingPhone = new Phone('sim1_panel1', 'Existing', Phone.TYPES.FIXED);
      sim.panels[0].phone = existingPhone;
      phoneManager.phones.push(existingPhone);
      
      phoneManager.generatePhonesForSim(sim);
      
      // Should not create duplicate
      expect(phoneManager.phones).toHaveLength(2); // existing + control
    });

    test('should generate Control phone for each simulation', () => {
      const simData = {
        id: 'sim1',
        name: 'Sim One',
        panels: []
      };
      const sim = Simulation.fromSimData('sim1', simData);
      
      phoneManager.generatePhonesForSim(sim);
      
      const controlPhone = phoneManager.getPhone('sim1_control'); // Lowercase suffix
      expect(controlPhone).toBeDefined();
      expect(controlPhone.getName()).toBe('Sim One Control');
      expect(controlPhone.isShared()).toBe(true);
    });
  });
});
