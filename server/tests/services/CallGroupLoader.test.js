import { jest } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import CallGroupLoader from '../../src/services/CallGroupLoader.js';
import CallGroup from '../../src/model/CallGroup.js';

// Mock console to suppress logs
const originalConsole = { ...console };
beforeAll(() => {
  console.log = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.log = originalConsole.log;
  console.warn = originalConsole.warn;
  console.error = originalConsole.error;
});

describe('CallGroupLoader', () => {
  let existsSyncSpy;
  let readFileSyncSpy;
  let readdirSyncSpy;
  let writeFileSyncSpy;
  let mkdirSyncSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create spies on fs methods
    existsSyncSpy = jest.spyOn(fs, 'existsSync');
    readFileSyncSpy = jest.spyOn(fs, 'readFileSync');
    readdirSyncSpy = jest.spyOn(fs, 'readdirSync');
    writeFileSyncSpy = jest.spyOn(fs, 'writeFileSync');
    mkdirSyncSpy = jest.spyOn(fs, 'mkdirSync');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor', () => {
    test('should use provided config path', () => {
      const loader = new CallGroupLoader('/custom/path');
      
      expect(loader.configPath).toBe('/custom/path');
    });

    test('should use default path when none provided', () => {
      const loader = new CallGroupLoader();
      
      expect(loader.configPath).toBe('./callgroups');
    });

    test('should initialize empty loadedConfigs map', () => {
      const loader = new CallGroupLoader();
      
      expect(loader.loadedConfigs).toBeInstanceOf(Map);
      expect(loader.loadedConfigs.size).toBe(0);
    });
  });

  describe('loadConfig - Happy Path', () => {
    test('should load valid configuration from file', () => {
      const mockConfig = {
        version: '1.0',
        groups: [
          { id: 'group1', name: 'Test Group', type: 'group', simId: 'sim1' }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader('/test/path');
      const result = loader.loadConfig('default');

      expect(result).toEqual(mockConfig);
      expect(fs.existsSync).toHaveBeenCalledWith(path.join('/test/path', 'default.json'));
      expect(fs.readFileSync).toHaveBeenCalledWith(path.join('/test/path', 'default.json'), 'utf8');
    });

    test('should cache loaded configuration', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      loader.loadConfig('test');

      expect(loader.loadedConfigs.get('test')).toEqual(mockConfig);
    });
  });

  describe('loadConfig - Error Handling', () => {
    test('should return null when file does not exist', () => {
      fs.existsSync.mockReturnValue(false);

      const loader = new CallGroupLoader();
      const result = loader.loadConfig('missing');

      expect(result).toBeNull();
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('config file not found'));
    });

    test('should return null when JSON parse fails', () => {
      existsSyncSpy.mockReturnValue(true);
      readFileSyncSpy.mockReturnValue('{ invalid json }');

      const loader = new CallGroupLoader();
      const result = loader.loadConfig('broken');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Error loading'), expect.any(Error));
    });

    test('should return null when file read throws error', () => {
      existsSyncSpy.mockReturnValue(true);
      readFileSyncSpy.mockImplementation(() => {
        throw new Error('Read permission denied');
      });

      const loader = new CallGroupLoader();
      const result = loader.loadConfig('unreadable');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('getAvailableConfigs', () => {
    test('should return list of JSON config files', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['default.json', 'custom.json', 'readme.txt', 'test.json']);

      const loader = new CallGroupLoader();
      const configs = loader.getAvailableConfigs();

      expect(configs).toEqual(['default', 'custom', 'test']);
    });

    test('should return empty array when directory does not exist', () => {
      fs.existsSync.mockReturnValue(false);

      const loader = new CallGroupLoader();
      const configs = loader.getAvailableConfigs();

      expect(configs).toEqual([]);
    });

    test('should return empty array on read error', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockImplementation(() => {
        throw new Error('Read directory error');
      });

      const loader = new CallGroupLoader();
      const configs = loader.getAvailableConfigs();

      expect(configs).toEqual([]);
      expect(console.error).toHaveBeenCalled();
    });

    test('should filter non-JSON files', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['default.json', 'backup~', '.hidden', 'config.yaml']);

      const loader = new CallGroupLoader();
      const configs = loader.getAvailableConfigs();

      expect(configs).toEqual(['default']);
    });
  });

  describe('loadDefaultConfig', () => {
    test('should load "default" configuration', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const result = loader.loadDefaultConfig();

      expect(result).toEqual(mockConfig);
      expect(fs.readFileSync).toHaveBeenCalledWith(expect.stringContaining('default.json'), 'utf8');
    });
  });

  describe('createCallGroupsForSim - Explicit Members', () => {
    test('should create CallGroup with explicit phone ID members', () => {
      const mockConfig = {
        groups: [
          {
            id: 'group1',
            name: 'Test Group',
            type: 'group',
            simId: 'sim1',
            members: ['phone1', 'phone2']
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'phone2', getName: () => 'Phone 2', toSimple: () => ({ type: 'control' }) },
        { getId: () => 'phone3', getName: () => 'Phone 3', toSimple: () => ({ type: 'signal' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups).toHaveLength(1);
      expect(groups[0]).toBeInstanceOf(CallGroup);
      expect(groups[0].id).toBe('sim1_group1');
      expect(groups[0].name).toBe('Test Group');
      expect(groups[0].members).toHaveLength(2);
      expect(groups[0].members[0].id).toBe('phone1');
      expect(groups[0].members[1].id).toBe('phone2');
    });

    test('should handle inline member definitions', () => {
      const mockConfig = {
        groups: [
          {
            id: 'group1',
            name: 'Test Group',
            type: 'group',
            simId: 'sim1',
            members: [
              { id: 'virtual1', name: 'Virtual Phone', type: 'virtual', status: 'available' }
            ]
          }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', []);

      expect(groups).toHaveLength(1);
      expect(groups[0].members[0]).toEqual({
        id: 'virtual1',
        name: 'Virtual Phone',
        type: 'virtual',
        status: 'available'
      });
    });

    test('should use defaults for inline members with missing fields', () => {
      const mockConfig = {
        groups: [
          {
            id: 'group1',
            name: 'Test',
            type: 'group',
            simId: 'sim1',
            members: [
              { id: 'minimal' } // Only ID provided
            ]
          }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', []);

      expect(groups[0].members[0]).toEqual({
        id: 'minimal',
        name: 'Unknown',
        type: 'unknown',
        status: 'available'
      });
    });
  });

  describe('createCallGroupsForSim - Auto-Members Pattern Matching', () => {
    test('should auto-populate members matching pattern', () => {
      const mockConfig = {
        groups: [
          {
            id: 'panels',
            name: 'All Panels',
            type: 'group',
            simId: 'sim1',
            autoMembers: { pattern: 'panel_*' }
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'panel_a', getName: () => 'Panel A', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'panel_b', getName: () => 'Panel B', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'control_1', getName: () => 'Control', toSimple: () => ({ type: 'control' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups[0].members).toHaveLength(2);
      expect(groups[0].members.map(m => m.id)).toEqual(['panel_a', 'panel_b']);
    });

    test('should include all phones when pattern is wildcard', () => {
      const mockConfig = {
        groups: [
          {
            id: 'all',
            name: 'All Phones',
            type: 'REC',
            simId: '*',
            autoMembers: { pattern: '*' }
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'phone2', getName: () => 'Phone 2', toSimple: () => ({ type: 'control' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups[0].members).toHaveLength(2);
    });

    test('should limit members to maxMembers', () => {
      const mockConfig = {
        groups: [
          {
            id: 'limited',
            name: 'Limited Group',
            type: 'group',
            simId: 'sim1',
            autoMembers: { pattern: '*', maxMembers: 2 }
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'phone2', getName: () => 'Phone 2', toSimple: () => ({ type: 'control' }) },
        { getId: () => 'phone3', getName: () => 'Phone 3', toSimple: () => ({ type: 'signal' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups[0].members).toHaveLength(2);
      expect(groups[0].members.map(m => m.id)).toEqual(['phone1', 'phone2']);
    });

    test('should handle empty autoMembers gracefully', () => {
      const mockConfig = {
        groups: [
          {
            id: 'empty',
            name: 'Empty Auto',
            type: 'group',
            simId: 'sim1',
            autoMembers: {} // No pattern/maxMembers
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups[0].members).toHaveLength(1); // No pattern = all phones
    });
  });

  describe('createCallGroupsForSim - SimID Filtering', () => {
    test('should only create groups matching simId', () => {
      const mockConfig = {
        groups: [
          { id: 'group1', name: 'Sim1 Group', type: 'group', simId: 'sim1', members: [] },
          { id: 'group2', name: 'Sim2 Group', type: 'group', simId: 'sim2', members: [] }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', []);

      expect(groups).toHaveLength(1);
      expect(groups[0].name).toBe('Sim1 Group');
    });

    test('should include wildcard groups for any simId', () => {
      const mockConfig = {
        groups: [
          { id: 'global', name: 'Global Group', type: 'REC', simId: '*', members: [] },
          { id: 'specific', name: 'Sim1 Only', type: 'group', simId: 'sim1', members: [] }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groupsSim1 = loader.createCallGroupsForSim('test', 'sim1', []);
      const groupsSim2 = loader.createCallGroupsForSim('test', 'sim2', []);

      expect(groupsSim1).toHaveLength(2); // Global + specific
      expect(groupsSim2).toHaveLength(1); // Only global
    });
  });

  describe('createCallGroupsForSim - Edge Cases', () => {
    test('should return empty array when config not found', () => {
      fs.existsSync.mockReturnValue(false);

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('missing', 'sim1', []);

      expect(groups).toEqual([]);
    });

    test('should return empty array when config has no groups property', () => {
      const mockConfig = { version: '1.0' }; // No groups

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', []);

      expect(groups).toEqual([]);
    });

    test('should use cached config if already loaded', () => {
      const mockConfig = { groups: [{ id: 'g1', name: 'Test', type: 'group', simId: 'sim1', members: [] }] };

      const loader = new CallGroupLoader();
      loader.loadedConfigs.set('cached', mockConfig);

      const groups = loader.createCallGroupsForSim('cached', 'sim1', []);

      expect(groups).toHaveLength(1);
      expect(fs.readFileSync).not.toHaveBeenCalled(); // Used cache
    });

    test('should handle missing phone in explicit members gracefully', () => {
      const mockConfig = {
        groups: [
          {
            id: 'group1',
            name: 'Test',
            type: 'group',
            simId: 'sim1',
            members: ['phone1', 'nonexistent', 'phone2']
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) },
        { getId: () => 'phone2', getName: () => 'Phone 2', toSimple: () => ({ type: 'control' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      expect(groups[0].members).toHaveLength(2); // Skipped nonexistent
      expect(groups[0].members.map(m => m.id)).toEqual(['phone1', 'phone2']);
    });
  });

  describe('saveConfig - Happy Path', () => {
    test('should save configuration to file', () => {
      const mockConfig = {
        version: '1.0',
        groups: [{ id: 'g1', name: 'Test', type: 'group', simId: 'sim1' }]
      };

      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockImplementation(() => {});

      const loader = new CallGroupLoader('/test/path');
      const result = loader.saveConfig('test', mockConfig);

      expect(result).toBe(true);
      expect(fs.writeFileSync).toHaveBeenCalledWith(
        path.join('/test/path', 'test.json'),
        JSON.stringify(mockConfig, null, 2)
      );
    });

    test('should cache saved configuration', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockImplementation(() => {});

      const loader = new CallGroupLoader();
      loader.saveConfig('test', mockConfig);

      expect(loader.loadedConfigs.get('test')).toEqual(mockConfig);
    });

    test('should create directory if it does not exist', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(false);
      fs.mkdirSync.mockImplementation(() => {});
      fs.writeFileSync.mockImplementation(() => {});

      const loader = new CallGroupLoader('/new/path');
      loader.saveConfig('test', mockConfig);

      expect(fs.mkdirSync).toHaveBeenCalledWith('/new/path', { recursive: true });
    });
  });

  describe('saveConfig - Error Handling', () => {
    test('should return false on write error', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockImplementation(() => {
        throw new Error('Write permission denied');
      });

      const loader = new CallGroupLoader();
      const result = loader.saveConfig('test', mockConfig);

      expect(result).toBe(false);
      expect(console.error).toHaveBeenCalled();
    });

    test('should return false when directory creation fails', () => {
      const mockConfig = { version: '1.0', groups: [] };

      fs.existsSync.mockReturnValue(false);
      fs.mkdirSync.mockImplementation(() => {
        throw new Error('Cannot create directory');
      });

      const loader = new CallGroupLoader();
      const result = loader.saveConfig('test', mockConfig);

      expect(result).toBe(false);
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('Invariants & Business Rules', () => {
    test('INVARIANT: GroupID should always be prefixed with simId', () => {
      const mockConfig = {
        groups: [
          { id: 'emergency', name: 'Emergency', type: 'REC', simId: 'saltley', members: [] }
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'saltley', []);

      expect(groups[0].id).toBe('saltley_emergency');
      expect(groups[0].id).toContain(groups[0].simId);
    });

    test('RULE: Auto-members should always have "available" status', () => {
      const mockConfig = {
        groups: [
          {
            id: 'auto',
            name: 'Auto Group',
            type: 'group',
            simId: 'sim1',
            autoMembers: { pattern: '*' }
          }
        ]
      };

      const mockPhones = [
        { getId: () => 'phone1', getName: () => 'Phone 1', toSimple: () => ({ type: 'panel' }) }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', mockPhones);

      groups[0].members.forEach(member => {
        expect(member.status).toBe('available');
      });
    });

    test('RULE: Empty description should default to empty string', () => {
      const mockConfig = {
        groups: [
          { id: 'g1', name: 'Test', type: 'group', simId: 'sim1', members: [] }
          // No description field
        ]
      };

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(mockConfig));

      const loader = new CallGroupLoader();
      const groups = loader.createCallGroupsForSim('test', 'sim1', []);

      expect(groups[0].description).toBe('');
    });
  });
});
