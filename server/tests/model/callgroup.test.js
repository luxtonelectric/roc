import { jest } from '@jest/globals';
import CallGroup from '../../src/model/CallGroup.js';

// Mock chalk to keep test output clean
jest.mock('chalk', () => ({
  blue: jest.fn(m => m),
  green: jest.fn(m => m),
  red: jest.fn(m => m),
  yellow: jest.fn(m => m)
}));

describe('CallGroup', () => {
  describe('Constructor & Getters', () => {
    test('should create CallGroup with all properties', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Test Group', 'A test group', 'group', 'sim1', members);

      expect(group.id).toBe('group1');
      expect(group.name).toBe('Test Group');
      expect(group.description).toBe('A test group');
      expect(group.type).toBe('group');
      expect(group.simId).toBe('sim1');
      expect(group.members).toEqual(members);
    });

    test('should create CallGroup with empty members by default', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'REC', 'sim1');
      
      expect(group.members).toEqual([]);
      expect(group.members.length).toBe(0);
    });

    test('should return copy of members to prevent mutation', () => {
      const originalMembers = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', originalMembers);

      const membersCopy = group.members;
      membersCopy.push({ id: 'phone2', name: 'Phone 2', type: 'panel', status: 'available' });

      // Original members should be unchanged
      expect(group.members.length).toBe(1);
    });
  });

  describe('Setters', () => {
    test('should update name', () => {
      const group = new CallGroup('group1', 'Old Name', 'Desc', 'group', 'sim1');
      group.name = 'New Name';

      expect(group.name).toBe('New Name');
    });

    test('should update description', () => {
      const group = new CallGroup('group1', 'Name', 'Old Desc', 'group', 'sim1');
      group.description = 'New Desc';

      expect(group.description).toBe('New Desc');
    });
  });

  describe('getDisplayName', () => {
    test('should return name with member count', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' }
      ];
      const group = new CallGroup('group1', 'Emergency', 'Desc', 'group', 'sim1', members);

      expect(group.getDisplayName()).toBe('Emergency (2 members)');
    });

    test('should show zero members when empty', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      expect(group.getDisplayName()).toBe('Empty (0 members)');
    });
  });

  describe('getAvailableMembers - Filtering Logic', () => {
    test('should return only available members (not offline or busy)', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' },
        { id: 'phone3', name: 'Phone 3', type: 'panel', status: 'busy' },
        { id: 'phone4', name: 'Phone 4', type: 'signal', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      const available = group.getAvailableMembers();

      expect(available).toHaveLength(2);
      expect(available.map(m => m.id)).toEqual(['phone1', 'phone4']);
    });

    test('should return empty array when all members unavailable', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'offline' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.getAvailableMembers()).toEqual([]);
    });

    test('should handle members without status field (undefined)', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel' }, // No status
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      const available = group.getAvailableMembers();

      // Member without status should be included (not offline/busy)
      expect(available).toHaveLength(2);
    });
  });

  describe('hasAvailableMembers - Boundary Cases', () => {
    test('should return true when at least one member is available', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'offline' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.hasAvailableMembers()).toBe(true);
    });

    test('should return false when all members offline or busy', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'offline' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.hasAvailableMembers()).toBe(false);
    });

    test('should return false when group has no members', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      expect(group.hasAvailableMembers()).toBe(false);
    });
  });

  describe('getMemberNames', () => {
    test('should return comma-separated member names', () => {
      const members = [
        { id: 'phone1', name: 'Control Room', type: 'control', status: 'available' },
        { id: 'phone2', name: 'Panel A', type: 'panel', status: 'offline' },
        { id: 'phone3', name: 'Signal Box', type: 'signal', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.getMemberNames()).toBe('Control Room, Panel A, Signal Box');
    });

    test('should return empty string when no members', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      expect(group.getMemberNames()).toBe('');
    });

    test('should handle single member', () => {
      const members = [{ id: 'phone1', name: 'Solo Phone', type: 'panel', status: 'available' }];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.getMemberNames()).toBe('Solo Phone');
    });
  });

  describe('addMember - Idempotency & Duplicate Prevention', () => {
    test('should add new member successfully', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1');

      group.addMember('phone1', 'Phone 1', 'panel', 'available');

      expect(group.members).toHaveLength(1);
      expect(group.members[0]).toEqual({
        id: 'phone1',
        name: 'Phone 1',
        type: 'panel',
        status: 'available'
      });
    });

    test('should not add duplicate member (idempotency)', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1');

      group.addMember('phone1', 'Phone 1', 'panel', 'available');
      group.addMember('phone1', 'Phone 1 Updated', 'panel', 'offline'); // Try to add again

      expect(group.members).toHaveLength(1);
      expect(group.members[0].name).toBe('Phone 1'); // Original name preserved
    });

    test('should use default status when not provided', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1');

      group.addMember('phone1', 'Phone 1', 'panel');

      expect(group.members[0].status).toBe('available');
    });
  });

  describe('removeMember', () => {
    test('should remove existing member', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      group.removeMember('phone1');

      expect(group.members).toHaveLength(1);
      expect(group.members[0].id).toBe('phone2');
    });

    test('should handle removing non-existent member gracefully', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      group.removeMember('nonexistent');

      expect(group.members).toHaveLength(1); // No change
    });

    test('should handle removing from empty group', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      group.removeMember('anything');

      expect(group.members).toEqual([]);
    });
  });

  describe('updateMemberStatus - State Management', () => {
    test('should update status of existing member', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      group.updateMemberStatus('phone1', 'busy');

      expect(group.members[0].status).toBe('busy');
    });

    test('should handle updating non-existent member gracefully', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      group.updateMemberStatus('nonexistent', 'offline'); // Should not throw

      expect(group.members[0].status).toBe('available'); // Unchanged
    });

    test('should preserve other member properties when updating status', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      group.updateMemberStatus('phone1', 'offline');

      expect(group.members[0].id).toBe('phone1');
      expect(group.members[0].name).toBe('Phone 1');
      expect(group.members[0].type).toBe('panel');
    });
  });

  describe('includesPhone - Membership Check', () => {
    test('should return true for member phone', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.includesPhone('phone1')).toBe(true);
      expect(group.includesPhone('phone2')).toBe(true);
    });

    test('should return false for non-member phone', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      expect(group.includesPhone('nonexistent')).toBe(false);
    });

    test('should return false for empty group', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      expect(group.includesPhone('anything')).toBe(false);
    });
  });

  describe('getMemberIds', () => {
    test('should return array of member IDs', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' },
        { id: 'phone3', name: 'Phone 3', type: 'signal', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      const ids = group.getMemberIds();

      expect(ids).toEqual(['phone1', 'phone2', 'phone3']);
    });

    test('should return empty array for empty group', () => {
      const group = new CallGroup('group1', 'Empty', 'Desc', 'REC', 'sim1');

      expect(group.getMemberIds()).toEqual([]);
    });
  });

  describe('toSimple - Serialization', () => {
    test('should convert to simple object with all properties', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' }
      ];
      const group = new CallGroup('group1', 'Test Group', 'A description', 'group', 'sim1', members);

      const simple = group.toSimple();

      expect(simple).toEqual({
        id: 'group1',
        name: 'Test Group',
        description: 'A description',
        type: 'group',
        simId: 'sim1',
        members: members,
        memberCount: 2
      });
    });

    test('should include memberCount for UI display', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'REC', 'sim1');

      expect(group.toSimple().memberCount).toBe(0);
    });
  });

  describe('fromConfig - Factory Method', () => {
    test('should create CallGroup from config data', () => {
      const config = {
        id: 'group1',
        name: 'Emergency',
        description: 'Emergency response group',
        type: 'REC',
        simId: 'saltley',
        members: [
          { id: 'phone1', name: 'Control', type: 'control', status: 'available' }
        ]
      };

      const group = CallGroup.fromConfig(config);

      expect(group.id).toBe('group1');
      expect(group.name).toBe('Emergency');
      expect(group.description).toBe('Emergency response group');
      expect(group.type).toBe('REC');
      expect(group.simId).toBe('saltley');
      expect(group.members).toEqual(config.members);
    });

    test('should use empty string for missing description', () => {
      const config = {
        id: 'group1',
        name: 'Test',
        type: 'group',
        simId: 'sim1'
      };

      const group = CallGroup.fromConfig(config);

      expect(group.description).toBe('');
    });

    test('should use empty array for missing members', () => {
      const config = {
        id: 'group1',
        name: 'Test',
        type: 'group',
        simId: 'sim1'
      };

      const group = CallGroup.fromConfig(config);

      expect(group.members).toEqual([]);
    });
  });

  describe('fromSimple - Factory Method', () => {
    test('should create CallGroup from simple data', () => {
      const simple = {
        id: 'group1',
        name: 'Test Group',
        description: 'Desc',
        type: 'group',
        simId: 'sim1',
        members: [
          { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' }
        ]
      };

      const group = CallGroup.fromSimple(simple);

      expect(group.id).toBe('group1');
      expect(group.name).toBe('Test Group');
      expect(group.members).toEqual(simple.members);
    });
  });

  describe('toString - Debug Representation', () => {
    test('should return formatted string with key info', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' },
        { id: 'phone3', name: 'Phone 3', type: 'signal', status: 'busy' }
      ];
      const group = new CallGroup('group1', 'Emergency', 'Desc', 'REC', 'saltley', members);

      expect(group.toString()).toBe('CallGroup[group1] Emergency (REC) - 3 members');
    });
  });

  describe('TYPES constant', () => {
    test('should define GROUP and REC types', () => {
      expect(CallGroup.TYPES).toEqual({
        GROUP: 'group',
        REC: 'REC'
      });
    });
  });

  describe('Edge Cases & Invariants', () => {
    test('INVARIANT: memberCount should always match members.length', () => {
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1');

      expect(group.toSimple().memberCount).toBe(group.members.length);

      group.addMember('phone1', 'Phone 1', 'panel');
      expect(group.toSimple().memberCount).toBe(group.members.length);

      group.addMember('phone2', 'Phone 2', 'control');
      expect(group.toSimple().memberCount).toBe(group.members.length);

      group.removeMember('phone1');
      expect(group.toSimple().memberCount).toBe(group.members.length);
    });

    test('INVARIANT: available members should always be subset of all members', () => {
      const members = [
        { id: 'phone1', name: 'Phone 1', type: 'panel', status: 'available' },
        { id: 'phone2', name: 'Phone 2', type: 'control', status: 'offline' }
      ];
      const group = new CallGroup('group1', 'Test', 'Desc', 'group', 'sim1', members);

      const available = group.getAvailableMembers();
      const allIds = group.getMemberIds();

      available.forEach(member => {
        expect(allIds).toContain(member.id);
      });
    });

    test('EDGE: maximum member count (stress test)', () => {
      const group = new CallGroup('group1', 'Large Group', 'Desc', 'group', 'sim1');
      
      // Add 1000 members
      for (let i = 0; i < 1000; i++) {
        group.addMember(`phone${i}`, `Phone ${i}`, 'panel', i % 2 === 0 ? 'available' : 'offline');
      }

      expect(group.members.length).toBe(1000);
      expect(group.getAvailableMembers().length).toBe(500);
      expect(group.hasAvailableMembers()).toBe(true);
    });
  });
});
