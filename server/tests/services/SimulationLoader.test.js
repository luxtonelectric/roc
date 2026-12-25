import { jest } from '@jest/globals';
import fs from 'fs';
import SimulationLoader from '../../src/services/SimulationLoader.js';
import Simulation from '../../src/model/simulation.js';

// Mock chalk
jest.mock('chalk', () => ({
  red: jest.fn(m => m),
  yellow: jest.fn(m => m),
  blue: jest.fn(m => m),
  green: jest.fn(m => m),
  white: jest.fn(m => m)
}));

// Mock console
const originalConsole = { ...console };
beforeAll(() => {
  console.log = jest.fn();
  console.error = jest.fn();
});
afterAll(() => {
  console.log = originalConsole.log;
  console.error = originalConsole.error;
});

describe('SimulationLoader', () => {
  let readFileSyncSpy;
  let readdirSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create spies on fs methods
    readFileSyncSpy = jest.spyOn(fs, 'readFileSync');
    readdirSpy = jest.spyOn(fs.promises, 'readdir');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor', () => {
    test('should use default simulations path', () => {
      const loader = new SimulationLoader();
      
      expect(loader).toBeDefined();
    });

    test('should use provided custom path', () => {
      const loader = new SimulationLoader('../../custom/path');
      
      expect(loader).toBeDefined();
    });
  });

  describe('loadSimulation - Happy Path', () => {
    test('should load valid simulation from file', () => {
      const mockSimConfig = {
        id: 'test_sim',
        name: 'Test Simulation',
        panels: []
      };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      
      // Mock Simulation.fromSimData
      const mockSimulation = { id: 'test_sim', name: 'Test Simulation' };
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue(mockSimulation);

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('test_sim');

      expect(result).toEqual(mockSimulation);
      expect(Simulation.fromSimData).toHaveBeenCalledWith('test_sim', mockSimConfig, []);
    });

    test('should cache loaded simulation', () => {
      const mockSimConfig = { id: 'test_sim', name: 'Test', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'test_sim' });

      const loader = new SimulationLoader();
      loader.loadSimulation('test_sim');

      expect(loader.isCached('test_sim')).toBe(true);
    });

    test('should return cached simulation on subsequent loads', () => {
      const mockSimConfig = { id: 'cached_sim', name: 'Cached', panels: [] };
      const mockSimulation = { id: 'cached_sim' };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue(mockSimulation);

      const loader = new SimulationLoader();
      const first = loader.loadSimulation('cached_sim');
      const second = loader.loadSimulation('cached_sim'); // Should use cache

      expect(first).toBe(second);
      expect(Simulation.fromSimData).toHaveBeenCalledTimes(1); // Only called once
    });

    test('should reload from disk when forceReload is true', () => {
      const mockSimConfig = { id: 'reload_sim', name: 'Reload', panels: [] };
      const mockSimulation = { id: 'reload_sim' };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue(mockSimulation);

      const loader = new SimulationLoader();
      loader.loadSimulation('reload_sim');
      loader.loadSimulation('reload_sim', true); // Force reload

      expect(Simulation.fromSimData).toHaveBeenCalledTimes(2);
    });
  });

  describe('loadSimulation - Error Handling', () => {
    test('should return null when file does not exist', () => {
      readFileSyncSpy.mockImplementation(() => {
        throw new Error('ENOENT: no such file or directory');
      });

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('missing_sim');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });

    test('should return null when JSON is invalid', () => {
      readFileSyncSpy.mockReturnValue('{ invalid json }');

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('broken_sim');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });

    test('should return null when Simulation.fromSimData throws error', () => {
      const mockSimConfig = { id: 'invalid_sim', name: 'Invalid' };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockImplementation(() => {
        throw new Error('Invalid simulation structure');
      });

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('invalid_sim');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalledWith(expect.any(String), expect.any(Error));
    });

    test('should handle file read permission errors', () => {
      readFileSyncSpy.mockImplementation(() => {
        throw new Error('EACCES: permission denied');
      });

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('forbidden_sim');

      expect(result).toBeNull();
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('getSimulationMetadata', () => {
    test('should return metadata without loading full simulation', () => {
      const mockSimConfig = {
        id: 'metadata_sim',
        name: 'Metadata Simulation',
        panels: ['lots', 'of', 'panel', 'data']
      };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));

      const loader = new SimulationLoader();
      const metadata = loader.getSimulationMetadata('metadata_sim');

      expect(metadata).toEqual({
        id: 'metadata_sim',
        name: 'Metadata Simulation'
      });
      // Should NOT create Simulation object
      expect(loader.isCached('metadata_sim')).toBe(false);
    });

    test('should use simId as name when name not provided', () => {
      const mockSimConfig = { id: 'no_name_sim', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));

      const loader = new SimulationLoader();
      const metadata = loader.getSimulationMetadata('no_name_sim');

      expect(metadata.name).toBe('no_name_sim');
    });

    test('should return null when file does not exist', () => {
      readFileSyncSpy.mockImplementation(() => {
        throw new Error('File not found');
      });

      const loader = new SimulationLoader();
      const metadata = loader.getSimulationMetadata('missing');

      expect(metadata).toBeNull();
    });
  });

  describe('getAvailableSimulations', () => {
    test('should return list of available simulations', async () => {
      readdirSpy.mockResolvedValue(['sim1.json', 'sim2.json', 'readme.txt', 'sim3.json']);
      
      readFileSyncSpy
        .mockReturnValueOnce(JSON.stringify({ id: 'sim1', name: 'Simulation 1' }))
        .mockReturnValueOnce(JSON.stringify({ id: 'sim2', name: 'Simulation 2' }))
        .mockReturnValueOnce(JSON.stringify({ id: 'sim3', name: 'Simulation 3' }));

      const loader = new SimulationLoader();
      const sims = await loader.getAvailableSimulations();

      expect(sims).toHaveLength(3);
      expect(sims).toEqual([
        { id: 'sim1', name: 'Simulation 1' },
        { id: 'sim2', name: 'Simulation 2' },
        { id: 'sim3', name: 'Simulation 3' }
      ]);
    });

    test('should filter out non-JSON files', async () => {
      readdirSpy.mockResolvedValue([
        'sim1.json',
        'backup.bak',
        '.hidden',
        'data.yaml',
        'sim2.json'
      ]);
      
      readFileSyncSpy
        .mockReturnValueOnce(JSON.stringify({ id: 'sim1', name: 'Sim 1' }))
        .mockReturnValueOnce(JSON.stringify({ id: 'sim2', name: 'Sim 2' }));

      const loader = new SimulationLoader();
      const sims = await loader.getAvailableSimulations();

      expect(sims).toHaveLength(2);
    });

    test('should filter out simulations with invalid metadata', async () => {
      readdirSpy.mockResolvedValue(['valid.json', 'invalid.json']);
      
      readFileSyncSpy
        .mockReturnValueOnce(JSON.stringify({ id: 'valid', name: 'Valid' }))
        .mockImplementationOnce(() => { throw new Error('Parse error'); });

      const loader = new SimulationLoader();
      const sims = await loader.getAvailableSimulations();

      expect(sims).toHaveLength(1);
      expect(sims[0].id).toBe('valid');
    });

    test('should return empty array on directory read error', async () => {
      readdirSpy.mockRejectedValue(new Error('Directory not accessible'));

      const loader = new SimulationLoader();
      const sims = await loader.getAvailableSimulations();

      expect(sims).toEqual([]);
      expect(console.error).toHaveBeenCalled();
    });

    test('should handle empty directory', async () => {
      readdirSpy.mockResolvedValue([]);

      const loader = new SimulationLoader();
      const sims = await loader.getAvailableSimulations();

      expect(sims).toEqual([]);
    });
  });

  describe('clearCache', () => {
    test('should clear specific simulation from cache', () => {
      const mockSimConfig = { id: 'sim1', name: 'Sim 1', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'sim1' });

      const loader = new SimulationLoader();
      loader.loadSimulation('sim1');

      expect(loader.isCached('sim1')).toBe(true);

      loader.clearCache('sim1');

      expect(loader.isCached('sim1')).toBe(false);
    });

    test('should clear all cache when no simId provided', () => {
      const mockSimConfig = { id: 'sim', name: 'Sim', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'sim' });

      const loader = new SimulationLoader();
      loader.loadSimulation('sim1');
      loader.loadSimulation('sim2');
      loader.loadSimulation('sim3');

      expect(loader.getCacheStats().size).toBe(3);

      loader.clearCache();

      expect(loader.getCacheStats().size).toBe(0);
    });

    test('should handle clearing non-existent simulation gracefully', () => {
      const loader = new SimulationLoader();

      loader.clearCache('nonexistent');

      expect(loader.getCacheStats().size).toBe(0);
    });
  });

  describe('isCached', () => {
    test('should return true for cached simulation', () => {
      const mockSimConfig = { id: 'cached', name: 'Cached', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'cached' });

      const loader = new SimulationLoader();
      loader.loadSimulation('cached');

      expect(loader.isCached('cached')).toBe(true);
    });

    test('should return false for non-cached simulation', () => {
      const loader = new SimulationLoader();

      expect(loader.isCached('not_loaded')).toBe(false);
    });
  });

  describe('getCacheStats', () => {
    test('should return cache size and simulation IDs', () => {
      const mockSimConfig = { id: 'sim', name: 'Sim', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'sim' });

      const loader = new SimulationLoader();
      loader.loadSimulation('sim1');
      loader.loadSimulation('sim2');
      loader.loadSimulation('sim3');

      const stats = loader.getCacheStats();

      expect(stats.size).toBe(3);
      expect(stats.simIds).toEqual(expect.arrayContaining(['sim1', 'sim2', 'sim3']));
    });

    test('should return empty stats for empty cache', () => {
      const loader = new SimulationLoader();

      const stats = loader.getCacheStats();

      expect(stats.size).toBe(0);
      expect(stats.simIds).toEqual([]);
    });
  });

  describe('Cache Behavior - Invariants', () => {
    test('INVARIANT: Cache should never store null simulations', () => {
      readFileSyncSpy.mockImplementation(() => {
        throw new Error('File not found');
      });

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('broken');

      expect(result).toBeNull();
      expect(loader.isCached('broken')).toBe(false);
    });

    test('INVARIANT: forceReload should update cached simulation', () => {
      const mockSimConfig1 = { id: 'evolving', name: 'Version 1', panels: [] };
      const mockSimConfig2 = { id: 'evolving', name: 'Version 2', panels: [] };
      
      const mockSim1 = { id: 'evolving', name: 'Version 1' };
      const mockSim2 = { id: 'evolving', name: 'Version 2' };

      readFileSyncSpy
        .mockReturnValueOnce(JSON.stringify(mockSimConfig1))
        .mockReturnValueOnce(JSON.stringify(mockSimConfig2));

      jest.spyOn(Simulation, 'fromSimData')
        .mockReturnValueOnce(mockSim1)
        .mockReturnValueOnce(mockSim2);

      const loader = new SimulationLoader();
      
      const v1 = loader.loadSimulation('evolving');
      expect(v1.name).toBe('Version 1');

      const v2 = loader.loadSimulation('evolving', true); // Force reload
      expect(v2.name).toBe('Version 2');
    });

    test('RULE: Cached simulation should be returned by reference', () => {
      const mockSimConfig = { id: 'ref_test', name: 'Test', panels: [] };
      const mockSimulation = { id: 'ref_test', name: 'Test' };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue(mockSimulation);

      const loader = new SimulationLoader();
      
      const first = loader.loadSimulation('ref_test');
      const second = loader.loadSimulation('ref_test');

      expect(first).toBe(second); // Same reference
    });
  });

  describe('Edge Cases & Stress Tests', () => {
    test('EDGE: should handle very large simulation files', () => {
      const largePanelArray = Array.from({ length: 10000 }, (_, i) => ({
        id: `panel${i}`,
        name: `Panel ${i}`
      }));

      const largeSimConfig = {
        id: 'massive_sim',
        name: 'Massive Simulation',
        panels: largePanelArray
      };

      readFileSyncSpy.mockReturnValue(JSON.stringify(largeSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'massive_sim' });

      const loader = new SimulationLoader();
      const result = loader.loadSimulation('massive_sim');

      expect(result).toBeDefined();
      expect(loader.isCached('massive_sim')).toBe(true);
    });

    test('EDGE: should handle Unicode characters in simulation names', () => {
      const mockSimConfig = {
        id: 'unicode_sim',
        name: '日本語シミュレーション 🚂',
        panels: []
      };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue({ id: 'unicode_sim' });

      const loader = new SimulationLoader();
      const metadata = loader.getSimulationMetadata('unicode_sim');

      expect(metadata.name).toBe('日本語シミュレーション 🚂');
    });

    test('STRESS: should handle rapid cache operations', () => {
      const mockSimConfig = { id: 'rapid', name: 'Rapid', panels: [] };
      const mockSimulation = { id: 'rapid' };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockReturnValue(mockSimulation);

      const loader = new SimulationLoader();

      // Rapid load/clear cycles
      for (let i = 0; i < 100; i++) {
        loader.loadSimulation('rapid');
        loader.clearCache('rapid');
      }

      expect(loader.isCached('rapid')).toBe(false);
    });

    test('STRESS: should handle many cached simulations', () => {
      const mockSimConfig = { id: 'sim', name: 'Sim', panels: [] };

      readFileSyncSpy.mockReturnValue(JSON.stringify(mockSimConfig));
      jest.spyOn(Simulation, 'fromSimData').mockImplementation((id) => ({ id }));

      const loader = new SimulationLoader();

      // Cache 1000 simulations
      for (let i = 0; i < 1000; i++) {
        loader.loadSimulation(`sim${i}`);
      }

      const stats = loader.getCacheStats();
      expect(stats.size).toBe(1000);
    });
  });
});
